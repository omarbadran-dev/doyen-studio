package main

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// DirectionService keeps the design-direction stage: two or three directions,
// each in its own folder under directions/ with real components (index.html)
// and images, so the client picks one before the build spends tokens. The
// client's pick is written to direction.md, which the stage's gate needs.
type DirectionService struct {
	projects *ProjectService
	now      func() time.Time
	reveal   func(path string) error
}

func newDirectionService(projects *ProjectService) *DirectionService {
	return &DirectionService{projects: projects, now: time.Now, reveal: func(path string) error {
		return application.Get().Env.OpenFileManager(path, true)
	}}
}

const (
	directionsDir  = "directions"
	directionFile  = "direction.md"
	directionData  = "direction.json"
	maxDirections  = 3
	maxImages      = 4
	maxImageBytes  = 3 << 20
	directionIdeas = 800
)

// Direction is one way the site could look.
type Direction struct {
	ID      string   `json:"id"` // its folder under directions/
	Name    string   `json:"name"`
	Idea    string   `json:"idea"`
	Fonts   string   `json:"fonts"`
	Colours []string `json:"colours"`           // #rrggbb
	Images  []string `json:"images,omitempty"`  // as data addresses, read from the folder
	Preview bool     `json:"preview,omitempty"` // the folder has index.html with the real components
	Chosen  bool     `json:"chosen,omitempty"`  // the one in direction.md
	Problem string   `json:"problem,omitempty"` // why direction.json could not be read
}

// DirectionsView is the stage's directions and where the pick is written.
type DirectionsView struct {
	Directions []Direction `json:"directions"`
	File       string      `json:"file"`
	Chosen     string      `json:"chosen"` // the chosen direction's id, "" before
}

var (
	hexColour   = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
	chosenTag   = regexp.MustCompile(`<!-- doyen-direction: ([a-z0-9-]+) -->`)
	directionID = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,39}$`)
)

// slug makes a direction's folder name from what the person called it.
func slug(name string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(name) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
		case b.Len() > 0 && !strings.HasSuffix(b.String(), "-"):
			b.WriteByte('-')
		}
	}
	id := strings.Trim(b.String(), "-")
	if len(id) > 40 {
		id = strings.Trim(id[:40], "-")
	}
	return id
}

// Directions reads the folders under directions/, at most three.
func (s *DirectionService) Directions() (DirectionsView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return DirectionsView{}, errNoProject
	}
	view := DirectionsView{Directions: []Direction{}, File: directionFile}
	if text, err := os.ReadFile(filepath.Join(dir, directionFile)); err == nil {
		if m := chosenTag.FindSubmatch(text); m != nil {
			view.Chosen = string(m[1])
		}
	}
	entries, err := os.ReadDir(filepath.Join(dir, directionsDir))
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return view, err
	}
	for _, entry := range entries {
		if !entry.IsDir() || !directionID.MatchString(entry.Name()) || len(view.Directions) == maxDirections {
			continue
		}
		view.Directions = append(view.Directions, readDirection(filepath.Join(dir, directionsDir, entry.Name()), entry.Name(), view.Chosen))
	}
	return view, nil
}

func readDirection(folder, id, chosen string) Direction {
	d := Direction{ID: id, Name: id, Colours: []string{}, Chosen: id == chosen}
	if text, err := os.ReadFile(filepath.Join(folder, directionData)); err == nil {
		if err := json.Unmarshal(text, &d); err != nil {
			d.Problem = err.Error()
		}
		d.ID, d.Chosen = id, id == chosen
		d.Colours = slices.DeleteFunc(slices.Clone(d.Colours), func(c string) bool { return !hexColour.MatchString(c) })
	}
	d.Images = nil
	_, err := os.Stat(filepath.Join(folder, "index.html"))
	d.Preview = err == nil
	entries, _ := os.ReadDir(folder)
	for _, entry := range entries {
		mime := imageType(entry.Name())
		if entry.IsDir() || mime == "" || len(d.Images) == maxImages {
			continue
		}
		info, err := entry.Info()
		if err != nil || info.Size() > maxImageBytes {
			continue
		}
		data, err := os.ReadFile(filepath.Join(folder, entry.Name()))
		if err == nil {
			d.Images = append(d.Images, "data:"+mime+";base64,"+base64.StdEncoding.EncodeToString(data))
		}
	}
	return d
}

func imageType(name string) string {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".webp":
		return "image/webp"
	}
	return ""
}

// Add makes a folder for a new direction, named by the person.
func (s *DirectionService) Add(name string) (DirectionsView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return DirectionsView{}, errNoProject
	}
	view, err := s.Directions()
	if err != nil {
		return view, err
	}
	if len(view.Directions) >= maxDirections {
		return view, errors.New(lang.T("كفاية تلات اتجاهات: العميل بيختار أسهل من عدد قليل", "Three directions are enough: a client picks more easily from a few"))
	}
	name = strings.TrimSpace(name)
	id := slug(name)
	if id == "" {
		id = fmt.Sprintf("direction-%d", len(view.Directions)+1)
	}
	folder := filepath.Join(dir, directionsDir, id)
	if _, err := os.Stat(folder); err == nil {
		return view, fmt.Errorf(lang.F("فيه اتجاه اسمه %s", "There is already a direction called %s"), id)
	}
	return s.Save(Direction{ID: id, Name: name})
}

// Save writes what the person changed of a direction: its name, idea, fonts and colours.
func (s *DirectionService) Save(d Direction) (DirectionsView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return DirectionsView{}, errNoProject
	}
	if !directionID.MatchString(d.ID) {
		return DirectionsView{}, errors.New(lang.T("الاتجاه ده مش موجود", "That direction does not exist"))
	}
	clean := Direction{
		Name:    trimTo(d.Name, 80),
		Idea:    trimTo(d.Idea, directionIdeas),
		Fonts:   trimTo(d.Fonts, 120),
		Colours: []string{},
	}
	if clean.Name == "" {
		return DirectionsView{}, errors.New(lang.T("سمّي الاتجاه", "Name the direction"))
	}
	for _, c := range d.Colours {
		c = strings.TrimSpace(c)
		if !hexColour.MatchString(c) {
			return DirectionsView{}, fmt.Errorf(lang.F("%s مش لون: اكتبه كده ‎#1a2b3c", "%s is not a colour: write it like #1a2b3c"), c)
		}
		clean.Colours = append(clean.Colours, strings.ToLower(c))
	}
	text, err := json.MarshalIndent(map[string]any{"name": clean.Name, "idea": clean.Idea, "fonts": clean.Fonts, "colours": clean.Colours}, "", "  ")
	if err != nil {
		return DirectionsView{}, err
	}
	if err := putFile(filepath.Join(dir, directionsDir, d.ID, directionData), append(text, '\n')); err != nil {
		return DirectionsView{}, err
	}
	return s.Directions()
}

// Choose writes the client's pick to direction.md, for the build and the gate.
// Choosing again replaces the pick.
func (s *DirectionService) Choose(id, note string) (DirectionsView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return DirectionsView{}, errNoProject
	}
	view, err := s.Directions()
	if err != nil {
		return view, err
	}
	i := slices.IndexFunc(view.Directions, func(d Direction) bool { return d.ID == id })
	if i < 0 {
		return view, errors.New(lang.T("الاتجاه ده مش موجود", "That direction does not exist"))
	}
	d := view.Directions[i]
	if len(view.Directions) < 2 {
		return view, errors.New(lang.T("اعرض على العميل اتجاهين على الأقل قبل ما يختار", "Show the client at least two directions before they choose"))
	}
	var b strings.Builder
	fmt.Fprintf(&b, "%s%s\n\n<!-- doyen-direction: %s -->\n", lang.T("# الاتجاه: ", "# Direction: "), d.Name, d.ID)
	fmt.Fprintf(&b, lang.T("العميل اختاره يوم %s. الشغل في `directions/%s/`.\n", "The client chose it on %s. The work is in `directions/%s/`.\n"), s.now().Format("2006-01-02"), d.ID)
	if d.Idea != "" {
		b.WriteString("\n" + d.Idea + "\n")
	}
	if d.Fonts != "" {
		b.WriteString("\n" + lang.T("**الخطوط:** ", "**Fonts:** ") + d.Fonts + "\n")
	}
	if len(d.Colours) > 0 {
		b.WriteString("\n" + lang.T("**الألوان:** ", "**Colours:** ") + "`" + strings.Join(d.Colours, "` `") + "`\n")
	}
	if note = trimTo(note, directionIdeas); note != "" {
		b.WriteString("\n" + lang.T("**قال العميل:** ", "**The client said:** ") + note + "\n")
	}
	var others []string
	for _, other := range view.Directions {
		if other.ID != d.ID {
			others = append(others, other.Name)
		}
	}
	b.WriteString("\n" + lang.T("**ما اختارهوش:** ", "**Not chosen:** ") + strings.Join(others, lang.T("، ", ", ")) + "\n")
	if err := putFile(filepath.Join(dir, directionFile), []byte(b.String())); err != nil {
		return view, err
	}
	return s.Directions()
}

// Prompt asks the AI in a session to make the directions from the work so far.
func (s *DirectionService) Prompt() string {
	return lang.T(
		"اعمل اتجاهين أو تلاتة للتصميم من requirements.md وreferences/cards.md. كل اتجاه في فولدر directions/<اسم-قصير-بالإنجليزي>/ وفيه: "+
			"direction.json فيه name وidea (فكرته ولمين، في جملتين) وfonts وcolours (ألوان ‎#rrggbb)، وindex.html فيه الهيرو وكارت وزرار وفورم بمكونات حقيقية من الـ site kit وصور حقيقية مش placeholders، "+
			"وصورة أو اتنين للصفحة بعرض الموبايل (png). الاتجاهات لازم تختلف عن بعض بجد. متبنيش الموقع لسه ومتكتبش direction.md: العميل هو اللي بيختار.",
		"Make two or three design directions from requirements.md and references/cards.md. Put each in directions/<short-english-name>/ with: "+
			"direction.json holding name, idea (what it is and who it is for, in two sentences), fonts and colours (#rrggbb); index.html with the hero, a card, a button and a form built from real site-kit components and real images, not placeholders; "+
			"and one or two phone-width screenshots (png). Make the directions truly different. Do not build the site yet and do not write direction.md: the client chooses.")
}

// Show opens a direction's folder, or its real components when it has them.
func (s *DirectionService) Show(id string) error {
	dir := s.projects.openDir()
	if dir == "" {
		return errNoProject
	}
	if id == "" {
		return s.reveal(filepath.Join(dir, directionsDir))
	}
	if !directionID.MatchString(id) {
		return errors.New(lang.T("الاتجاه ده مش موجود", "That direction does not exist"))
	}
	folder := filepath.Join(dir, directionsDir, id)
	if page := filepath.Join(folder, "index.html"); exists(folder, "index.html") {
		return s.reveal(page)
	}
	return s.reveal(folder)
}

func trimTo(text string, limit int) string {
	text = strings.TrimSpace(text)
	if r := []rune(text); len(r) > limit {
		return string(r[:limit])
	}
	return text
}
