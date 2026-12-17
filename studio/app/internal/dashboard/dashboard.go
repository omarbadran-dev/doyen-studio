// Package dashboard keeps how the person arranged a project's dashboard: the
// order of its parts and which are hidden. It lives in the project's
// .doyen/studio folder, which git ignores, because it is this computer's
// business.
package dashboard

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
)

// Layout is the order of the parts and the ones hidden. Parts it does not
// name keep their usual place, so new parts show up by themselves.
type Layout struct {
	Order  []string `json:"order"`
	Hidden []string `json:"hidden"`
}

func file(dir string) string { return filepath.Join(dir, ".doyen", "studio", "dashboard.json") }

// Load reads the layout of the project in dir. A project with none has an
// empty one.
func Load(dir string) (Layout, error) {
	l := Layout{}
	if err := jsonfile.Read(file(dir), &l); err != nil {
		return Layout{Order: []string{}, Hidden: []string{}}, err
	}
	return Clean(l), nil
}

// Save writes the layout.
func Save(dir string, l Layout) error {
	folder := filepath.Dir(file(dir))
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return err
	}
	ignore := filepath.Join(folder, ".gitignore")
	if _, err := os.Stat(ignore); errors.Is(err, fs.ErrNotExist) {
		if err := os.WriteFile(ignore, []byte("*\n"), 0o644); err != nil {
			return err
		}
	}
	return jsonfile.Write(file(dir), Clean(l))
}

var partName = regexp.MustCompile(`^[a-z][a-z-]{0,31}$`)

// Clean keeps names that look like parts, each once, at most 40 of each list.
func Clean(l Layout) Layout {
	keep := func(names []string) []string {
		seen := map[string]bool{}
		out := []string{}
		for _, name := range names {
			if partName.MatchString(name) && !seen[name] && len(out) < 40 {
				seen[name] = true
				out = append(out, name)
			}
		}
		return out
	}
	return Layout{Order: keep(l.Order), Hidden: keep(l.Hidden)}
}
