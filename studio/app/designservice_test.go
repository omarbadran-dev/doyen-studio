package main

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

func designProject(t *testing.T, gh bool) (*DesignService, string, *[]string) {
	t.Helper()
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	var ran []string
	s := &DesignService{
		projects: &ProjectService{dir: p.Dir},
		lookPath: func(name string) (string, error) {
			if name == "gh" && !gh {
				return "", errors.New("not installed")
			}
			return "/usr/bin/" + name, nil
		},
		run: func(_ context.Context, dir, program string, args ...string) (string, error) {
			ran = append(ran, filepath.Base(dir)+": "+filepath.Base(program)+" "+strings.Join(args, " "))
			switch {
			case args[0] == "init":
				return "", os.MkdirAll(filepath.Join(dir, ".git"), 0o755)
			case args[0] == "repo":
				return "https://github.com/omar/nour-salon\n", nil
			}
			return "", nil
		},
	}
	return s, p.Dir, &ran
}

func TestTheDesignDocumentIsStartedOnceAndNeverReplaced(t *testing.T) {
	design, dir, _ := designProject(t, false)
	view, err := design.StartDesign()
	must(t, err)
	if !view.Exists || view.Name != "nour-salon" || view.CanGitHub {
		t.Fatalf("%+v", view)
	}
	path := filepath.Join(dir, "documents", "design.md")
	must(t, os.WriteFile(path, []byte("# Mine\n"), 0o644))
	_, err = design.StartDesign()
	must(t, err)
	if text, _ := os.ReadFile(path); string(text) != "# Mine\n" {
		t.Fatalf("replaced: %s", text)
	}
}

func TestTheCodeIsKeptHereOrOnAPrivateGitHubRepository(t *testing.T) {
	design, _, ran := designProject(t, true)
	if _, err := design.KeepCode("github", "bad name"); err == nil {
		t.Fatal("a bad name was sent to GitHub")
	}
	view, err := design.KeepCode("local", "")
	must(t, err)
	if view.Repo.Choice != "local" || strings.Join(*ran, "|") != "site: git init -q" {
		t.Fatalf("%+v %v", view.Repo, *ran)
	}
	view, err = design.KeepCode("github", "nour-salon")
	must(t, err)
	if view.Repo.Choice != "github" || view.Repo.URL != "https://github.com/omar/nour-salon" {
		t.Fatalf("%+v", view.Repo)
	}
	// The repository is private, made from site/ only, and nothing is pushed.
	last := (*ran)[len(*ran)-1]
	if last != "site: gh repo create nour-salon --private --source=. --remote=origin" {
		t.Fatalf("ran %v", *ran)
	}
	if _, err := design.KeepCode("github", "again"); err == nil {
		t.Fatal("a second repository was made")
	}
}

func TestGitHubNeedsItsCLI(t *testing.T) {
	design, _, ran := designProject(t, false)
	if _, err := design.KeepCode("github", "nour-salon"); err == nil {
		t.Fatal("no GitHub CLI, yet it went on")
	}
	for _, r := range *ran {
		if strings.Contains(r, "gh ") {
			t.Fatalf("ran %v", *ran)
		}
	}
}
