package main

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

func TestTheLogoCardShowsWhatTheSkillWroteAndTheTrademarkNote(t *testing.T) {
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	logos := &LogoService{
		projects:  &ProjectService{dir: p.Dir},
		installed: func() bool { return true },
		now:       func() time.Time { return time.Date(2026, 12, 13, 9, 0, 0, 0, time.UTC) },
	}
	view, err := logos.Logo()
	must(t, err)
	if !view.Installed || len(view.Files) != 0 || view.Trademark.Searched != "" {
		t.Fatalf("empty view = %+v", view)
	}
	must(t, os.MkdirAll(filepath.Join(p.Dir, "logo", "favicon"), 0o755))
	must(t, os.WriteFile(filepath.Join(p.Dir, "logo", "nour-mark.svg"), []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`), 0o644))
	must(t, os.WriteFile(filepath.Join(p.Dir, "logo", "favicon", "favicon.ico"), []byte{0, 0, 1, 0}, 0o644))
	must(t, os.WriteFile(filepath.Join(p.Dir, "logo", "brand-guidelines.md"), []byte("# Nour"), 0o644))
	view, err = logos.Logo()
	must(t, err)
	if len(view.Files) != 2 || view.Files[0].File != "logo/nour-mark.svg" || !view.Files[1].Favicon || view.Guidelines != "logo/brand-guidelines.md" {
		t.Fatalf("view = %+v", view)
	}
	// An SVG is shown as a picture, where its script never runs.
	if !strings.HasPrefix(view.Files[0].Image, "data:image/svg+xml;base64,") || view.Files[1].Image != "" {
		t.Fatalf("images = %q %q", view.Files[0].Image, view.Files[1].Image)
	}

	if _, err := logos.SaveTrademark("  ", ""); err == nil {
		t.Fatal("a note without a register was kept")
	}
	view, err = logos.SaveTrademark("WIPO Global Brand Database", "No close match in class 44")
	must(t, err)
	if view.Trademark != (Trademark{Searched: "2026-12-13", Where: "WIPO Global Brand Database", Result: "No close match in class 44"}) {
		t.Fatalf("trademark = %+v", view.Trademark)
	}
	if !strings.Contains(logos.Prompt(), "logo/") {
		t.Fatal("the prompt does not say where the files go")
	}
}

func TestTheLogoSkillIsFoundWhereClaudeCodeInstalledIt(t *testing.T) {
	config := t.TempDir()
	t.Setenv("CLAUDE_CONFIG_DIR", config)
	found := func() string { return claudePlugin(logoPlugin, func(folder string) string { return folder }) }
	if found() != "" {
		t.Fatal("found without installed_plugins.json")
	}
	folder := filepath.Join(config, "plugins", "cache", "logo-design")
	must(t, os.MkdirAll(folder, 0o755))
	must(t, os.WriteFile(filepath.Join(config, "plugins", "installed_plugins.json"),
		[]byte(`{"plugins":{"logo-design@logo-design-skill":[{"installPath":`+strconv.Quote(folder)+`}]}}`), 0o644))
	if found() != folder {
		t.Fatalf("found %q", found())
	}
}
