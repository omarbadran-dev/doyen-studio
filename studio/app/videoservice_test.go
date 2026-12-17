package main

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

func TestTheVideoGetsTheSitesOwnTokens(t *testing.T) {
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	projects := &ProjectService{dir: p.Dir}
	videos := &VideoService{
		projects:   projects,
		directions: &DirectionService{projects: projects},
		installed:  func() bool { return false },
		lookPath: func(name string) (string, error) {
			if name == "npx" {
				return "/usr/bin/npx", nil
			}
			return "", errors.New("not found")
		},
	}
	view, err := videos.Video()
	must(t, err)
	if view.Installed || !view.Node || view.FFmpeg || view.Tokens != 0 || len(view.Renders) != 0 {
		t.Fatalf("empty view = %+v", view)
	}
	if _, err := videos.WriteTokens(); err == nil {
		t.Fatal("tokens written from nothing")
	}

	putFile(filepath.Join(p.Dir, "site", "src", "index.css"), []byte(`@import 'tailwindcss';
:root { font-family: 'IBM Plex Sans Arabic', system-ui, sans-serif; --brand: #c9a227; --radius: 12px; --bad: url(x)</style><script>; }
@theme { --color-ink: oklch(20% 0 0); --brand: #000000; }`))
	must(t, os.MkdirAll(filepath.Join(p.Dir, "directions", "night"), 0o755))
	putFile(filepath.Join(p.Dir, "directions", "night", "direction.json"), []byte(`{"name":"Night","fonts":"Cairo","colours":["#101010","#c9a227"]}`))
	putFile(filepath.Join(p.Dir, "direction.md"), []byte("<!-- doyen-direction: night -->\n"))

	view, err = videos.WriteTokens()
	must(t, err)
	css, err := os.ReadFile(filepath.Join(p.Dir, "marketing", "video", "tokens.css"))
	must(t, err)
	for _, want := range []string{"--site-font: 'IBM Plex Sans Arabic', system-ui, sans-serif;", "--brand: #c9a227;", "--radius: 12px;", "--color-ink: oklch(20% 0 0);", "--direction-colour-2: #c9a227;", "--direction-fonts: Cairo;"} {
		if !strings.Contains(string(css), want) {
			t.Fatalf("tokens.css lacks %q:\n%s", want, css)
		}
	}
	if strings.Contains(string(css), "script") || strings.Count(string(css), "--brand:") != 1 {
		t.Fatalf("tokens.css kept a bad or repeated value:\n%s", css)
	}
	if view.Tokens != 7 {
		t.Fatalf("tokens = %d", view.Tokens)
	}

	putFile(filepath.Join(p.Dir, "marketing", "video", "renders", "promo.mp4"), []byte("mp4"))
	putFile(filepath.Join(p.Dir, "marketing", "video", "node_modules", "x", "sample.mp4"), []byte("mp4"))
	view, err = videos.Video()
	must(t, err)
	if len(view.Renders) != 1 || view.Renders[0] != "marketing/video/renders/promo.mp4" {
		t.Fatalf("renders = %v", view.Renders)
	}
	if !strings.Contains(videos.Prompt(), "marketing/video/tokens.css") {
		t.Fatal("the prompt does not name the tokens")
	}
}

func TestTheMarketingStagePlaysOnlyRendersFromTheProject(t *testing.T) {
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	videos := &VideoService{projects: &ProjectService{dir: p.Dir}}
	clip := []byte("0123456789 not really an mp4")
	putFile(filepath.Join(p.Dir, "marketing", "video", "renders", "promo.mp4"), clip)
	putFile(filepath.Join(p.Dir, "marketing", "video", "notes.txt"), []byte("x"))
	putFile(filepath.Join(p.Dir, "secret.mp4"), []byte("client"))
	if err := os.Symlink(filepath.Join(p.Dir, "secret.mp4"), filepath.Join(p.Dir, "marketing", "video", "link.mp4")); err != nil {
		t.Log("no symlinks here:", err)
	}

	get := func(target, ranges string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, "http://studio"+target, nil)
		if ranges != "" {
			req.Header.Set("Range", ranges)
		}
		rec := httptest.NewRecorder()
		http.StripPrefix(videoRoute, videos).ServeHTTP(rec, req)
		return rec
	}
	if rec := get(videoRoute+"/marketing/video/renders/promo.mp4", ""); rec.Code != 200 || rec.Body.String() != string(clip) || rec.Header().Get("Content-Type") != "video/mp4" {
		t.Fatalf("render: %d %q %q", rec.Code, rec.Body.String(), rec.Header().Get("Content-Type"))
	}
	if rec := get(videoRoute+"/marketing/video/renders/promo.mp4", "bytes=2-5"); rec.Code != http.StatusPartialContent || rec.Body.String() != "2345" {
		t.Fatalf("range: %d %q", rec.Code, rec.Body.String())
	}
	for _, target := range []string{
		"/marketing/video/notes.txt",
		"/secret.mp4",
		"/marketing/video/../../secret.mp4",
		"/marketing/video/%2e%2e/%2e%2e/secret.mp4",
		"/marketing/video/link.mp4",
		"/marketing/video/missing.mp4",
	} {
		if rec := get(videoRoute+target, ""); rec.Code != http.StatusNotFound {
			t.Errorf("%s: %d %q", target, rec.Code, rec.Body.String())
		}
	}
	videos.projects = &ProjectService{}
	if rec := get(videoRoute+"/marketing/video/renders/promo.mp4", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("no project: %d", rec.Code)
	}
}
