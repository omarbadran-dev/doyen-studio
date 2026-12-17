// Package settings keeps what the user chose, in the user's own config folder.
package settings

import (
	"os"
	"path/filepath"
	"slices"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
)

// Settings is everything the Settings screen can change.
type Settings struct {
	Language      string            `json:"language"`       // "ar" or "en"
	Theme         string            `json:"theme"`          // "light", "dark" or "system"
	Motion        string            `json:"motion"`         // "full" or "calm"
	Palestine     bool              `json:"palestine"`      // the ribbon, the dua notes and the dua on loading
	Encouragement string            `json:"encouragement"`  // "often", "sometimes" or "off"
	Ponytail      bool              `json:"ponytail"`       // Claude's chat follows Ponytail, for smaller changes
	Assistant     bool              `json:"assistant"`      // the pixel falcon shows what the chat is doing
	Look          Look              `json:"look"`           // how the assistant looks
	Colours       Colours           `json:"colours"`        // the palette
	Type          Type              `json:"type"`           // fonts and sizes
	Keys          map[string]string `json:"keys,omitempty"` // shortcuts the person changed, by action
	Columns       Columns           `json:"columns"`        // how the side columns are arranged
}

// Default is how Studio starts: Arabic first, light, with everything on.
func Default() Settings {
	return Settings{Language: "ar", Theme: "light", Motion: "full", Palestine: true, Encouragement: "sometimes", Assistant: true, Look: FixLook(Falcon), Colours: DefaultColours(), Type: DefaultType()}
}

// Fix replaces anything that is not one of the choices with the default.
func Fix(s Settings) Settings {
	d := Default()
	pick := func(value, fallback string, allowed ...string) string {
		if slices.Contains(allowed, value) {
			return value
		}
		return fallback
	}
	s.Language = pick(s.Language, d.Language, "ar", "en")
	s.Theme = pick(s.Theme, d.Theme, "light", "dark", "system")
	s.Motion = pick(s.Motion, d.Motion, "full", "calm")
	s.Encouragement = pick(s.Encouragement, d.Encouragement, "often", "sometimes", "off")
	s.Look = FixLook(s.Look)
	s.Columns = FixColumns(s.Columns)
	s.Keys = FixKeys(s.Keys)
	s.Colours = FixColours(s.Colours)
	s.Type = FixType(s.Type)
	return s
}

// Home is the folder Studio keeps its own files in. DOYEN_STUDIO_HOME
// overrides it, which tests and portable installs use.
func Home() (string, error) {
	if dir := os.Getenv("DOYEN_STUDIO_HOME"); dir != "" {
		return filepath.Abs(dir)
	}
	base, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(base, "DoyenStudio"), nil
}

func file(home string) string { return filepath.Join(home, "settings.json") }

// Load reads the settings. Anything the file does not say stays at its default.
func Load(home string) (Settings, error) {
	s := Default()
	if err := jsonfile.Read(file(home), &s); err != nil {
		return Default(), err
	}
	return Fix(s), nil
}

// Save writes the settings.
func Save(home string, s Settings) error {
	return jsonfile.Write(file(home), Fix(s))
}
