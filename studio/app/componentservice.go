package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"regexp"
	"strconv"
	"strings"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// The 3D kit's pieces, written by Doyen (MIT): React Three Fiber components
// with a still frame for reduced motion and a picture for slow phones. The app
// previews these same files.
//
//go:embed frontend/src/kit3d
var kit3d embed.FS

// pieces names each piece by its id; the file name is the component's name.
var pieces = map[string]string{
	"floating-shape": "FloatingShape",
	"particle-field": "ParticleField",
	"wave-grid":      "WaveGrid",
	"moves":          "moves",   // the small moves (#128), one file of many
	"effects":        "effects", // the site effects (#131), one file of many
}

// alone names the pieces that need no other kit file beside them.
// Each names the part its import line shows first.
var alone = map[string]string{"moves": "SuccessCheck", "effects": "GrainDissolve"}

// kitShared is what every piece needs beside it.
var kitShared = []string{"motion", "stage"}

// ComponentService puts the 3D kit's pieces into the project's site.
type ComponentService struct {
	projects *ProjectService
}

// Site is the part of the project that holds its React site.
type Site struct {
	Dir        string   `json:"dir"`    // relative to the project; "" for the project folder itself
	React      int      `json:"react"`  // React's major version, 0 when the site has no React
	TypeScript bool     `json:"ts"`     // a tsconfig.json is there
	Folder     string   `json:"folder"` // where the pieces go, relative to the project
	Missing    []string `json:"missing"`
	Install    string   `json:"install"` // the command that adds what is missing; empty when nothing is
}

// Added says what adding a piece did.
type Added struct {
	Site    Site     `json:"site"`
	Written []string `json:"written"` // files written, relative to the project
	Kept    []string `json:"kept"`    // files already there with changes of the person's, left alone
	Import  string   `json:"import"`  // for a page in the site's src folder
	Module  string   `json:"module"`  // what a page in the site's src folder imports from, such as ./kit/moves
	Usage   string   `json:"usage"`
}

// Site finds the project's React site: site/ first, as Doyen builds it, then
// the project folder, then any folder one level down.
func (s *ComponentService) Site() (Site, error) {
	root, err := s.openRoot()
	if err != nil {
		return Site{}, err
	}
	defer root.Close()
	return findSite(root), nil
}

// Add writes one piece, and the two files it needs, into the site. A file the
// person has changed is never written over.
func (s *ComponentService) Add(id string) (Added, error) {
	name, ok := pieces[id]
	if !ok {
		return Added{}, fmt.Errorf(lang.F("مفيش قطعة اسمها %q", "There is no piece called %q"), id)
	}
	root, err := s.openRoot()
	if err != nil {
		return Added{}, err
	}
	defer root.Close()
	site := findSite(root)
	if site.React == 0 {
		return Added{}, errors.New(lang.T(
			"القطع دي لموقع React، والمشروع لسه مفيهوش موقع React.",
			"These pieces are for a React site, and this project has no React site yet."))
	}
	if site.React < 18 {
		return Added{}, errors.New(lang.T(
			"القطع دي محتاجة React 18 أو أحدث.", "These pieces need React 18 or newer."))
	}
	added := Added{Site: site}
	if err := root.MkdirAll(site.Folder, 0o755); err != nil {
		return Added{}, err
	}
	files := []string{name}
	if alone[id] == "" {
		files = append(files, kitShared...)
	}
	for _, file := range files {
		source, target, err := kitFile(file, site.TypeScript)
		if err != nil {
			return Added{}, err
		}
		target = path.Join(site.Folder, target)
		if old, err := root.ReadFile(target); err == nil {
			if !bytes.Equal(old, source) {
				added.Kept = append(added.Kept, target)
			}
			continue
		}
		if err := root.WriteFile(target, source, 0o644); err != nil {
			return Added{}, err
		}
		added.Written = append(added.Written, target)
	}
	from := strings.TrimPrefix(strings.TrimPrefix(site.Folder, site.Dir), "/")
	from = strings.TrimPrefix(from, "src/")
	added.Module = fmt.Sprintf("./%s/%s", from, name)
	if first := alone[id]; first != "" {
		added.Site.Install, added.Site.Missing = "", nil // these need React alone
		added.Import = fmt.Sprintf("import { %s } from '%s'", first, added.Module)
		added.Usage = fmt.Sprintf("<%s />", first)
		if id == "effects" {
			added.Usage = "<GrainDissolve>…</GrainDissolve>"
		}
		return added, nil
	}
	added.Import = fmt.Sprintf("import %s from '%s'", name, added.Module)
	added.Usage = fmt.Sprintf(`<%s color="#c8391a" style={{ height: 420 }} />`, name)
	return added, nil
}

// kitFile returns a kit file in the form the site uses, and its file name.
func kitFile(name string, typescript bool) ([]byte, string, error) {
	for _, ext := range []string{".tsx", ".ts"} {
		file := name + ext
		dir := "frontend/src/kit3d/"
		if !typescript {
			file = name + map[string]string{".tsx": ".jsx", ".ts": ".js"}[ext]
			dir += "js/"
		}
		if data, err := kit3d.ReadFile(dir + file); err == nil {
			return data, file, nil
		}
	}
	return nil, "", fmt.Errorf("kit file %s is missing", name)
}

func (s *ComponentService) openRoot() (*os.Root, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return nil, errNoProject
	}
	return os.OpenRoot(dir)
}

type manifest struct {
	Dependencies    map[string]string `json:"dependencies"`
	DevDependencies map[string]string `json:"devDependencies"`
}

func findSite(root *os.Root) Site {
	candidates := []string{"site", ""}
	if entries, err := fs.ReadDir(root.FS(), "."); err == nil {
		for _, entry := range entries {
			name := entry.Name()
			if entry.IsDir() && name != "site" && name != "node_modules" && !strings.HasPrefix(name, ".") {
				candidates = append(candidates, name)
			}
		}
	}
	first := Site{}
	for _, dir := range candidates {
		site, ok := readSite(root, dir)
		if !ok {
			continue
		}
		if site.React > 0 {
			return site
		}
		if first.Folder == "" {
			first = site
		}
	}
	return first
}

func readSite(root *os.Root, dir string) (Site, bool) {
	at := func(name string) string { return path.Join(dir, name) }
	data, err := root.ReadFile(at("package.json"))
	if err != nil {
		return Site{}, false
	}
	var m manifest
	if json.Unmarshal(data, &m) != nil {
		return Site{}, false
	}
	has := func(name string) (string, bool) {
		if v, ok := m.Dependencies[name]; ok {
			return v, true
		}
		v, ok := m.DevDependencies[name]
		return v, ok
	}
	site := Site{Dir: dir, Folder: at("components/doyen-3d")}
	if info, err := root.Stat(at("src")); err == nil && info.IsDir() {
		site.Folder = at("src/components/doyen-3d")
	}
	if _, err := root.Stat(at("tsconfig.json")); err == nil {
		site.TypeScript = true
	}
	if version, ok := has("react"); ok {
		site.React = majorOf(version)
	}
	if site.React == 0 {
		return site, true
	}
	if _, ok := has("three"); !ok {
		site.Missing = append(site.Missing, "three")
	}
	if _, ok := has("@react-three/fiber"); !ok {
		// Fiber 9 is for React 19; React 18 sites keep Fiber 8.
		fiber := "@react-three/fiber"
		if site.React == 18 {
			fiber += "@8"
		}
		site.Missing = append(site.Missing, fiber)
	}
	var dev []string
	if _, ok := has("@types/three"); !ok && site.TypeScript {
		dev = append(dev, "@types/three")
	}
	site.Install = installCommand(root, dir, site.Missing, dev)
	return site, true
}

var firstNumber = regexp.MustCompile(`\d+`)

// majorOf reads "^18.2.0", "~19.0.1" or "19" as its major version; "latest"
// and the like count as a new React.
func majorOf(version string) int {
	if n, err := strconv.Atoi(firstNumber.FindString(version)); err == nil {
		return n
	}
	return 19
}

// installCommand uses the package manager the site already uses, going by its
// lock file.
func installCommand(root *os.Root, dir string, packages, dev []string) string {
	if len(packages) == 0 && len(dev) == 0 {
		return ""
	}
	add, addDev := "npm install", "npm install -D"
	for lock, tool := range map[string][2]string{
		"pnpm-lock.yaml": {"pnpm add", "pnpm add -D"},
		"yarn.lock":      {"yarn add", "yarn add -D"},
		"bun.lock":       {"bun add", "bun add -d"},
		"bun.lockb":      {"bun add", "bun add -d"},
	} {
		if _, err := root.Stat(path.Join(dir, lock)); err == nil {
			add, addDev = tool[0], tool[1]
		}
	}
	var parts []string
	if dir != "" {
		parts = append(parts, "cd "+dir)
	}
	if len(packages) > 0 {
		parts = append(parts, add+" "+strings.Join(packages, " "))
	}
	if len(dev) > 0 {
		parts = append(parts, addDev+" "+strings.Join(dev, " "))
	}
	return strings.Join(parts, " && ")
}
