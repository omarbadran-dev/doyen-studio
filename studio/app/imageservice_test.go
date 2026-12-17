package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

const tinyPNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="

func imageProject(t *testing.T, handler http.HandlerFunc) (*ImageService, string) {
	t.Helper()
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	var seed atomic.Int64
	s := &ImageService{
		projects: &ProjectService{dir: p.Dir},
		home:     t.TempDir(),
		keys:     memoryKeys{},
		getenv:   func(string) string { return "" },
		api:      server.URL,
		client:   server.Client(),
		now:      func() time.Time { return time.Date(2026, 12, 13, 1, 0, 0, 0, time.UTC) },
		seed:     func() int64 { return 100 + seed.Add(1) },
	}
	return s, p.Dir
}

func TestFourPicturesAreMadeAndOneIsKeptWithItsSeed(t *testing.T) {
	var calls atomic.Int32
	images, dir := imageProject(t, func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.URL.Path != "/accounts/0123456789abcdef0123456789abcdef/ai/run/@cf/black-forest-labs/flux-2-klein-4b" || r.Header.Get("Authorization") != "Bearer token-1" {
			http.Error(w, "wrong call "+r.URL.Path, http.StatusBadRequest)
			return
		}
		if r.FormValue("prompt") != "a calm salon at dawn, no text" || r.FormValue("width") != "1536" || r.FormValue("seed") == "" {
			http.Error(w, "wrong form", http.StatusBadRequest)
			return
		}
		fmt.Fprintf(w, `{"success":true,"errors":[],"result":{"image":%q}}`, tinyPNG)
	})
	if _, err := images.Generate("a salon", "square"); err == nil {
		t.Fatal("made pictures with no account")
	}
	if _, err := images.SaveSetup("not-an-id", ""); err == nil {
		t.Fatal("a bad account ID was saved")
	}
	setup, err := images.SaveSetup("0123456789ABCDEF0123456789abcdef", "token-1")
	must(t, err)
	if !setup.Ready || setup.Token != "saved" {
		t.Fatalf("setup = %+v", setup)
	}

	batch, err := images.Generate("a calm salon at dawn, no text", "wide")
	must(t, err)
	if len(batch.Drafts) != 4 || calls.Load() != 4 || batch.Problem != "" {
		t.Fatalf("batch = %+v, calls = %d", batch, calls.Load())
	}
	if !strings.HasPrefix(batch.Drafts[0].Image, "data:image/png;base64,") {
		t.Fatalf("draft = %+v", batch.Drafts[0])
	}

	chosen := batch.Drafts[2]
	if _, err := images.Keep("../secret.png", "hero"); err == nil {
		t.Fatal("kept a file outside the drafts")
	}
	kept, err := images.Keep(chosen.File, "Hero image")
	must(t, err)
	if len(kept) != 1 || kept[0].File != "images/hero-image.png" || kept[0].Seed != chosen.Seed || kept[0].Model != imageModel || kept[0].Prompt != batch.Prompt {
		t.Fatalf("kept = %+v", kept)
	}
	if _, err := images.Keep(batch.Drafts[0].File, "hero image"); err == nil {
		t.Fatal("a second picture took the same name")
	}
	var saved []Kept
	data, err := os.ReadFile(filepath.Join(dir, "images", "images.json"))
	must(t, err)
	must(t, json.Unmarshal(data, &saved))
	if len(saved) != 1 || saved[0].Image != "" {
		t.Fatalf("images.json = %s", data)
	}
	if png, _ := os.ReadFile(filepath.Join(dir, "images", "hero-image.png")); base64.StdEncoding.EncodeToString(png) != tinyPNG {
		t.Fatal("the kept picture is not the draft")
	}
}

func TestARefusedTokenIsExplained(t *testing.T) {
	images, _ := imageProject(t, func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		fmt.Fprint(w, `{"success":false,"errors":[{"message":"Authentication error"}]}`)
	})
	_, err := images.SaveSetup("0123456789abcdef0123456789abcdef", "bad")
	must(t, err)
	if _, err := images.Generate("a salon", "square"); err == nil || !strings.Contains(err.Error(), "Workers AI") {
		t.Fatalf("err = %v", err)
	}
}

func TestFourSquarePicturesAreAFewPercentOfTheFreeDay(t *testing.T) {
	images, _ := imageProject(t, func(http.ResponseWriter, *http.Request) {})
	for _, size := range images.Sizes() {
		if size.ID == "square" && (size.Neurons != 417 || size.Share != 5) {
			t.Fatalf("square = %+v", size)
		}
	}
}
