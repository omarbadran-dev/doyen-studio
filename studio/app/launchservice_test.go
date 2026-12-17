package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

func launchProject(t *testing.T) (*LaunchService, string, string) {
	t.Helper()
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	state := t.TempDir()
	s := &LaunchService{
		projects:  &ProjectService{dir: p.Dir},
		terminals: &TerminalService{projects: &ProjectService{dir: p.Dir}},
		lookPath:  func(string) (string, error) { return "", errors.New("not installed") },
		resolve: func(_ context.Context, host string) ([]string, error) {
			if host == "nour-salon.com" || host == "broken.com" {
				return []string{"203.0.113.7"}, nil
			}
			return nil, errors.New("no such host")
		},
		fetch: func(_ context.Context, url string) (int, error) {
			if strings.Contains(url, "broken.com") {
				return 0, errors.New("tls: failed to verify certificate: x509: certificate is valid for other.com")
			}
			return 200, nil
		},
		stateBase: func() string { return state },
		now:       func() time.Time { return time.Date(2026, 12, 13, 1, 0, 0, 0, time.UTC) },
	}
	return s, p.Dir, state
}

func TestTheDomainIsCheckedBeforeTheStageCanEnd(t *testing.T) {
	launch, _, _ := launchProject(t)
	if _, err := launch.CheckDomain("not a domain"); err == nil {
		t.Fatal("saved a bad domain")
	}
	view, err := launch.CheckDomain("new-salon.com")
	must(t, err)
	if view.Launch.Live || !strings.Contains(view.Launch.Problem, "DNS") {
		t.Fatalf("unpointed domain: %+v", view.Launch)
	}
	view, err = launch.CheckDomain("broken.com")
	must(t, err)
	if view.Launch.Live || !strings.Contains(view.Launch.Problem, "certificate") {
		t.Fatalf("broken HTTPS: %+v", view.Launch)
	}
	view, err = launch.CheckDomain("https://Nour-Salon.com/")
	must(t, err)
	if !view.Launch.Live || view.Launch.Domain != "nour-salon.com" || view.Launch.Problem != "" {
		t.Fatalf("live domain: %+v", view.Launch)
	}
}

func TestTheHandoverIsWrittenOnceWithWhatStudioKnows(t *testing.T) {
	launch, dir, state := launchProject(t)
	site, _ := filepath.Abs(filepath.Join(dir, "site"))
	sum := sha256.Sum256([]byte(site))
	records := filepath.Join(state, "doyen", hex.EncodeToString(sum[:])[:16])
	must(t, os.MkdirAll(records, 0o700))
	must(t, os.WriteFile(filepath.Join(records, "releases.json"), []byte(`[
{"target":"production","at":"2026-12-12T20:00:00Z","ok":true,"url":"https://nour.vercel.app","commit":"abcdef1234567"},
{"target":"staging","time":"2026-12-12T21:00:00Z","ok":false,"url":null,"fingerprint":"9f2c"}]`), 0o600))
	_, err := launch.SetHost("cloudflare")
	must(t, err)
	_, err = launch.CheckDomain("nour-salon.com")
	must(t, err)

	view, err := launch.StartHandover()
	must(t, err)
	if !view.HandoverExists || len(view.Releases) != 2 || view.Releases[0].Target != "staging" || view.Releases[0].At != "2026-12-12T21:00:00Z" {
		t.Fatalf("view = %+v", view)
	}
	path := filepath.Join(dir, "documents", "handover.md")
	data, err := os.ReadFile(path)
	must(t, err)
	for _, want := range []string{"Nour Salon", "https://nour-salon.com", "abcdef1", "Cloudflare Pages"} {
		if !strings.Contains(string(data), want) {
			t.Fatalf("handover lacks %q:\n%s", want, data)
		}
	}
	must(t, os.WriteFile(path, []byte("edited"), 0o644))
	_, err = launch.StartHandover()
	must(t, err)
	if data, _ := os.ReadFile(path); string(data) != "edited" {
		t.Fatal("the handover was replaced")
	}
}

func TestTheReleaseNeedsDoyenAndADeployCommand(t *testing.T) {
	launch, dir, _ := launchProject(t)
	if _, err := launch.Release("production"); err == nil {
		t.Fatal("released without doyen")
	}
	launch.lookPath = func(name string) (string, error) { return "/usr/bin/" + name, nil }
	if _, err := launch.Release("everywhere"); err == nil {
		t.Fatal("an unknown target was accepted")
	}
	if _, err := launch.Release("production"); err == nil || !strings.Contains(err.Error(), "project.json") {
		t.Fatalf("released with no deploy command: %v", err)
	}
	must(t, os.MkdirAll(filepath.Join(dir, "site", ".doyen"), 0o755))
	must(t, os.WriteFile(filepath.Join(dir, "site", ".doyen", "project.json"), []byte(`{"release":{"production":["vercel","--prod"]}}`), 0o644))
	view, err := launch.Launch()
	must(t, err)
	if !view.HasRelease {
		t.Fatal("the deploy command was not seen")
	}
}

func TestDoyenIsNotOfferedAsANewSession(t *testing.T) {
	terminals := &TerminalService{projects: &ProjectService{dir: t.TempDir()}}
	if _, err := terminals.Start("doyen", 80, 24); err == nil {
		t.Fatal("doyen was opened as a session")
	}
	for _, tool := range terminals.Tools() {
		if tool.ID == "doyen" {
			t.Fatal("doyen is listed as a tool")
		}
	}
}

func TestTheHostIsOneStudioKnowsAndADomainCheckKeepsIt(t *testing.T) {
	launch, _, _ := launchProject(t)
	if _, err := launch.SetHost("somewhere-else"); err == nil {
		t.Fatal("an unknown host was kept")
	}
	view, err := launch.SetHost("vercel")
	must(t, err)
	if view.Launch.Host != "vercel" {
		t.Fatalf("host = %q", view.Launch.Host)
	}
	view, err = launch.CheckDomain("nour-salon.com")
	must(t, err)
	if view.Launch.Host != "vercel" {
		t.Fatalf("the domain check dropped the host: %+v", view.Launch)
	}
	for _, h := range launch.Hosts() {
		if !strings.HasPrefix(h.Site, "https://") || !strings.HasPrefix(h.Pricing, "https://") || h.Name == "" {
			t.Errorf("host %+v", h)
		}
	}
}
