package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/secrets"
)

type memKeys struct{ m map[string]string }

func (k *memKeys) Get(n string) (string, error) {
	if v, ok := k.m[n]; ok {
		return v, nil
	}
	return "", secrets.ErrNotFound
}
func (k *memKeys) Set(n, v string) error { k.m[n] = v; return nil }
func (k *memKeys) Delete(n string) error { delete(k.m, n); return nil }

// zernioStandIn answers like Zernio for the calls Studio makes and keeps what it was sent.
type zernioStandIn struct {
	mu    sync.Mutex
	sent  []map[string]any
	paths []string
}

func (z *zernioStandIn) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Authorization") != "Bearer zk-good" {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	var body map[string]any
	_ = json.NewDecoder(r.Body).Decode(&body)
	z.mu.Lock()
	z.paths = append(z.paths, r.Method+" "+r.URL.RequestURI())
	if body != nil {
		z.sent = append(z.sent, body)
	}
	z.mu.Unlock()
	switch {
	case r.Method == http.MethodGet && r.URL.Path == "/accounts":
		w.Write([]byte(`{"accounts":[{"_id":"ig1","platform":"instagram","username":"doyen","isActive":true},{"_id":"x1","platform":"twitter","isActive":false}]}`))
	case r.Method == http.MethodPost && r.URL.Path == "/posts":
		w.WriteHeader(http.StatusCreated)
		w.Write([]byte(`{"message":"ok","post":{"_id":"p1","content":"Hello","status":"draft"}}`))
	case r.Method == http.MethodGet && r.URL.Path == "/posts":
		w.Write([]byte(`{"posts":[{"_id":"p1","content":"Hello","status":"draft"}]}`))
	case r.Method == http.MethodPut && r.URL.Path == "/posts/p1":
		w.Write([]byte(`{"post":{"_id":"p1","content":"Hello","status":"scheduled","scheduledFor":"` + body["scheduledFor"].(string) + `"}}`))
	default:
		w.WriteHeader(http.StatusNotFound)
	}
}

func TestZernioDraftsWaitForApprovalBeforeTheyAreScheduled(t *testing.T) {
	stand := &zernioStandIn{}
	server := httptest.NewServer(stand)
	defer server.Close()
	now := time.Date(2026, 12, 14, 10, 0, 0, 0, time.Local)
	s := &ZernioService{api: server.URL, keys: &memKeys{m: map[string]string{}}, getenv: func(string) string { return "" }, now: func() time.Time { return now }}

	if _, err := s.Draft("Hello", []string{"ig1"}); err == nil || !strings.Contains(err.Error(), "Zernio") {
		t.Fatalf("drafting without a key should ask for one, got %v", err)
	}
	if _, err := s.SaveKey("zk-bad"); err == nil {
		t.Fatal("a key Zernio refuses must not be saved")
	}
	if setup, err := s.SaveKey(" zk-good "); err != nil || !setup.Ready || setup.From != "saved" {
		t.Fatalf("saving a good key: %+v %v", setup, err)
	}

	if _, err := s.Draft("Hello", []string{"x1"}); err == nil {
		t.Fatal("an account that is not connected must be refused")
	}
	post, err := s.Draft("Hello", []string{"ig1"})
	if err != nil || post.ID != "p1" || post.Status != "draft" {
		t.Fatalf("draft: %+v %v", post, err)
	}
	draft := stand.sent[len(stand.sent)-1]
	if draft["isDraft"] != true || draft["scheduledFor"] != nil || draft["publishNow"] != nil {
		t.Fatalf("a draft must not be scheduled or published: %v", draft)
	}
	targets := draft["platforms"].([]any)
	if len(targets) != 1 || targets[0].(map[string]any)["platform"] != "instagram" || targets[0].(map[string]any)["accountId"] != "ig1" {
		t.Fatalf("draft targets: %v", targets)
	}

	drafts, err := s.Drafts()
	if err != nil || len(drafts) != 1 || drafts[0].ID != "p1" {
		t.Fatalf("drafts: %+v %v", drafts, err)
	}

	if _, err := s.Approve("p1", "2026-12-14T09:00"); err == nil {
		t.Fatal("a time that has passed would publish at once, so it must be refused")
	}
	if _, err := s.Approve("p1", "tomorrow"); err == nil {
		t.Fatal("a time that cannot be read must be refused")
	}
	sentBefore := len(stand.sent)
	scheduled, err := s.Approve("p1", "2026-12-15T18:30")
	if err != nil || scheduled.Status != "scheduled" {
		t.Fatalf("approve: %+v %v", scheduled, err)
	}
	if len(stand.sent) != sentBefore+1 {
		t.Fatal("refused approvals must not reach Zernio")
	}
	approve := stand.sent[len(stand.sent)-1]
	want := time.Date(2026, 12, 15, 18, 30, 0, 0, time.Local).Format(time.RFC3339)
	if approve["isDraft"] != false || approve["scheduledFor"] != want {
		t.Fatalf("approve body: %v, want scheduledFor %s", approve, want)
	}
	if last := stand.paths[len(stand.paths)-1]; last != "PUT /posts/p1" {
		t.Fatalf("approve went to %s", last)
	}
}

func TestZernioKeyFromTheEnvironmentComesFirst(t *testing.T) {
	s := &ZernioService{keys: &memKeys{m: map[string]string{"zernio": "zk-saved"}}, getenv: func(n string) string {
		if n == "ZERNIO_API_KEY" {
			return "zk-env"
		}
		return ""
	}}
	if k, from := s.key(); k != "zk-env" || from != "env" {
		t.Fatalf("got %s from %s", k, from)
	}
}
