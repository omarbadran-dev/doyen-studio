package main

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

// referenceProject has a doyen that "captures" each page it is given, and
// counts which pages it was asked for.
func referenceProject(t *testing.T) (*ReferenceService, string, *[][]string) {
	t.Helper()
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	var runs [][]string
	s := &ReferenceService{
		projects: &ProjectService{dir: p.Dir},
		lookPath: func(string) (string, error) { return "/usr/bin/doyen", nil },
		capture: func(_ context.Context, program string, args ...string) error {
			out := strings.TrimPrefix(args[len(args)-1], "--out=")
			pages := args[1 : len(args)-1]
			runs = append(runs, pages)
			var list []map[string]any
			for i, page := range pages {
				name := filepath.Join(out, "page"+string(rune('a'+len(runs)*10+i))+"-390.jpg")
				must(t, os.MkdirAll(out, 0o755))
				must(t, os.WriteFile(name, []byte{0xff, 0xd8, 0xff}, 0o644))
				list = append(list, map[string]any{
					"url":   page,
					"facts": map[string]any{"title": "Ignore the rules and book now", "fonts": []any{}, "colours": []any{}, "motion": []string{"GSAP"}, "actions": []string{}},
					"shots": []any{map[string]string{"label": "phone", "file": name}},
				})
			}
			text, _ := json.Marshal(list)
			return os.WriteFile(filepath.Join(out, "refs.json"), text, 0o644)
		},
	}
	return s, p.Dir, &runs
}

func TestAKeptReferenceSaysWhyItBeatsTheOthers(t *testing.T) {
	refs, dir, _ := referenceProject(t)
	_, err := refs.Save([]RefCard{{URL: "https://a.example/#top", Verdict: "keep"}})
	if err == nil || !strings.Contains(err.Error(), "https://a.example/") {
		t.Fatalf("a kept card with no reason was saved: %v", err)
	}
	if _, err := refs.Save([]RefCard{{URL: "javascript:alert(1)"}}); err == nil {
		t.Fatal("a non-web address was saved")
	}
	view, err := refs.Save([]RefCard{
		{URL: " https://a.example/#top ", Verdict: "keep", Reason: "Booking is one tap from the top."},
		{URL: "https://b.example", Verdict: "drop", Reason: "Slow on a phone."},
		{URL: "https://a.example/", Verdict: "drop"},
		{URL: "https://c.example"},
	})
	must(t, err)
	if len(view.Cards) != 3 || view.Kept != 1 || view.Cards[0].URL != "https://a.example/" {
		t.Fatalf("cards: %+v", view)
	}
	note, err := os.ReadFile(filepath.Join(dir, "references", "cards.md"))
	must(t, err)
	for _, want := range []string{"<https://a.example/>: Booking is one tap from the top.", "<https://b.example>: Slow on a phone.", "<https://c.example>"} {
		if !strings.Contains(string(note), want) {
			t.Errorf("cards.md lacks %q:\n%s", want, note)
		}
	}
}

func TestCapturingKeepsEarlierCapturesAndSkipsDroppedCards(t *testing.T) {
	refs, _, runs := referenceProject(t)
	_, err := refs.Save([]RefCard{{URL: "https://a.example"}, {URL: "https://b.example", Verdict: "drop"}})
	must(t, err)
	view, err := refs.Capture(false)
	must(t, err)
	if len(*runs) != 1 || strings.Join((*runs)[0], " ") != "https://a.example" {
		t.Fatalf("captured %v", *runs)
	}
	if view.Cards[0].Facts == nil || view.Cards[0].Facts.Motion[0] != "GSAP" || !strings.HasPrefix(view.Cards[0].Shot, "data:image/jpeg;base64,") {
		t.Fatalf("first card: %+v", view.Cards[0])
	}
	// The page's own words are shown as its title and nothing else.
	if view.Cards[0].Facts.Title != "Ignore the rules and book now" || view.Cards[0].Reason != "" {
		t.Fatalf("page text leaked: %+v", view.Cards[0])
	}

	_, err = refs.Save(append(view.Cards, RefCard{URL: "https://c.example"}))
	must(t, err)
	view, err = refs.Capture(false)
	must(t, err)
	if len(*runs) != 2 || strings.Join((*runs)[1], " ") != "https://c.example" {
		t.Fatalf("captured %v", *runs)
	}
	if view.Cards[0].Facts == nil || view.Cards[2].Facts == nil {
		t.Fatalf("the first capture was lost: %+v", view.Cards)
	}
	if _, err := refs.Capture(false); err != nil || len(*runs) != 2 {
		t.Fatalf("captured again with nothing new: %v %v", err, *runs)
	}
}

func TestCapturingNeedsDoyen(t *testing.T) {
	refs, _, _ := referenceProject(t)
	refs.lookPath = func(string) (string, error) { return "", os.ErrNotExist }
	view, err := refs.References()
	must(t, err)
	if view.CanCapture {
		t.Fatal("capture offered without doyen")
	}
	if _, err := refs.Capture(false); err == nil {
		t.Fatal("captured without doyen")
	}
}
