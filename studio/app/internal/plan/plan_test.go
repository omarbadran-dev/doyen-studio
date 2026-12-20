package plan

import (
	"bytes"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
)

// What Claude Code gives a status line on a Max plan, as its docs show it.
const statusInputJSON = `{
  "model": {"id": "claude-opus-5-5", "display_name": "Opus"},
  "workspace": {"current_dir": "/work/site"},
  "rate_limits": {
    "five_hour": {"used_percentage": 83.46, "resets_at": 1790003600},
    "seven_day": {"used_percentage": 12, "resets_at": 1790500000}
  }
}`

func TestFromStatusLine(t *testing.T) {
	got := FromStatusLine([]byte(statusInputJSON))
	want := []Window{
		{Name: FiveHour, Minutes: 300, Used: 83.5, Resets: 1790003600},
		{Name: SevenDay, Minutes: 10080, Used: 12, Resets: 1790500000},
	}
	if !equal(got, want) {
		t.Errorf("windows = %+v", got)
	}
	if !got[0].Near() || got[1].Near() {
		t.Errorf("near = %v, %v", got[0].Near(), got[1].Near())
	}
	// No plan, or before the first reply: no rate_limits at all.
	for _, input := range []string{`{"model":{"id":"x"}}`, `{"rate_limits":{"spend_limit":{"used_percentage":63}}}`, `not json`} {
		if got := FromStatusLine([]byte(input)); len(got) != 0 {
			t.Errorf("%s: windows = %+v", input, got)
		}
	}
}

func TestFromCodex(t *testing.T) {
	got := FromCodex(agent.Limits{
		Primary:   &agent.Limit{Used: 42, Minutes: 300, Resets: 1790000000},
		Secondary: &agent.Limit{Used: 130, Minutes: 7 * 24 * 60, Resets: 1790500000},
	})
	want := []Window{{Name: FiveHour, Minutes: 300, Used: 42, Resets: 1790000000}, {Name: SevenDay, Minutes: 10080, Used: 100, Resets: 1790500000}}
	if !equal(got, want) {
		t.Errorf("windows = %+v", got)
	}
	if got := FromCodex(agent.Limits{Primary: &agent.Limit{Used: 5, Minutes: 60}}); len(got) != 1 || got[0].Name != "primary" {
		t.Errorf("an unknown window = %+v", got)
	}
}

func TestSaveAndLoad(t *testing.T) {
	home := t.TempDir()
	if use, err := Load(home, "claude", time.Now()); err != nil || len(use.Windows) != 0 {
		t.Fatalf("nothing heard yet: %+v, %v", use, err)
	}
	windows := FromStatusLine([]byte(statusInputJSON))
	if err := Save(home, Use{AI: "claude", Name: "Claude", At: 1790000000, Windows: windows}); err != nil {
		t.Fatal(err)
	}
	use, err := Load(home, "claude", time.Unix(1790000100, 0))
	if err != nil || len(use.Windows) != 2 {
		t.Fatalf("loaded %+v, %v", use, err)
	}
	// Once the five hours are over, that window says nothing any more.
	use, _ = Load(home, "claude", time.Unix(1790003600, 0))
	if len(use.Windows) != 1 || use.Windows[0].Name != SevenDay {
		t.Errorf("after the reset: %+v", use.Windows)
	}
}

func TestStatusLineKeepsTheWindowsAndPrintsALine(t *testing.T) {
	home, claudeHome := t.TempDir(), t.TempDir()
	var out bytes.Buffer
	if err := StatusLine(home, claudeHome, []byte(statusInputJSON), &out, time.Unix(1790000000, 0)); err != nil {
		t.Fatal(err)
	}
	if got := strings.TrimSpace(out.String()); got != "Session 84% used · Week 12% used" {
		t.Errorf("line = %q", got)
	}
	use, _ := Load(home, "claude", time.Unix(1790000000, 0))
	if use.Name != "Claude" || use.At != 1790000000 || len(use.Windows) != 2 {
		t.Errorf("kept %+v", use)
	}
}

func TestStatusLineShowsThePersonsOwn(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("the person's command runs in sh here")
	}
	home, claudeHome := t.TempDir(), t.TempDir()
	own := `{"statusLine":{"type":"command","command":"printf 'mine: '; cat | head -c 1"}}`
	os.WriteFile(filepath.Join(claudeHome, "settings.json"), []byte(own), 0o600)
	var out bytes.Buffer
	if err := StatusLine(home, claudeHome, []byte(statusInputJSON), &out, time.Unix(1790000000, 0)); err != nil {
		t.Fatal(err)
	}
	if out.String() != "mine: {" {
		t.Errorf("line = %q: the person's own status line gets the same input", out.String())
	}
	// Studio's own command in their settings is not run again.
	os.WriteFile(filepath.Join(claudeHome, "settings.json"), []byte(`{"statusLine":{"type":"command","command":"x `+StatusLineFlag+` y"}}`), 0o600)
	out.Reset()
	StatusLine(home, claudeHome, []byte(statusInputJSON), &out, time.Unix(1790000000, 0))
	if !strings.HasPrefix(out.String(), "Session ") {
		t.Errorf("line = %q", out.String())
	}
}

// The settings Studio gives Claude Code make it run Studio, which hears the
// limits. The command goes through a shell, as Claude Code runs it.
func TestClaudeSettingsRunStudio(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("the command is run with sh here")
	}
	home := filepath.Join(t.TempDir(), "Application Support", "it's Studio")
	args, err := ClaudeSettings(home, "/opt/Doyen Studio/doyen-studio")
	if err != nil || len(args) != 2 || args[0] != "--settings" {
		t.Fatalf("args = %q, %v", args, err)
	}
	var settings struct {
		StatusLine struct{ Type, Command string } `json:"statusLine"`
	}
	data, _ := os.ReadFile(args[1])
	if err := json.Unmarshal(data, &settings); err != nil || settings.StatusLine.Type != "command" {
		t.Fatalf("settings = %s, %v", data, err)
	}
	// Replace the program with one that prints the arguments it got.
	command := strings.Replace(settings.StatusLine.Command, "'/opt/Doyen Studio/doyen-studio'", "printf '%s|'", 1)
	got, err := exec.Command("/bin/sh", "-c", command).Output()
	if err != nil || string(got) != StatusLineFlag+"|"+home+"|" {
		t.Errorf("the shell gave %q, %v", got, err)
	}
}

func equal(a, b []Window) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
