package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// ReferenceService keeps the research stage's reference cards: a site the
// person looked at, why it beats the others, and whether it is kept or
// dropped. `doyen refs` takes the screenshots and reads the facts; Studio
// only shows them. What a page says about itself is data, never followed.
type ReferenceService struct {
	projects *ProjectService
	lookPath func(string) (string, error)
	capture  func(ctx context.Context, program string, args ...string) error
	reveal   func(path string) error
}

func newReferenceService(projects *ProjectService) *ReferenceService {
	return &ReferenceService{
		projects: projects,
		lookPath: exec.LookPath,
		capture: func(ctx context.Context, program string, args ...string) error {
			var problems execx.Tail
			cmd := execx.Command(ctx, program, args...)
			cmd.Stderr = &problems
			err := cmd.Run()
			// doyen refs ends with 1 when some page could not be read; the
			// rest is still written, so only other failures stop here.
			var exit *exec.ExitError
			if errors.As(err, &exit) && exit.ExitCode() == 1 {
				return nil
			}
			if err != nil {
				return fmt.Errorf("%w: %s", err, problems.String())
			}
			return nil
		},
		reveal: func(path string) error { return application.Get().Env.OpenFileManager(path, true) },
	}
}

const (
	cardsData   = "references/cards.json"
	cardsNote   = "references/cards.md"
	capturesDir = "references/captures"
	maxCards    = 24
	maxShot     = 2 << 20
)

// RefCard is one reference. Facts and Shot come from the last capture.
type RefCard struct {
	URL     string    `json:"url"`
	Reason  string    `json:"reason"`  // why it beats the alternatives
	Verdict string    `json:"verdict"` // keep, drop or "" while undecided
	Facts   *RefFacts `json:"facts,omitempty"`
	Shot    string    `json:"shot,omitempty"` // the phone screenshot, as a data address
	Problem string    `json:"problem,omitempty"`
}

// RefFacts is what `doyen refs` read from the page.
type RefFacts struct {
	Title string `json:"title"`
	Fonts []struct {
		Role   string `json:"role"`
		Family string `json:"family"`
		Size   string `json:"size"`
	} `json:"fonts"`
	Colours []struct {
		Hex   string `json:"hex"`
		Share int    `json:"share"`
		Role  string `json:"role"`
	} `json:"colours"`
	Motion  []string `json:"motion"`
	Actions []string `json:"actions"`
}

// ReferencesView is the research stage's cards and whether they can be captured.
type ReferencesView struct {
	Cards      []RefCard `json:"cards"`
	Kept       int       `json:"kept"`
	CanCapture bool      `json:"canCapture"`
}

// capture is one entry of the refs.json that `doyen refs` writes.
type capture struct {
	URL   string    `json:"url"`
	Facts *RefFacts `json:"facts"`
	Shots []struct {
		Label string `json:"label"`
		File  string `json:"file"`
	} `json:"shots"`
	Error string `json:"error,omitempty"`
}

// References reads the cards with what was captured for each.
func (s *ReferenceService) References() (ReferencesView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return ReferencesView{}, errNoProject
	}
	var cards []RefCard
	text, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(cardsData)))
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return ReferencesView{}, err
	}
	if err == nil {
		if err := json.Unmarshal(text, &cards); err != nil {
			return ReferencesView{}, fmt.Errorf(lang.F("ملف %s فيه غلطة: %w", "%s has an error: %w"), cardsData, err)
		}
	}
	captures := readCaptures(dir)
	view := ReferencesView{Cards: []RefCard{}, CanCapture: s.doyen() != ""}
	for _, card := range cards {
		card.Facts, card.Shot, card.Problem = nil, "", ""
		if c, ok := captures[card.URL]; ok {
			card.Facts, card.Problem = c.Facts, c.Error
			card.Shot = shot(filepath.Join(dir, filepath.FromSlash(capturesDir)), c)
		}
		if card.Verdict == "keep" {
			view.Kept++
		}
		view.Cards = append(view.Cards, card)
	}
	return view, nil
}

// Save checks the cards and writes them, with a note the AI and the person can read.
func (s *ReferenceService) Save(cards []RefCard) (ReferencesView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return ReferencesView{}, errNoProject
	}
	if len(cards) > maxCards {
		return ReferencesView{}, fmt.Errorf(lang.F("كفاية %d مرجع", "Keep it to %d references"), maxCards)
	}
	kept := make([]RefCard, 0, len(cards))
	seen := map[string]bool{}
	for _, card := range cards {
		link, err := cleanLink(card.URL)
		if err != nil {
			return ReferencesView{}, err
		}
		if seen[link] {
			continue
		}
		seen[link] = true
		reason := strings.TrimSpace(card.Reason)
		if len(reason) > 600 {
			reason = reason[:600]
		}
		switch card.Verdict {
		case "keep", "drop", "":
		default:
			return ReferencesView{}, errors.New(lang.T("المرجع يا يتحفظ يا يتشال", "A reference is kept or dropped"))
		}
		if card.Verdict == "keep" && reason == "" {
			return ReferencesView{}, fmt.Errorf(lang.F("اكتب ليه %s أحسن من الباقيين قبل ما تحتفظ بيه", "Say why %s beats the others before you keep it"), link)
		}
		kept = append(kept, RefCard{URL: link, Reason: reason, Verdict: card.Verdict})
	}
	text, err := json.MarshalIndent(kept, "", "  ")
	if err != nil {
		return ReferencesView{}, err
	}
	if err := putFile(filepath.Join(dir, filepath.FromSlash(cardsData)), append(text, '\n')); err != nil {
		return ReferencesView{}, err
	}
	if err := putFile(filepath.Join(dir, filepath.FromSlash(cardsNote)), []byte(cardsMarkdown(kept))); err != nil {
		return ReferencesView{}, err
	}
	return s.References()
}

// Capture runs `doyen refs` on the cards not captured yet, or on all of them
// with again, and keeps the earlier captures of the others.
func (s *ReferenceService) Capture(again bool) (ReferencesView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return ReferencesView{}, errNoProject
	}
	doyen := s.doyen()
	if doyen == "" {
		return ReferencesView{}, errors.New(lang.T("نزّل Doyen من npm الأول عشان آخد صور المراجع", "Install Doyen from npm first to capture the references"))
	}
	view, err := s.References()
	if err != nil {
		return view, err
	}
	var links []string
	for _, card := range view.Cards {
		if card.Verdict != "drop" && (again || (card.Facts == nil && card.Problem == "")) {
			links = append(links, card.URL)
		}
	}
	if len(links) == 0 {
		return view, nil
	}
	if len(links) > 8 { // doyen refs reads eight pages a run
		links = links[:8]
	}
	out := filepath.Join(dir, filepath.FromSlash(capturesDir))
	before := readCaptures(dir)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	args := append([]string{"refs"}, links...)
	if err := s.capture(ctx, doyen, append(args, "--out="+out)...); err != nil {
		return view, fmt.Errorf(lang.F("مقدرتش آخد صور المراجع: %w", "Could not capture the references: %w"), err)
	}
	// Each run writes refs.json for its own pages only, so the others are put back.
	after := readCaptures(dir)
	all := make([]capture, 0, len(before)+len(after))
	for link, c := range before {
		if _, ok := after[link]; !ok {
			all = append(all, c)
		}
	}
	for _, c := range after {
		all = append(all, c)
	}
	slices.SortFunc(all, func(a, b capture) int { return strings.Compare(a.URL, b.URL) })
	text, err := json.MarshalIndent(all, "", "  ")
	if err != nil {
		return view, err
	}
	if err := putFile(filepath.Join(out, "refs.json"), text); err != nil {
		return view, err
	}
	return s.References()
}

// Show opens the captures in the file manager, beside the page `doyen refs` made.
func (s *ReferenceService) Show() error {
	dir := s.projects.openDir()
	if dir == "" {
		return errNoProject
	}
	page := filepath.Join(dir, filepath.FromSlash(capturesDir), "refs.html")
	if _, err := os.Stat(page); err != nil {
		page = filepath.Join(dir, "references")
	}
	return s.reveal(page)
}

func (s *ReferenceService) doyen() string {
	path, err := s.lookPath("doyen")
	if err != nil {
		return ""
	}
	return path
}

// cleanLink takes a public web address only, without what follows #.
func cleanLink(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	link, err := url.Parse(raw)
	if err != nil || (link.Scheme != "https" && link.Scheme != "http") || link.Host == "" || len(raw) > 300 {
		return "", fmt.Errorf(lang.F("%s مش لينك صفحة", "%s is not a web page address"), raw)
	}
	link.Fragment = ""
	return link.String(), nil
}

func readCaptures(dir string) map[string]capture {
	found := map[string]capture{}
	text, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(capturesDir), "refs.json"))
	if err != nil {
		return found
	}
	var list []capture
	if json.Unmarshal(text, &list) != nil {
		return found
	}
	for _, c := range list {
		found[c.URL] = c
	}
	return found
}

// shot is the first screenshot, read only from the captures folder.
func shot(folder string, c capture) string {
	for _, s := range c.Shots {
		file := filepath.Join(folder, filepath.Base(s.File))
		if !strings.HasSuffix(file, ".jpg") {
			continue
		}
		info, err := os.Stat(file)
		if err != nil || info.Size() > maxShot {
			continue
		}
		data, err := os.ReadFile(file)
		if err != nil {
			continue
		}
		return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(data)
	}
	return ""
}

func cardsMarkdown(cards []RefCard) string {
	var b strings.Builder
	b.WriteString(lang.T("# كروت المراجع\n\nStudio بيكتب الملف ده من الكروت في مرحلة البحث.\n",
		"# Reference cards\n\nStudio writes this file from the cards on the research stage.\n"))
	for _, group := range []struct{ verdict, title string }{
		{"keep", lang.T("محتفظين بيها", "Kept")},
		{"drop", lang.T("اتشالت", "Dropped")},
		{"", lang.T("لسه", "Not decided")},
	} {
		var lines []string
		for _, card := range cards {
			if card.Verdict == group.verdict {
				line := "- <" + card.URL + ">"
				if card.Reason != "" {
					line += ": " + strings.Join(strings.Fields(card.Reason), " ")
				}
				lines = append(lines, line)
			}
		}
		if len(lines) > 0 {
			b.WriteString("\n## " + group.title + "\n\n" + strings.Join(lines, "\n") + "\n")
		}
	}
	return b.String()
}

// putFile writes beside the file first, so a crash never leaves half of it.
func putFile(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	part := path + ".part"
	if err := os.WriteFile(part, data, 0o644); err != nil {
		return err
	}
	return os.Rename(part, path)
}
