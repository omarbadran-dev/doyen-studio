package main

import (
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
)

func writeFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
}

// installPonytail makes a Claude Code config folder that has the plugin.
func installPonytail(t *testing.T) {
	t.Helper()
	config := t.TempDir()
	plugin := filepath.Join(config, "plugins", "cache", "ponytail", "ponytail", "1.0.0")
	writeFile(t, ponytailFile(plugin), "---\r\nname: ponytail\r\ndescription: lazy\r\n---\r\n\r\n# Ponytail\r\nWrite less.\r\n")
	list, err := json.Marshal(map[string]any{"version": 2, "plugins": map[string]any{
		"ponytail@ponytail": []any{map[string]any{"installPath": plugin}},
	}})
	if err != nil {
		t.Fatal(err)
	}
	writeFile(t, filepath.Join(config, "plugins", "installed_plugins.json"), string(list))
	t.Setenv("CLAUDE_CONFIG_DIR", config)
}

func setUp(t *testing.T, s *AIService) (agent.ClaudeOptions, string) {
	t.Helper()
	options := agent.ClaudeOptions{Dir: t.TempDir()}
	if err := s.addSkills(context.Background(), &options); err != nil {
		t.Fatal(err)
	}
	if options.Instructions == "" {
		return options, ""
	}
	text, err := os.ReadFile(options.Instructions)
	if err != nil {
		t.Fatal(err)
	}
	return options, string(text)
}

func TestPonytailReachesClaudeOnlyWhenTurnedOn(t *testing.T) {
	installPonytail(t)
	on := false
	s := &AIService{
		home:     t.TempDir(),
		lookPath: func(string) (string, error) { return "", exec.ErrNotFound },
		ponytail: func() bool { return on },
	}
	if !(&SkillsService{}).PonytailInstalled() {
		t.Fatal("the installed plugin was not found")
	}
	if options, text := setUp(t, s); text != "" || len(options.Plugins) > 0 {
		t.Fatalf("nothing is turned on, got %q and %v", text, options.Plugins)
	}
	on = true
	_, text := setUp(t, s)
	if !strings.Contains(text, "# Ponytail\nWrite less.") || strings.Contains(text, "description: lazy") {
		t.Errorf("want Ponytail's rules without its header, got %q", text)
	}
}

func TestPonytailNotInstalled(t *testing.T) {
	t.Setenv("CLAUDE_CONFIG_DIR", t.TempDir())
	if (&SkillsService{}).PonytailInstalled() {
		t.Error("found a plugin in an empty folder")
	}
}

func TestDoyenSkillsReachClaude(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("needs Node")
	}
	npm := t.TempDir()
	plugin := filepath.Join(npm, "node_modules", "doyen-studio")
	writeFile(t, filepath.Join(plugin, ".claude-plugin", "plugin.json"), `{"name":"doyen"}`)
	writeFile(t, filepath.Join(plugin, "skills", "design", "SKILL.md"), "---\nname: design\ndescription: How to design a page.\n---\nBody.\n")
	// A stand-in for the real hook: it says which project it was given.
	writeFile(t, filepath.Join(plugin, "hooks", "session-start.js"),
		`console.log(JSON.stringify({hookSpecificOutput: {additionalContext: 'CARD for ' + process.env.CLAUDE_PROJECT_DIR}}))`)
	writeFile(t, filepath.Join(npm, "doyen-check"), "")

	s := &AIService{home: t.TempDir(), lookPath: func(name string) (string, error) {
		switch name {
		case "node":
			return node, nil
		case "doyen-check":
			return filepath.Join(npm, "doyen-check"), nil
		}
		return "", exec.ErrNotFound
	}}
	options, text := setUp(t, s)
	skill := filepath.Join(plugin, "skills", "design", "SKILL.md")
	for _, want := range []string{"CARD for " + options.Dir, "doyen:design (" + skill + "): How to design a page."} {
		if !strings.Contains(text, want) {
			t.Errorf("want %q in %q", want, text)
		}
	}
	if len(options.Plugins) != 1 || len(options.ReadDirs) != 1 {
		t.Errorf("got plugins %v and folders %v", options.Plugins, options.ReadDirs)
	}
}
