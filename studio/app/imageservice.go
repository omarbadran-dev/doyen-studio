package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/base64"
	bin "encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/secrets"
)

// ImageService makes pictures for a project with FLUX.2 klein on the person's
// own Cloudflare account: four at a time, the person keeps one, and the
// prompt, seed and model are saved beside it so it can be made again.
type ImageService struct {
	projects *ProjectService
	home     string
	keys     secrets.Store
	getenv   func(string) string
	api      string // Cloudflare's API; tests point it elsewhere
	client   *http.Client
	now      func() time.Time
	seed     func() int64
}

func newImageService(home string, projects *ProjectService) *ImageService {
	return &ImageService{
		projects: projects,
		home:     home,
		keys:     secrets.System(),
		getenv:   os.Getenv,
		api:      "https://api.cloudflare.com/client/v4",
		client:   &http.Client{Timeout: 90 * time.Second},
		now:      time.Now,
		seed: func() int64 {
			var b [4]byte
			_, _ = rand.Read(b[:])
			return int64(bin.BigEndian.Uint32(b[:]) >> 1)
		},
	}
}

const (
	imageModel   = "@cf/black-forest-labs/flux-2-klein-4b"
	imagesDir    = "images"
	imageRecords = "images/images.json"
	// Cloudflare counts 26.05 "neurons" for each 512×512 tile of output, and
	// gives 10,000 a day free.
	neuronsPerTile = 26.05
	freeNeurons    = 10000
)

// ImageSetup says whether pictures can be made, without the token itself.
type ImageSetup struct {
	AccountID string `json:"accountId"`
	Token     string `json:"token"` // "saved", "environment" or ""
	Ready     bool   `json:"ready"`
}

type imageSettings struct {
	AccountID string `json:"accountId"`
}

var accountID = regexp.MustCompile(`^[0-9a-f]{32}$`)

// Setup reads the Cloudflare account and where its token comes from.
func (s *ImageService) Setup() ImageSetup {
	account, _, from := s.account()
	return ImageSetup{AccountID: account, Token: from, Ready: account != "" && from != ""}
}

func (s *ImageService) account() (account, token, from string) {
	var saved imageSettings
	_ = jsonfile.Read(filepath.Join(s.home, "images.json"), &saved)
	account = saved.AccountID
	if account == "" {
		account = strings.ToLower(s.getenv("CLOUDFLARE_ACCOUNT_ID"))
	}
	if t, err := s.keys.Get("cloudflare"); err == nil && t != "" {
		return account, t, "saved"
	}
	if t := s.getenv("CLOUDFLARE_API_TOKEN"); t != "" {
		return account, t, "environment"
	}
	return account, "", ""
}

// SaveSetup keeps the account ID in Studio's settings and the token, when
// given, in the computer's password store.
func (s *ImageService) SaveSetup(account, token string) (ImageSetup, error) {
	account = strings.ToLower(strings.TrimSpace(account))
	if !accountID.MatchString(account) {
		return ImageSetup{}, errors.New(lang.T("رقم حساب Cloudflare بيبقى 32 حرف ورقم، تلاقيه في صفحة Workers AI", "A Cloudflare account ID is 32 letters and digits; it is on the Workers AI page"))
	}
	if err := jsonfile.Write(filepath.Join(s.home, "images.json"), imageSettings{AccountID: account}); err != nil {
		return ImageSetup{}, err
	}
	if token = strings.TrimSpace(token); token != "" {
		if err := s.keys.Set("cloudflare", token); err != nil {
			return s.Setup(), err
		}
	}
	return s.Setup(), nil
}

// ImageSize is a shape the person can ask for.
type ImageSize struct {
	ID      string  `json:"id"`
	Width   int     `json:"width"`
	Height  int     `json:"height"`
	Neurons float64 `json:"neurons"` // for four pictures
	Share   int     `json:"share"`   // percent of the free day
}

var imageSizes = map[string][2]int{"square": {1024, 1024}, "wide": {1536, 864}, "tall": {864, 1536}}

// Sizes lists the shapes with what four pictures cost of the free day.
func (s *ImageService) Sizes() []ImageSize {
	list := make([]ImageSize, 0, 3)
	for _, id := range []string{"square", "wide", "tall"} {
		wh := imageSizes[id]
		tiles := math.Ceil(float64(wh[0])/512) * math.Ceil(float64(wh[1])/512)
		n := 4 * tiles * neuronsPerTile
		list = append(list, ImageSize{ID: id, Width: wh[0], Height: wh[1], Neurons: math.Round(n), Share: int(math.Ceil(n * 100 / freeNeurons))})
	}
	return list
}

// Draft is one of the four pictures.
type Draft struct {
	File  string `json:"file"`
	Seed  int64  `json:"seed"`
	Image string `json:"image"` // data URL
}

// Batch is the four pictures made from one prompt.
type Batch struct {
	ID      string  `json:"id"`
	Prompt  string  `json:"prompt"`
	Width   int     `json:"width"`
	Height  int     `json:"height"`
	Drafts  []Draft `json:"drafts"`
	Problem string  `json:"problem"` // why some did not come
}

type batchRecord struct {
	Prompt string   `json:"prompt"`
	Model  string   `json:"model"`
	Width  int      `json:"width"`
	Height int      `json:"height"`
	At     string   `json:"at"`
	Seeds  []int64  `json:"seeds"`
	Files  []string `json:"files"`
}

// Generate makes four pictures from the prompt, each with its own seed, and
// keeps them as drafts in images/drafts.
func (s *ImageService) Generate(prompt, size string) (Batch, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return Batch{}, errNoProject
	}
	prompt = strings.TrimSpace(prompt)
	if prompt == "" || len(prompt) > 2000 {
		return Batch{}, errors.New(lang.T("اكتب وصف الصورة (لحد 2000 حرف)", "Describe the picture (up to 2,000 characters)"))
	}
	wh, ok := imageSizes[size]
	if !ok {
		return Batch{}, fmt.Errorf(lang.F("المقاس %q مش معروف", "Unknown size %q"), size)
	}
	account, token, _ := s.account()
	if account == "" || token == "" {
		return Batch{}, errors.New(lang.T("وصّل حساب Cloudflare الأول", "Connect a Cloudflare account first"))
	}

	at := s.now()
	batch := Batch{ID: at.UTC().Format("20060102-150405"), Prompt: prompt, Width: wh[0], Height: wh[1]}
	drafts := filepath.Join(dir, imagesDir, "drafts")
	if err := os.MkdirAll(drafts, 0o755); err != nil {
		return Batch{}, err
	}
	results := make([]Draft, 4)
	problems := make([]error, 4)
	var wait sync.WaitGroup
	slots := make(chan struct{}, 2) // two at a time, to stay under the rate limit
	for i := range results {
		seed := s.seed()
		wait.Add(1)
		go func() {
			defer wait.Done()
			slots <- struct{}{}
			defer func() { <-slots }()
			data, err := s.run(account, token, prompt, wh[0], wh[1], seed)
			if err != nil {
				problems[i] = err
				return
			}
			name := fmt.Sprintf("%s-%d%s", batch.ID, i+1, imageExt(data))
			if err := putFile(filepath.Join(drafts, name), data); err != nil {
				problems[i] = err
				return
			}
			results[i] = Draft{File: imagesDir + "/drafts/" + name, Seed: seed, Image: dataURL(data)}
		}()
	}
	wait.Wait()

	record := batchRecord{Prompt: prompt, Model: imageModel, Width: wh[0], Height: wh[1], At: at.UTC().Format(time.RFC3339)}
	for i, d := range results {
		if d.File != "" {
			batch.Drafts = append(batch.Drafts, d)
			record.Seeds = append(record.Seeds, d.Seed)
			record.Files = append(record.Files, d.File)
		} else if batch.Problem == "" && problems[i] != nil {
			batch.Problem = problems[i].Error()
		}
	}
	if len(batch.Drafts) == 0 {
		return Batch{}, errors.New(batch.Problem)
	}
	if err := jsonfile.Write(filepath.Join(drafts, batch.ID+".json"), record); err != nil {
		return Batch{}, err
	}
	return batch, nil
}

// run asks Cloudflare for one picture.
func (s *ImageService) run(account, token, prompt string, width, height int, seed int64) ([]byte, error) {
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	for key, value := range map[string]string{"prompt": prompt, "width": fmt.Sprint(width), "height": fmt.Sprint(height), "seed": fmt.Sprint(seed)} {
		if err := form.WriteField(key, value); err != nil {
			return nil, err
		}
	}
	if err := form.Close(); err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, s.api+"/accounts/"+account+"/ai/run/"+imageModel, &body)
	if err != nil {
		return nil, err
	}
	request.Header.Set("Authorization", "Bearer "+token)
	request.Header.Set("Content-Type", form.FormDataContentType())
	response, err := s.client.Do(request)
	if err != nil {
		// The address holds the account ID; the reason is enough.
		var failed *url.Error
		if errors.As(err, &failed) {
			err = failed.Err
		}
		return nil, fmt.Errorf(lang.F("مش قادر أوصل لـ Cloudflare: %w", "Cannot reach Cloudflare: %w"), err)
	}
	defer response.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(response.Body, 32<<20))
	if err != nil {
		return nil, err
	}
	var answer struct {
		Image  string `json:"image"`
		Result struct {
			Image string `json:"image"`
		} `json:"result"`
		Errors []struct {
			Message string `json:"message"`
		} `json:"errors"`
	}
	_ = json.Unmarshal(raw, &answer)
	switch {
	case response.StatusCode == http.StatusUnauthorized || response.StatusCode == http.StatusForbidden:
		return nil, errors.New(lang.T("Cloudflare مقبلش المفتاح: لازم يكون فيه صلاحية Workers AI", "Cloudflare did not accept the token: it needs Workers AI permission"))
	case response.StatusCode == http.StatusTooManyRequests:
		return nil, errors.New(lang.T("Cloudflare بيقول كفاية النهارده أو استنى شوية", "Cloudflare says that is enough for now; try again later"))
	case response.StatusCode >= 300:
		message := response.Status
		if len(answer.Errors) > 0 {
			message = answer.Errors[0].Message
		}
		return nil, fmt.Errorf(lang.F("رد Cloudflare: %s", "Cloudflare answered: %s"), message)
	}
	encoded := answer.Result.Image
	if encoded == "" {
		encoded = answer.Image
	}
	data, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil || imageExt(data) == "" {
		return nil, errors.New(lang.T("Cloudflare مرجّعش صورة", "Cloudflare sent back no picture"))
	}
	return data, nil
}

func imageExt(data []byte) string {
	switch {
	case bytes.HasPrefix(data, []byte("\x89PNG\r\n\x1a\n")):
		return ".png"
	case bytes.HasPrefix(data, []byte{0xff, 0xd8, 0xff}):
		return ".jpg"
	case len(data) > 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WEBP":
		return ".webp"
	}
	return ""
}

func dataURL(data []byte) string {
	kind := map[string]string{".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp"}[imageExt(data)]
	return "data:" + kind + ";base64," + base64.StdEncoding.EncodeToString(data)
}

// Kept is a picture the person chose, with what made it.
type Kept struct {
	File   string `json:"file"`
	Prompt string `json:"prompt"`
	Seed   int64  `json:"seed"`
	Model  string `json:"model"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
	At     string `json:"at"`
	Image  string `json:"image,omitempty"` // data URL, for the card
}

// Keep copies the chosen draft into images/ under the given name and adds it
// to images/images.json with its prompt, seed and model.
func (s *ImageService) Keep(file, name string) ([]Kept, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return nil, errNoProject
	}
	base := filepath.Base(filepath.FromSlash(file))
	if file != imagesDir+"/drafts/"+base {
		return nil, errors.New(lang.T("الصورة دي مش من المسودات", "That picture is not a draft"))
	}
	batchID := base
	if i := strings.LastIndex(base, "-"); i > 0 {
		batchID = base[:i]
	}
	var record batchRecord
	if err := jsonfile.Read(filepath.Join(dir, imagesDir, "drafts", batchID+".json"), &record); err != nil {
		return nil, errors.New(lang.T("مش لاقي بيانات الصورة دي", "Cannot find how that picture was made"))
	}
	seed := int64(-1)
	for i, f := range record.Files {
		if f == file {
			seed = record.Seeds[i]
		}
	}
	data, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(file)))
	if err != nil || seed < 0 {
		return nil, errors.New(lang.T("الصورة دي مش موجودة", "That picture is not there"))
	}
	name = slug(name)
	if name == "" {
		return nil, errors.New(lang.T("سمّي الصورة (بالإنجليزي، زي hero)", "Name the picture (like hero)"))
	}
	kept, err := s.kept(dir)
	if err != nil {
		return nil, err
	}
	target := imagesDir + "/" + name + filepath.Ext(base)
	for _, k := range kept {
		if k.File == target {
			return nil, fmt.Errorf(lang.F("فيه صورة اسمها %s خلاص", "There is already a picture called %s"), name)
		}
	}
	if err := putFile(filepath.Join(dir, filepath.FromSlash(target)), data); err != nil {
		return nil, err
	}
	kept = append(kept, Kept{File: target, Prompt: record.Prompt, Seed: seed, Model: record.Model, Width: record.Width, Height: record.Height, At: s.now().UTC().Format(time.RFC3339)})
	for i := range kept {
		kept[i].Image = ""
	}
	if err := jsonfile.Write(filepath.Join(dir, filepath.FromSlash(imageRecords)), kept); err != nil {
		return nil, err
	}
	return s.Images()
}

// Images lists the pictures kept for the project, newest first.
func (s *ImageService) Images() ([]Kept, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return nil, errNoProject
	}
	kept, err := s.kept(dir)
	if err != nil {
		return nil, err
	}
	list := make([]Kept, 0, len(kept))
	for i := len(kept) - 1; i >= 0 && len(list) < 12; i-- {
		k := kept[i]
		if data, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(k.File))); err == nil && len(data) < 8<<20 {
			k.Image = dataURL(data)
		}
		list = append(list, k)
	}
	return list, nil
}

func (s *ImageService) kept(dir string) ([]Kept, error) {
	var kept []Kept
	err := jsonfile.Read(filepath.Join(dir, filepath.FromSlash(imageRecords)), &kept)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	return kept, nil
}
