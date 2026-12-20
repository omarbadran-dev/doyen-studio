package main

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestTheSpeechModelDownloadsWithOneButton(t *testing.T) {
	model := append([]byte("lmgg"), bytes.Repeat([]byte{1}, 2<<20)...)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/ggml-base.bin" {
			_, _ = w.Write(model)
			return
		}
		_, _ = w.Write(bytes.Repeat([]byte("<html>not found</html>"), 1<<16))
	}))
	defer server.Close()
	home := t.TempDir()
	s := newVoiceService(home)
	s.lookPath = func(string) (string, error) { return "", os.ErrNotExist }

	s.modelURL = server.URL + "/elsewhere"
	if err := s.DownloadModel(); err == nil {
		t.Error("a web page was kept as a model")
	}
	if s.Status().Model {
		t.Error("a model shows as there after a bad download")
	}

	s.modelURL = server.URL + "/ggml-base.bin"
	if err := s.DownloadModel(); err != nil {
		t.Fatal(err)
	}
	if !s.Status().Model {
		t.Error("the model is not found after downloading it")
	}
	left, _ := filepath.Glob(filepath.Join(home, "whisper", "*.part"))
	if len(left) != 0 {
		t.Errorf("half-downloaded files left: %v", left)
	}
}

func TestWhisperInStudiosFolderIsFound(t *testing.T) {
	home := t.TempDir()
	s := newVoiceService(home)
	s.lookPath = func(string) (string, error) { return "", os.ErrNotExist }
	if s.Status().Program {
		t.Fatal("found a program that is not there")
	}
	must := func(err error) {
		if err != nil {
			t.Fatal(err)
		}
	}
	must(os.MkdirAll(filepath.Join(home, "whisper"), 0o755))
	must(os.WriteFile(filepath.Join(home, "whisper", "whisper-cli"), []byte("x"), 0o755))
	if !s.Status().Program {
		t.Error("whisper-cli in Studio's whisper folder was not found")
	}
}
