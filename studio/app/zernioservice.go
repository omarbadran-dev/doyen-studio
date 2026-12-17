package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/secrets"
)

// ZernioService writes social posts as drafts in the user's Zernio account.
// A draft goes out only after the user approves it with a time, so Studio
// never publishes anything by itself. The user makes the Zernio account and key.
type ZernioService struct {
	api    string
	keys   secrets.Store
	getenv func(string) string
	now    func() time.Time
}

func newZernioService() *ZernioService {
	api := os.Getenv("DOYEN_ZERNIO_URL")
	if api == "" {
		api = "https://zernio.com/api/v1"
	}
	return &ZernioService{api: api, keys: secrets.System(), getenv: os.Getenv, now: time.Now}
}

// ZernioSetup says whether a key is there and where it came from.
type ZernioSetup struct {
	Ready bool   `json:"ready"`
	From  string `json:"from"`
}

// ZernioAccount is one social account the user linked in Zernio.
type ZernioAccount struct {
	ID       string `json:"_id"`
	Platform string `json:"platform"`
	Username string `json:"username"`
	Name     string `json:"displayName"`
	Active   bool   `json:"isActive"`
}

// ZernioPost is a post as Zernio keeps it.
type ZernioPost struct {
	ID        string `json:"_id"`
	Content   string `json:"content"`
	Status    string `json:"status"`
	Scheduled string `json:"scheduledFor,omitempty"`
}

type zernioTarget struct {
	Platform  string `json:"platform"`
	AccountID string `json:"accountId"`
}

func (s *ZernioService) key() (string, string) {
	if k := strings.TrimSpace(s.getenv("ZERNIO_API_KEY")); k != "" {
		return k, "env"
	}
	if k, err := s.keys.Get("zernio"); err == nil && k != "" {
		return k, "saved"
	}
	return "", ""
}

// Setup reports whether Studio can reach the user's Zernio account.
func (s *ZernioService) Setup() ZernioSetup {
	k, from := s.key()
	return ZernioSetup{Ready: k != "", From: from}
}

// SaveKey checks the key against Zernio, then keeps it in the system store.
func (s *ZernioService) SaveKey(key string) (ZernioSetup, error) {
	key = strings.TrimSpace(key)
	if key == "" {
		return s.Setup(), errors.New(lang.T("حط مفتاح Zernio الأول", "Paste your Zernio key first"))
	}
	if err := s.call(key, http.MethodGet, "/accounts", nil, nil); err != nil {
		return s.Setup(), err
	}
	if err := s.keys.Set("zernio", key); err != nil {
		return s.Setup(), err
	}
	return s.Setup(), nil
}

// Accounts lists the social accounts linked in Zernio.
func (s *ZernioService) Accounts() ([]ZernioAccount, error) {
	var out struct {
		Accounts []ZernioAccount `json:"accounts"`
	}
	if err := s.do(http.MethodGet, "/accounts", nil, &out); err != nil {
		return nil, err
	}
	return out.Accounts, nil
}

// Draft saves a post as a draft for the chosen accounts. Nothing is published.
func (s *ZernioService) Draft(content string, accountIDs []string) (ZernioPost, error) {
	content = strings.TrimSpace(content)
	if content == "" {
		return ZernioPost{}, errors.New(lang.T("اكتب البوست الأول", "Write the post first"))
	}
	targets, err := s.targets(accountIDs)
	if err != nil {
		return ZernioPost{}, err
	}
	var out struct {
		Post ZernioPost `json:"post"`
	}
	body := map[string]any{"content": content, "platforms": targets, "isDraft": true}
	err = s.do(http.MethodPost, "/posts", body, &out)
	return out.Post, err
}

// Drafts lists the posts still waiting for the user's approval.
func (s *ZernioService) Drafts() ([]ZernioPost, error) {
	var out struct {
		Posts []ZernioPost `json:"posts"`
	}
	if err := s.do(http.MethodGet, "/posts?status=draft", nil, &out); err != nil {
		return nil, err
	}
	return out.Posts, nil
}

// Approve schedules a draft for a time the user picked, in their own time zone.
// when is "2006-01-02T15:04" as a date-time input gives it. A time in the past is
// refused, because Zernio would publish it at once.
func (s *ZernioService) Approve(postID, when string) (ZernioPost, error) {
	at, err := time.ParseInLocation("2006-01-02T15:04", when, time.Local)
	if err != nil {
		return ZernioPost{}, errors.New(lang.T("اختار يوم وساعة النشر", "Pick the day and time to post"))
	}
	if !at.After(s.now()) {
		return ZernioPost{}, errors.New(lang.T("اختار وقت لسه مجاش", "Pick a time that has not passed"))
	}
	if strings.TrimSpace(postID) == "" {
		return ZernioPost{}, errors.New(lang.T("مفيش بوست متحدد", "No post chosen"))
	}
	var out struct {
		Post ZernioPost `json:"post"`
	}
	body := map[string]any{"isDraft": false, "scheduledFor": at.Format(time.RFC3339)}
	err = s.do(http.MethodPut, "/posts/"+url.PathEscape(postID), body, &out)
	return out.Post, err
}

func (s *ZernioService) targets(ids []string) ([]zernioTarget, error) {
	if len(ids) == 0 {
		return nil, errors.New(lang.T("اختار حساب واحد على الأقل", "Choose at least one account"))
	}
	accounts, err := s.Accounts()
	if err != nil {
		return nil, err
	}
	byID := map[string]ZernioAccount{}
	for _, a := range accounts {
		byID[a.ID] = a
	}
	var out []zernioTarget
	for _, id := range ids {
		a, ok := byID[id]
		if !ok || !a.Active {
			return nil, fmt.Errorf(lang.F("الحساب %s مش متوصل في Zernio", "Account %s is not connected in Zernio"), id)
		}
		out = append(out, zernioTarget{Platform: a.Platform, AccountID: a.ID})
	}
	return out, nil
}

func (s *ZernioService) do(method, path string, body, out any) error {
	key, _ := s.key()
	if key == "" {
		return errors.New(lang.T("حط مفتاح Zernio في الإعدادات الأول", "Add your Zernio key in Settings first"))
	}
	return s.call(key, method, path, body, out)
}

func (s *ZernioService) call(key, method, path string, body, out any) error {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(data)
	}
	request, err := http.NewRequestWithContext(ctx, method, s.api+path, reader)
	if err != nil {
		return err
	}
	request.Header.Set("Authorization", "Bearer "+key)
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return fmt.Errorf(lang.F("مش قادر أوصل لـ Zernio: %w", "Cannot reach Zernio: %w"), err)
	}
	defer response.Body.Close()
	switch {
	case response.StatusCode == http.StatusUnauthorized:
		return errors.New(lang.T("Zernio مقبلش المفتاح", "Zernio did not accept the key"))
	case response.StatusCode >= 300:
		return fmt.Errorf(lang.F("رد Zernio: %s", "Zernio answered: %s"), response.Status)
	}
	if out == nil {
		return nil
	}
	return json.NewDecoder(io.LimitReader(response.Body, 4<<20)).Decode(out)
}
