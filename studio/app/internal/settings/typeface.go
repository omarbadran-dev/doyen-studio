package settings

import "slices"

// Type is the type the person reads in: the interface's font and size, and
// the terminal's. Fonts are named by key, so a settings file can only pick
// one of the stacks Studio knows (fonts.ts lists the same keys).
type Type struct {
	Font     string `json:"font"`     // a key from Fonts
	Size     string `json:"size"`     // "small", "normal", "large" or "larger"
	Mono     string `json:"mono"`     // a key from MonoFonts
	MonoSize int    `json:"monoSize"` // the terminal's size in pixels, 10 to 24
}

// Fonts and MonoFonts are the keys the Settings screen offers.
var (
	Fonts     = []string{"plex", "noto", "segoe", "tahoma", "system", "georgia"}
	MonoFonts = []string{"cascadia", "consolas", "jetbrains", "fira", "dejavu", "courier"}
	sizes     = []string{"small", "normal", "large", "larger"}
)

// DefaultType is how Studio starts.
func DefaultType() Type {
	return Type{Font: "plex", Size: "normal", Mono: "cascadia", MonoSize: 14}
}

// FixType puts anything unknown back to its default.
func FixType(t Type) Type {
	d := DefaultType()
	if !slices.Contains(Fonts, t.Font) {
		t.Font = d.Font
	}
	if !slices.Contains(sizes, t.Size) {
		t.Size = d.Size
	}
	if !slices.Contains(MonoFonts, t.Mono) {
		t.Mono = d.Mono
	}
	if t.MonoSize < 10 || t.MonoSize > 24 {
		t.MonoSize = d.MonoSize
	}
	return t
}
