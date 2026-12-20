// Package plan keeps how much of each AI plan's usage windows the person has
// used, so Studio can tell them before a limit is reached.
//
// Studio has no account of its own and never reads a tool's login. The numbers
// come from what each provider's own program says to apps: Claude Code's status
// line (https://code.claude.com/docs/en/statusline) and Codex's app server
// (account/rateLimits). See docs/design/studio-system-design.md.
package plan

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
)

// NearAt is the share of a window, in percent, from which the person is told.
const NearAt = 80

// The names of the windows Studio knows. Others keep the provider's own name.
const (
	FiveHour = "five_hour"
	SevenDay = "seven_day"
)

// Window is how much of one usage window is used.
type Window struct {
	Name    string  `json:"name"`              // five_hour, seven_day or the provider's own name
	Minutes int     `json:"minutes,omitempty"` // how long the window is, when known
	Used    float64 `json:"used"`              // percent, 0 to 100
	Resets  int64   `json:"resets,omitempty"`  // Unix seconds
}

// Near says whether the person should be told about the window.
func (w Window) Near() bool { return w.Used >= NearAt }

// Use is one AI's windows, as last heard.
type Use struct {
	AI      string   `json:"ai"`   // the connection's id
	Name    string   `json:"name"` // as the interface shows it
	At      int64    `json:"at"`   // when they were heard, Unix seconds
	Windows []Window `json:"windows"`
}

// current drops the windows that have reset since they were heard: their
// numbers no longer say anything.
func current(windows []Window, now time.Time) []Window {
	return slices.DeleteFunc(slices.Clone(windows), func(w Window) bool {
		return w.Resets != 0 && w.Resets <= now.Unix()
	})
}

// FromCodex turns what Codex's app server says into windows.
func FromCodex(l agent.Limits) []Window {
	var windows []Window
	for i, limit := range []*agent.Limit{l.Primary, l.Secondary} {
		if limit == nil {
			continue
		}
		name := []string{"primary", "secondary"}[i]
		switch limit.Minutes {
		case 300:
			name = FiveHour
		case 7 * 24 * 60:
			name = SevenDay
		}
		windows = append(windows, Window{Name: name, Minutes: limit.Minutes, Used: percent(limit.Used), Resets: limit.Resets})
	}
	return windows
}

// statusInput is the part of what Claude Code gives a status line that Studio
// reads. rate_limits is only there for Pro, Max and Ultra plans, after the
// first reply.
type statusInput struct {
	RateLimits map[string]*struct {
		Used   *float64 `json:"used_percentage"`
		Resets int64    `json:"resets_at"`
	} `json:"rate_limits"`
}

// FromStatusLine reads the windows out of what Claude Code gives a status
// line. It finds none when Claude Code gave none.
func FromStatusLine(input []byte) []Window {
	var in statusInput
	if json.Unmarshal(input, &in) != nil {
		return nil
	}
	minutes := map[string]int{FiveHour: 300, SevenDay: 7 * 24 * 60}
	var windows []Window
	for name, w := range in.RateLimits {
		// spend_limit is a gateway's dollars, not a plan's window.
		if w == nil || w.Used == nil || name == "spend_limit" {
			continue
		}
		windows = append(windows, Window{Name: name, Minutes: minutes[name], Used: percent(*w.Used), Resets: w.Resets})
	}
	slices.SortFunc(windows, func(a, b Window) int {
		return cmp.Or(cmp.Compare(a.Minutes, b.Minutes), strings.Compare(a.Name, b.Name))
	})
	return windows
}

func percent(n float64) float64 {
	if math.IsNaN(n) {
		return 0
	}
	return math.Round(min(max(n, 0), 100)*10) / 10
}

func file(home, ai string) string { return filepath.Join(home, "plan", ai+".json") }

// Save keeps an AI's windows.
func Save(home string, use Use) error {
	return jsonfile.Write(file(home, use.AI), use)
}

// Load reads an AI's windows as last heard, without those that have reset. It
// is empty when none were heard.
func Load(home, ai string, now time.Time) (Use, error) {
	var use Use
	if err := jsonfile.Read(file(home, ai), &use); err != nil {
		return Use{}, err
	}
	use.Windows = current(use.Windows, now)
	return use, nil
}

// Fresh drops the windows that have reset.
func Fresh(use Use, now time.Time) Use {
	use.Windows = current(use.Windows, now)
	return use
}

// StatusLineFlag is how Claude Code runs Studio as its status line.
const StatusLineFlag = "--claude-status-line"

// ClaudeSettings writes the settings Studio gives the Claude Code it opens in a
// terminal, and returns the arguments that load them. They set Studio as the
// status line, which notes the plan's windows and then shows the person's own
// status line, if they have one, or a short line of its own.
//
// On Windows the arguments go on one command line unquoted, so it returns
// nothing when the paths have spaces or quotes.
func ClaudeSettings(home, program string) ([]string, error) {
	path := filepath.Join(home, "plan", "claude-settings.json")
	command := shellQuote(program) + " " + StatusLineFlag + " " + shellQuote(home)
	if runtime.GOOS == "windows" {
		if strings.ContainsAny(path+program, " \"'%^&|<>") {
			return nil, nil
		}
		command = `"` + program + `" ` + StatusLineFlag + ` "` + home + `"`
	}
	settings := map[string]any{"statusLine": map[string]any{"type": "command", "command": command}}
	if err := jsonfile.Write(path, settings); err != nil {
		return nil, err
	}
	return []string{"--settings", path}, nil
}

// shellQuote quotes s for a POSIX shell.
func shellQuote(s string) string {
	return "'" + strings.ReplaceAll(s, "'", `'\''`) + "'"
}

// StatusLine is what Studio does when Claude Code runs it as its status line:
// it keeps the windows from input, then prints the person's own status line or
// a short one. claudeHome is Claude Code's settings folder.
func StatusLine(home, claudeHome string, input []byte, out io.Writer, now time.Time) error {
	if windows := FromStatusLine(input); len(windows) > 0 {
		if err := Save(home, Use{AI: "claude", Name: "Claude", At: now.Unix(), Windows: windows}); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
	}
	if command := ownStatusLine(claudeHome); command != "" {
		return runOwn(command, input, out)
	}
	fmt.Fprintln(out, Short(FromStatusLine(input)))
	return nil
}

// Short is the line Studio shows when the person has no status line of their
// own, in full words so it reads without a key (#260): Session 42% used · Week 12% used.
func Short(windows []Window) string {
	var parts []string
	for _, w := range windows {
		label := w.Name
		switch w.Name {
		case FiveHour:
			label = "Session"
		case SevenDay:
			label = "Week"
		}
		parts = append(parts, fmt.Sprintf("%s %.0f%% used", label, w.Used))
	}
	if len(parts) == 0 {
		return "Doyen Studio"
	}
	return strings.Join(parts, " · ")
}

// ownStatusLine is the status line command in the person's own Claude Code
// settings. A project's settings are left alone: Studio does not run what a
// folder it opens asks for.
func ownStatusLine(claudeHome string) string {
	var settings struct {
		StatusLine struct {
			Type    string `json:"type"`
			Command string `json:"command"`
		} `json:"statusLine"`
	}
	if jsonfile.Read(filepath.Join(claudeHome, "settings.json"), &settings) != nil {
		return ""
	}
	line := settings.StatusLine
	if line.Type != "command" || strings.Contains(line.Command, StatusLineFlag) {
		return ""
	}
	return strings.TrimSpace(line.Command)
}

// runOwn runs the person's status line as Claude Code would have.
func runOwn(command string, input []byte, out io.Writer) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	var cmd *exec.Cmd
	switch {
	case runtime.GOOS != "windows":
		cmd = exec.CommandContext(ctx, "/bin/sh", "-c", command)
	default:
		shell, err := exec.LookPath("bash")
		if err != nil {
			shell = "cmd.exe"
		}
		if shell == "cmd.exe" {
			cmd = exec.CommandContext(ctx, shell, "/d", "/s", "/c", command)
		} else {
			cmd = exec.CommandContext(ctx, shell, "-c", command)
		}
	}
	cmd.Stdin = strings.NewReader(string(input))
	cmd.Stdout, cmd.Stderr = out, os.Stderr
	return cmd.Run()
}

// ClaudeHome is the folder of Claude Code's own settings.
func ClaudeHome() string {
	if dir := os.Getenv("CLAUDE_CONFIG_DIR"); dir != "" {
		return dir
	}
	home, _ := os.UserHomeDir()
	return filepath.Join(home, ".claude")
}
