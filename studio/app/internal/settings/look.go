package settings

import (
	"encoding/json"
	"errors"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"
)

// Look is how the assistant looks: its name, four colours, one accessory, and
// its pixels, 12 rows of 12 letters. With no pixels it is the falcon.
//
// The letters: "." empty, "b" body, "l" belly, "s" scarf, "a" accent (beak
// and feet), "w" white, "d" dark.
type Look struct {
	Name      string   `json:"name"`
	Body      string   `json:"body"`
	Belly     string   `json:"belly"`
	Scarf     string   `json:"scarf"`
	Accent    string   `json:"accent"`
	Accessory string   `json:"accessory"` // none, glasses, cap or flower
	Pixels    []string `json:"pixels"`    // empty for the falcon
}

// Falcon is the assistant Studio starts with.
var Falcon = Look{Body: "#8a5a2b", Belly: "#ecd9b0", Scarf: "#2e7a4f", Accent: "#f2b134", Accessory: "none"}

// FalconPixels are the falcon's own pixels, in the letters above.
var FalconPixels = []string{
	"....bbbb....",
	"...bbbbbb...",
	"..bwdbbdwb..",
	"..bdbaabdb..",
	"...ssssss...",
	"..bssssssb..",
	".bblllllssb.",
	".bbllllllsb.",
	".bbllllllbb.",
	"..bbllllbb..",
	"...b.bb.b...",
	"...aa..aa...",
}

var (
	lookColour = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
	lookRow    = regexp.MustCompile(`^[.blsawd]{12}$`)
	jsonBlock  = regexp.MustCompile("(?s)```(?:json)?\\s*(\\{.*?\\})\\s*```")
	accessory  = []string{"none", "glasses", "cap", "flower"}
)

// FixLook replaces what is not allowed with the falcon's own.
func FixLook(l Look) Look {
	l.Name = strings.TrimSpace(l.Name)
	if utf8.RuneCountInString(l.Name) > 24 || strings.ContainsAny(l.Name, "<>") {
		l.Name = ""
	}
	colour := func(value, fallback string) string {
		if lookColour.MatchString(value) {
			return strings.ToLower(value)
		}
		return fallback
	}
	l.Body = colour(l.Body, Falcon.Body)
	l.Belly = colour(l.Belly, Falcon.Belly)
	l.Scarf = colour(l.Scarf, Falcon.Scarf)
	l.Accent = colour(l.Accent, Falcon.Accent)
	if !slices.Contains(accessory, l.Accessory) {
		l.Accessory = "none"
	}
	if !goodPixels(l.Pixels) {
		l.Pixels = []string{}
	}
	return l
}

func goodPixels(rows []string) bool {
	if len(rows) != 12 {
		return false
	}
	filled := 0
	for _, row := range rows {
		if !lookRow.MatchString(row) {
			return false
		}
		filled += 12 - strings.Count(row, ".")
	}
	return filled >= 12 // at least a little drawing
}

// LookPrompt asks an AI to draw the assistant the person described, in the
// letters above, so Studio can show it before it is kept.
func LookPrompt(description string, arabic bool) string {
	ask := "Draw a small pixel character for a desktop app's assistant from this description: " + strings.TrimSpace(description) + "\n\n" +
		"Answer with one ```json block and nothing that changes files. The block has name (up to 24 characters" +
		map[bool]string{true: ", in Arabic", false: ""}[arabic] + "), body, belly, scarf and accent (colours as #rrggbb), " +
		"and pixels: exactly 12 strings of exactly 12 letters, using only . (empty) b (body) l (belly) s (scarf) a (accent) w (white) d (dark). " +
		"Keep it friendly and readable at 40 pixels, facing the viewer, with two eyes. No words, logos or other companies' characters.\n\nThis is the falcon it replaces:\n" +
		strings.Join(FalconPixels, "\n")
	return ask
}

// ReadLook takes the drawing out of an AI's reply.
func ReadLook(reply string) (Look, error) {
	m := jsonBlock.FindStringSubmatch(reply)
	if m == nil {
		return Look{}, errors.New("no drawing in the reply")
	}
	var l Look
	if err := json.Unmarshal([]byte(m[1]), &l); err != nil {
		return Look{}, errors.New("the drawing in the reply could not be read")
	}
	if !goodPixels(l.Pixels) {
		return Look{}, errors.New("the drawing is not 12 rows of 12 allowed letters")
	}
	l.Accessory = "none"
	return FixLook(l), nil
}
