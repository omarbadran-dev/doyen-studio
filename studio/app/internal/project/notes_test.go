package project

import (
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

func TestNotesLinkToEachOther(t *testing.T) {
	p := newProject(t)
	index := readFile(t, filepath.Join(p.Dir, NotesIndex))

	links := regexp.MustCompile(`\[\[([^\]|]+)`).FindAllStringSubmatch(index, -1)
	if len(links) < 4 {
		t.Fatalf("the index links to %d notes:\n%s", len(links), index)
	}
	for _, name := range []string{"offer.md", "requirements.md", "references/README.md", "decisions.md"} {
		if !strings.Contains(readFile(t, filepath.Join(p.Dir, filepath.FromSlash(name))), "[[project") {
			t.Errorf("%s does not link back to the index", name)
		}
	}
}

func TestEnsureNotesKeepsWhatIsThere(t *testing.T) {
	dir := t.TempDir()
	writeFile(t, filepath.Join(dir, "offer.md"), "my own offer")

	if err := EnsureNotes(dir, "client"); err != nil {
		t.Fatal(err)
	}
	if got := readFile(t, filepath.Join(dir, "offer.md")); got != "my own offer" {
		t.Errorf("offer.md was changed to %q", got)
	}
	if got := readFile(t, filepath.Join(dir, "requirements.md")); !strings.Contains(got, "[[offer") {
		t.Errorf("requirements.md: %q", got)
	}
}

func TestNotesFollowTheLanguage(t *testing.T) {
	lang.Set("en")
	defer lang.Set("ar")
	dir := t.TempDir()
	if err := EnsureNotes(dir, "Nour Salon"); err != nil {
		t.Fatal(err)
	}
	if got := readFile(t, filepath.Join(dir, "offer.md")); !strings.HasPrefix(got, "# Offer: Nour Salon") {
		t.Errorf("got %q", got)
	}
}
