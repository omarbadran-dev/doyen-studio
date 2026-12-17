package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
)

// addSkills gives Claude's chat the skill packs the person has: Doyen if it is
// installed, and Ponytail if they turned it on. A plan's own sessions in the
// terminal load plugins themselves; the chat has to be told (see agent.Claude).
func (s *AIService) addSkills(ctx context.Context, o *agent.ClaudeOptions) error {
	var parts []string
	o.Plugins = doyenPlugin(s.lookPath)
	for _, plugin := range o.Plugins {
		if card := s.doyenCard(ctx, plugin, o.Dir); card != "" {
			parts = append(parts, card)
		}
		skills := filepath.Join(plugin, "skills")
		if list := skillList("doyen", skills); list != "" {
			parts = append(parts, "Doyen's skills are files. Before work that one of them covers, read it:\n"+list)
			o.ReadDirs = append(o.ReadDirs, skills)
		}
	}
	if s.ponytail != nil && s.ponytail() {
		if folder := ponytailFolder(); folder != "" {
			if _, rules, err := readSkill(ponytailFile(folder)); err == nil {
				parts = append(parts, "Ponytail is turned on in Doyen Studio. Follow it at its full level.\n\n"+rules)
			}
		}
	}
	if len(parts) == 0 {
		return nil
	}
	file, err := s.instructionsFile(strings.Join(parts, "\n\n"))
	o.Instructions = file
	return err
}

// instructionsFile keeps text in Studio's folder and returns where. The name
// comes from the text, so two chats never write over each other's.
func (s *AIService) instructionsFile(text string) (string, error) {
	sum := sha256.Sum256([]byte(text))
	path := filepath.Join(s.home, "claude", hex.EncodeToString(sum[:8])+".md")
	if kept, err := os.ReadFile(path); err == nil && string(kept) == text {
		return path, nil
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return "", err
	}
	return path, os.WriteFile(path, []byte(text), 0o600)
}

// doyenCard runs Doyen's own session-start hook, as Claude Code would, and
// returns what it says. Without Node, or if it fails, the chat goes on without.
func (s *AIService) doyenCard(ctx context.Context, plugin, project string) string {
	node, err := s.lookPath("node")
	if err != nil {
		return ""
	}
	input, err := json.Marshal(map[string]string{"cwd": project, "hook_event_name": "SessionStart"})
	if err != nil {
		return ""
	}
	// The npm package ships JavaScript; a linked copy of the source has TypeScript.
	hook := filepath.Join(plugin, "hooks", "session-start.js")
	if _, err := os.Stat(hook); err != nil {
		hook = filepath.Join(plugin, "hooks", "session-start.ts")
	}
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	cmd := execx.Command(ctx, node, hook)
	cmd.Dir = project
	cmd.Env = append(sessionEnv(os.Environ()), "CLAUDE_PROJECT_DIR="+project)
	cmd.Stdin = bytes.NewReader(input)
	output, err := cmd.Output()
	if err != nil {
		return ""
	}
	var answer struct {
		HookSpecificOutput struct {
			AdditionalContext string `json:"additionalContext"`
		} `json:"hookSpecificOutput"`
	}
	if json.Unmarshal(output, &answer) != nil {
		return ""
	}
	return answer.HookSpecificOutput.AdditionalContext
}

// skillList names each skill in folder, where it is and what it is for.
func skillList(pack, folder string) string {
	entries, err := os.ReadDir(folder)
	if err != nil {
		return ""
	}
	var list []string
	for _, entry := range entries {
		file := filepath.Join(folder, entry.Name(), "SKILL.md")
		if header, _, err := readSkill(file); err == nil {
			list = append(list, fmt.Sprintf("- %s:%s (%s): %s", pack, entry.Name(), file, header["description"]))
		}
	}
	return strings.Join(list, "\n")
}

// readSkill splits a SKILL.md into the one-line values at its top and its text.
func readSkill(file string) (header map[string]string, text string, err error) {
	data, err := os.ReadFile(file)
	if err != nil {
		return nil, "", err
	}
	header = map[string]string{}
	text = strings.ReplaceAll(string(data), "\r\n", "\n")
	if rest, ok := strings.CutPrefix(text, "---\n"); ok {
		if top, body, ok := strings.Cut(rest, "\n---\n"); ok {
			for _, line := range strings.Split(top, "\n") {
				if name, value, ok := strings.Cut(line, ": "); ok {
					header[name] = value
				}
			}
			text = body
		}
	}
	return header, strings.TrimSpace(text), nil
}

// ponytailFolder is where Claude Code installed the Ponytail plugin
// (github.com/DietrichGebert/ponytail, MIT), or "" if it has not.
func ponytailFolder() string {
	return claudePlugin("ponytail@ponytail", func(folder string) string { return ponytailFile(folder) })
}

// claudePlugin is where Claude Code installed the plugin named key (as in
// installed_plugins.json), when the file that mark names is there; or "".
func claudePlugin(key string, mark func(folder string) string) string {
	config := os.Getenv("CLAUDE_CONFIG_DIR")
	if config == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			return ""
		}
		config = filepath.Join(home, ".claude")
	}
	var installed struct {
		Plugins map[string][]struct {
			InstallPath string `json:"installPath"`
		} `json:"plugins"`
	}
	if jsonfile.Read(filepath.Join(config, "plugins", "installed_plugins.json"), &installed) != nil {
		return ""
	}
	for _, install := range installed.Plugins[key] {
		if install.InstallPath == "" {
			continue
		}
		if _, err := os.Stat(mark(install.InstallPath)); err == nil {
			return install.InstallPath
		}
	}
	return ""
}

func ponytailFile(folder string) string {
	return filepath.Join(folder, "skills", "ponytail", "SKILL.md")
}
