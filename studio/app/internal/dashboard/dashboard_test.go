package dashboard

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func TestLayout(t *testing.T) {
	dir := t.TempDir()
	if l, err := Load(dir); err != nil || len(l.Order)+len(l.Hidden) != 0 {
		t.Fatalf("new project: %+v, %v", l, err)
	}
	if err := Save(dir, Layout{Order: []string{"tokens", "progress", "tokens", "../x", "Tasks"}, Hidden: []string{"today"}}); err != nil {
		t.Fatal(err)
	}
	l, err := Load(dir)
	if err != nil || !slices.Equal(l.Order, []string{"tokens", "progress"}) || !slices.Equal(l.Hidden, []string{"today"}) {
		t.Errorf("layout = %+v, %v", l, err)
	}
	if ignore, _ := os.ReadFile(filepath.Join(dir, ".doyen", "studio", ".gitignore")); string(ignore) != "*\n" {
		t.Errorf("gitignore = %q", ignore)
	}
}
