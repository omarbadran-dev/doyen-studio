package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

func directionProject(t *testing.T) (*DirectionService, string) {
	t.Helper()
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	return &DirectionService{projects: &ProjectService{dir: p.Dir}, now: func() time.Time {
		return time.Date(2026, 12, 13, 10, 0, 0, 0, time.UTC)
	}}, p.Dir
}

func TestTheClientPicksOneOfTwoOrThreeDirections(t *testing.T) {
	directions, dir := directionProject(t)
	view, err := directions.Add("Warm Sand")
	must(t, err)
	if len(view.Directions) != 1 || view.Directions[0].ID != "warm-sand" || view.Directions[0].Name != "Warm Sand" {
		t.Fatalf("%+v", view)
	}
	if _, err := directions.Choose("warm-sand", ""); err == nil {
		t.Fatal("chose from one direction")
	}
	// The AI's folder, with real components and a screenshot.
	night := filepath.Join(dir, "directions", "night")
	must(t, os.MkdirAll(night, 0o755))
	must(t, os.WriteFile(filepath.Join(night, "direction.json"), []byte(`{"name":"Night","idea":"Dark and calm.","fonts":"Cairo","colours":["#101010","red","#C9A227"]}`), 0o644))
	must(t, os.WriteFile(filepath.Join(night, "index.html"), []byte("<button>Book</button>"), 0o644))
	must(t, os.WriteFile(filepath.Join(night, "phone.png"), []byte("\x89PNG"), 0o644))
	must(t, os.WriteFile(filepath.Join(night, "notes.txt"), []byte("not an image"), 0o644))
	must(t, os.MkdirAll(filepath.Join(dir, "directions", "Bad Name"), 0o755))

	view, err = directions.Directions()
	must(t, err)
	if len(view.Directions) != 2 {
		t.Fatalf("%+v", view.Directions)
	}
	n := view.Directions[0]
	if n.ID != "night" || !n.Preview || len(n.Images) != 1 || !strings.HasPrefix(n.Images[0], "data:image/png;base64,") || strings.Join(n.Colours, " ") != "#101010 #C9A227" {
		t.Fatalf("night: %+v", n)
	}
	if _, err := directions.Save(Direction{ID: "warm-sand", Name: "Warm Sand", Colours: []string{"sand"}}); err == nil {
		t.Fatal("saved a colour that is not one")
	}
	if _, err := directions.Save(Direction{ID: "../night", Name: "x"}); err == nil {
		t.Fatal("saved outside directions/")
	}
	_, err = directions.Save(Direction{ID: "warm-sand", Name: "Warm Sand", Idea: "Light, for mothers booking at night.", Fonts: "IBM Plex Sans Arabic", Colours: []string{"#F6EFE6"}})
	must(t, err)

	view, err = directions.Choose("warm-sand", "She liked the photos.")
	must(t, err)
	if view.Chosen != "warm-sand" || !view.Directions[1].Chosen || view.Directions[0].Chosen {
		t.Fatalf("%+v", view)
	}
	text, err := os.ReadFile(filepath.Join(dir, "direction.md"))
	must(t, err)
	for _, want := range []string{"Warm Sand", "2026-12-13", "Light, for mothers booking at night.", "IBM Plex Sans Arabic", "`#f6efe6`", "She liked the photos.", "Night"} {
		if !strings.Contains(string(text), want) {
			t.Errorf("direction.md lacks %q:\n%s", want, text)
		}
	}

	_, err = directions.Add("Third")
	must(t, err)
	if _, err := directions.Add("Fourth"); err == nil {
		t.Fatal("a fourth direction was added")
	}
}
