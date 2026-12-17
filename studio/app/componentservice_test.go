package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func siteProject(t *testing.T, files map[string]string) (*ComponentService, string) {
	t.Helper()
	dir := t.TempDir()
	for name, text := range files {
		full := filepath.Join(dir, filepath.FromSlash(name))
		must(t, os.MkdirAll(filepath.Dir(full), 0o755))
		must(t, os.WriteFile(full, []byte(text), 0o644))
	}
	return &ComponentService{projects: &ProjectService{dir: dir}}, dir
}

func TestAPieceGoesIntoTheReactSite(t *testing.T) {
	components, dir := siteProject(t, map[string]string{
		"package.json":        `{"name":"notes"}`,
		"site/package.json":   `{"dependencies":{"react":"^19.1.0","three":"^0.180.0"}}`,
		"site/tsconfig.json":  `{}`,
		"site/src/App.tsx":    "export default function App() {}",
		"site/pnpm-lock.yaml": "",
	})
	added, err := components.Add("floating-shape")
	must(t, err)
	if added.Site.Dir != "site" || added.Site.React != 19 || !added.Site.TypeScript {
		t.Errorf("site = %+v", added.Site)
	}
	want := []string{"site/src/components/doyen-3d/FloatingShape.tsx", "site/src/components/doyen-3d/motion.ts", "site/src/components/doyen-3d/stage.tsx"}
	if strings.Join(added.Written, " ") != strings.Join(want, " ") {
		t.Errorf("written %v, want %v", added.Written, want)
	}
	if added.Site.Install != "cd site && pnpm add @react-three/fiber && pnpm add -D @types/three" {
		t.Errorf("install = %q", added.Site.Install)
	}
	if added.Import != "import FloatingShape from './components/doyen-3d/FloatingShape'" {
		t.Errorf("import = %q", added.Import)
	}
	written, err := os.ReadFile(filepath.Join(dir, "site/src/components/doyen-3d/FloatingShape.tsx"))
	must(t, err)
	if !strings.Contains(string(written), "export default function FloatingShape") {
		t.Errorf("the piece was not written: %.80s", written)
	}

	// A second piece shares the two files, and a file the person changed stays theirs.
	must(t, os.WriteFile(filepath.Join(dir, "site/src/components/doyen-3d/stage.tsx"), []byte("// mine"), 0o644))
	added, err = components.Add("wave-grid")
	must(t, err)
	if len(added.Written) != 1 || len(added.Kept) != 1 || added.Kept[0] != "site/src/components/doyen-3d/stage.tsx" {
		t.Errorf("written %v, kept %v", added.Written, added.Kept)
	}
	if mine, _ := os.ReadFile(filepath.Join(dir, "site/src/components/doyen-3d/stage.tsx")); string(mine) != "// mine" {
		t.Errorf("the person's file was written over: %q", mine)
	}
}

func TestTheSmallMovesComeAlone(t *testing.T) {
	components, _ := siteProject(t, map[string]string{
		"package.json":  `{"dependencies":{"react":"^19.1.0"}}`,
		"tsconfig.json": `{}`,
	})
	added, err := components.Add("moves")
	must(t, err)
	if strings.Join(added.Written, " ") != "components/doyen-3d/moves.tsx" {
		t.Errorf("written %v, want only the moves", added.Written)
	}
	if added.Module != "./components/doyen-3d/moves" || added.Site.Install != "" {
		t.Errorf("module %q, install %q", added.Module, added.Site.Install)
	}
	if added.Import != "import { SuccessCheck } from './components/doyen-3d/moves'" {
		t.Errorf("import = %q", added.Import)
	}
}

func TestTheSiteEffectsComeAlone(t *testing.T) {
	components, _ := siteProject(t, map[string]string{
		"package.json": `{"dependencies":{"react":"18.3.1","react-dom":"18.3.1"}}`,
	})
	added, err := components.Add("effects")
	must(t, err)
	if strings.Join(added.Written, " ") != "components/doyen-3d/effects.jsx" {
		t.Errorf("written %v, want only the effects", added.Written)
	}
	if added.Site.Install != "" || added.Import != "import { GrainDissolve } from './components/doyen-3d/effects'" {
		t.Errorf("install %q, import %q", added.Site.Install, added.Import)
	}
}

func TestAJavaScriptSiteGetsJavaScript(t *testing.T) {
	components, _ := siteProject(t, map[string]string{
		"package.json": `{"dependencies":{"react":"18.3.1","react-dom":"18.3.1"}}`,
	})
	added, err := components.Add("particle-field")
	must(t, err)
	want := []string{"components/doyen-3d/ParticleField.jsx", "components/doyen-3d/motion.js", "components/doyen-3d/stage.jsx"}
	if strings.Join(added.Written, " ") != strings.Join(want, " ") {
		t.Errorf("written %v, want %v", added.Written, want)
	}
	if added.Site.Install != "npm install three @react-three/fiber@8" {
		t.Errorf("install = %q", added.Site.Install)
	}
}

func TestNoPieceWithoutAReactSite(t *testing.T) {
	components, dir := siteProject(t, map[string]string{"package.json": `{"dependencies":{"vue":"^3"}}`})
	if _, err := components.Add("wave-grid"); err == nil {
		t.Error("Add worked in a project with no React")
	}
	if _, err := components.Add("../../evil"); err == nil {
		t.Error("Add took a piece that does not exist")
	}
	if entries, _ := os.ReadDir(dir); len(entries) != 1 {
		t.Errorf("files were written: %v", entries)
	}
	old, _ := siteProject(t, map[string]string{"package.json": `{"dependencies":{"react":"^17.0.2"}}`})
	if _, err := old.Add("wave-grid"); err == nil {
		t.Error("Add worked with React 17")
	}
}

func TestEveryPieceShipsInBothForms(t *testing.T) {
	for _, name := range pieces {
		for _, ts := range []bool{true, false} {
			if _, _, err := kitFile(name, ts); err != nil {
				t.Error(err)
			}
		}
	}
	for _, name := range kitShared {
		for _, ts := range []bool{true, false} {
			if _, _, err := kitFile(name, ts); err != nil {
				t.Error(err)
			}
		}
	}
}
