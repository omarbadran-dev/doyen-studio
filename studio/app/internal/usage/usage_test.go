package usage

import (
	"os"
	"path/filepath"
	"testing"
)

func TestRecord(t *testing.T) {
	dir := t.TempDir()
	if r, err := Load(dir); err != nil || r.Tokens != 0 || len(r.Runs) != 0 {
		t.Fatalf("new project: %+v, %v", r, err)
	}
	if _, err := Add(dir, Run{Input: 1000, Cached: 900, Output: 50}); err != nil {
		t.Fatal(err)
	}
	Add(dir, Run{Input: 10, Output: 5})
	budget := 500
	if _, err := SetBudget(dir, &budget); err != nil {
		t.Fatal(err)
	}
	r, err := Load(dir)
	if err != nil || r.Tokens != 165 || len(r.Runs) != 2 || r.Budget == nil || *r.Budget != 500 {
		t.Errorf("record = %+v, %v", r, err)
	}
	if ignore, _ := os.ReadFile(filepath.Join(dir, ".doyen", "studio", ".gitignore")); string(ignore) != "*\n" {
		t.Errorf("gitignore = %q", ignore)
	}
}

func TestOldRunsAreDroppedButStillCounted(t *testing.T) {
	dir := t.TempDir()
	change(dir, func(r *Record) {
		r.Runs = make([]Run, keep)
		r.Tokens = 1000
	})
	r, _ := Add(dir, Run{Output: 7})
	if len(r.Runs) != keep || r.Tokens != 1007 || r.Runs[keep-1].Output != 7 {
		t.Errorf("%d runs, %d tokens", len(r.Runs), r.Tokens)
	}
}
