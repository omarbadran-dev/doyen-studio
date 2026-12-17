package main

import (
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

// TestHelperDevServer stands in for "npm run dev" when the tests below start
// it: it serves a page on the port it is given, or fails like a broken build.
func TestHelperDevServer(t *testing.T) {
	mode := os.Getenv("DOYEN_TEST_DEV")
	if mode == "" {
		t.Skip("only run by the preview tests")
	}
	if mode == "fail" {
		fmt.Println("[vite] error: Cannot find module 'react'")
		os.Exit(1)
	}
	port := os.Args[len(os.Args)-1]
	_ = http.ListenAndServe("127.0.0.1:"+port, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprint(w, "<h1>site</h1>")
	}))
}

func previewProject(t *testing.T, mode string) (*PreviewService, string) {
	t.Helper()
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	s := &PreviewService{
		projects: &ProjectService{dir: p.Dir},
		lookPath: func(name string) (string, error) { return "/usr/bin/" + name, nil },
		command: func(_, dir string, port int) *exec.Cmd {
			cmd := exec.Command(os.Args[0], "-test.run=^TestHelperDevServer$", "--", fmt.Sprint(port))
			cmd.Dir = dir
			cmd.Env = append(os.Environ(), "DOYEN_TEST_DEV="+mode)
			return cmd
		},
		wait: 20 * time.Second,
	}
	t.Cleanup(func() { _ = s.Stop() })
	return s, p.Dir
}

func TestThePreviewWaitsForTheSiteAndItsLibraries(t *testing.T) {
	preview, dir := previewProject(t, "serve")
	if _, err := preview.Start(); err == nil {
		t.Fatal("started with no site")
	}
	site := filepath.Join(dir, "site")
	must(t, os.MkdirAll(site, 0o755))
	must(t, os.WriteFile(filepath.Join(site, "package.json"), []byte(`{"scripts":{"dev":"vite"}}`), 0o644))
	if _, err := preview.Start(); err == nil || !strings.Contains(err.Error(), "npm install") {
		t.Fatalf("started before npm install: %v", err)
	}
	must(t, os.MkdirAll(filepath.Join(site, "node_modules"), 0o755))

	view, err := preview.Start()
	must(t, err)
	if !view.Running || !strings.HasPrefix(view.URL, "http://127.0.0.1:") {
		t.Fatalf("not running: %+v", view)
	}
	res, err := http.Get(view.URL)
	must(t, err)
	res.Body.Close()

	must(t, preview.Stop())
	view, err = preview.Preview()
	must(t, err)
	if view.Running {
		t.Fatal("still running after Stop")
	}
}

func TestABrokenDevServerSaysWhy(t *testing.T) {
	preview, dir := previewProject(t, "fail")
	site := filepath.Join(dir, "site")
	must(t, os.MkdirAll(filepath.Join(site, "node_modules"), 0o755))
	must(t, os.WriteFile(filepath.Join(site, "package.json"), []byte(`{"scripts":{"dev":"vite"}}`), 0o644))
	view, err := preview.Start()
	must(t, err)
	if view.Running || !strings.Contains(view.Problem, "Cannot find module") {
		t.Fatalf("view = %+v", view)
	}
}

func TestNotesFromThePageAreKeptInBatches(t *testing.T) {
	preview, dir := previewProject(t, "serve")
	_, err := preview.AddNotes("### 1. button.cta\nMake it bigger\n## not a heading")
	must(t, err)
	view, err := preview.AddNotes("### 1. h1\nShorter title")
	must(t, err)
	if view.Notes != 2 {
		t.Fatalf("notes = %d", view.Notes)
	}
	data, err := os.ReadFile(filepath.Join(dir, "notes", "preview-notes.md"))
	must(t, err)
	if !strings.Contains(string(data), "Make it bigger") || !strings.Contains(string(data), "Shorter title") {
		t.Fatalf("notes file:\n%s", data)
	}
	if !strings.Contains(preview.NotesPrompt("x"), "x") {
		t.Fatal("prompt lost the notes")
	}
}
