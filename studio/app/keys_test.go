package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// Keys the person saves go to the password store only: none of them may be
// written into Studio's own files, which sync, back up and get shared (#135).
func TestSavedKeysNeverLandInStudiosFiles(t *testing.T) {
	const claudeKey, addressKey, imageToken = "sk-ant-api03-never-in-a-file", "k-never-in-a-file", "cf-token-never-in-a-file"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("x-api-key") == claudeKey {
			return
		}
		if r.Header.Get("Authorization") == "Bearer "+addressKey {
			fmt.Fprint(w, `{"data":[{"id":"a-model"}]}`)
			return
		}
		w.WriteHeader(http.StatusUnauthorized)
	}))
	defer server.Close()

	ai, keys := testAI(t)
	ai.anthropic = server.URL
	must(t, ai.SaveClaudeKey(claudeKey))
	must(t, ai.AddAddress("Mine", server.URL, addressKey))

	images := &ImageService{home: ai.home, keys: keys, getenv: func(string) string { return "" }}
	if _, err := images.SaveSetup(strings.Repeat("a1", 16), imageToken); err != nil {
		t.Fatal(err)
	}

	if len(keys) != 3 {
		t.Fatalf("the password store holds %d keys, want 3: %v", len(keys), keys)
	}
	files := 0
	must(t, filepath.WalkDir(ai.home, func(path string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		files++
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		for _, key := range []string{claudeKey, addressKey, imageToken} {
			if strings.Contains(string(data), key) {
				t.Errorf("%s holds a saved key", filepath.Base(path))
			}
		}
		return nil
	}))
	if files == 0 {
		t.Fatal("Studio wrote no files, so the check proved nothing")
	}
}
