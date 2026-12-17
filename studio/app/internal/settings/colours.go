package settings

import (
	"regexp"
	"slices"
	"strings"
)

// Colours is the person's palette: a ready-made one, or their own accent.
// Only the keys and a plain #rrggbb colour are kept, so a settings file can
// never put anything else into the page's styles. The Doyen logo is an image
// and no palette touches it.
type Colours struct {
	Palette string `json:"palette"` // a key from Palettes
	Accent  string `json:"accent"`  // #rrggbb, used when Palette is "custom"
}

// Palettes are the keys the Settings screen offers; "cairo" is Studio's own.
var Palettes = []string{"cairo", "nile", "olive", "indigo", "rose", "custom"}

var hexColour = regexp.MustCompile(`^#[0-9a-f]{6}$`)

// DefaultColours is how Studio starts.
func DefaultColours() Colours { return Colours{Palette: "cairo"} }

// FixColours puts anything unknown back to the default.
func FixColours(c Colours) Colours {
	if !slices.Contains(Palettes, c.Palette) {
		c.Palette = "cairo"
	}
	c.Accent = strings.ToLower(c.Accent)
	if !hexColour.MatchString(c.Accent) {
		c.Accent = ""
	}
	if c.Palette == "custom" && c.Accent == "" {
		c.Palette = "cairo"
	}
	return c
}
