package main

import (
	"context"
	"encoding/base64"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

// pretendNPM answers like npm and notes what it was asked.
func pretendNPM(asked *[]string) *SkillsService {
	return &SkillsService{npm: func(_ context.Context, args ...string) ([]byte, error) {
		*asked = append(*asked, strings.Join(args, " "))
		switch args[0] {
		case "ls":
			return []byte(`{"dependencies":{"doyen-studio":{"version":"0.1.0"},"npm":{"version":"11.0.0"}}}`), errors.New("npm ls complains about something else")
		case "view":
			return []byte(`{"versions":["0.1.0","0.2.0"],"dist-tags":{"latest":"0.2.0"}}`), nil
		case "diff":
			return []byte("+a new skill"), nil
		}
		return nil, nil
	}}
}

func TestSkillsShowWhatIsInstalledAndOnlyChangeOnRequest(t *testing.T) {
	var asked []string
	s := pretendNPM(&asked)
	list, err := s.List()
	must(t, err)
	if len(list) != 1 || list[0].Installed != "0.1.0" || list[0].Latest != "0.2.0" || !slices.Equal(list[0].Versions, []string{"0.2.0", "0.1.0"}) {
		t.Fatalf("%+v", list)
	}
	for _, a := range asked {
		if strings.HasPrefix(a, "install") {
			t.Errorf("listing installed something: %q", a)
		}
	}
	if diff, err := s.Changes("doyen-studio", "0.1.0", "0.2.0"); err != nil || diff != "+a new skill" {
		t.Errorf("changes: %q, %v", diff, err)
	}
	must(t, s.Install("doyen-studio", "0.2.0"))
	if last := asked[len(asked)-1]; last != "install -g doyen-studio@0.2.0" {
		t.Errorf("ran %q", last)
	}
	for _, bad := range [][2]string{{"left-pad", "1.0.0"}, {"doyen-studio", "latest"}, {"doyen-studio", "1.0.0 && calc"}} {
		if err := s.Install(bad[0], bad[1]); err == nil {
			t.Errorf("installed %v", bad)
		}
	}
}

func TestVoiceUsesWhisperOnThisComputer(t *testing.T) {
	t.Setenv("DOYEN_WHISPER_MODEL", "")
	home := t.TempDir()
	var heard []string
	s := &VoiceService{
		home:     home,
		lookPath: func(string) (string, error) { return "whisper-cli", nil },
		run: func(_ context.Context, _ string, args ...string) ([]byte, error) {
			heard = args
			return []byte("  ضيف صفحة\n للأسعار  \n"), nil
		},
	}
	recording := base64.StdEncoding.EncodeToString([]byte("RIFF....WAVE"))
	if _, err := s.Transcribe(recording); err == nil {
		t.Error("worked without a model")
	}
	os.MkdirAll(filepath.Join(home, "whisper"), 0o755)
	os.WriteFile(filepath.Join(home, "whisper", "ggml-tiny.bin"), []byte("t"), 0o644)
	os.WriteFile(filepath.Join(home, "whisper", "ggml-small.bin"), []byte("small"), 0o644)
	if status := s.Status(); !status.Program || !status.Model {
		t.Errorf("status %+v", status)
	}
	got, err := s.Transcribe(recording)
	must(t, err)
	if got != "ضيف صفحة للأسعار" {
		t.Errorf("heard %q", got)
	}
	if !strings.HasSuffix(heard[1], "ggml-small.bin") {
		t.Errorf("did not use the biggest model: %v", heard)
	}
	if _, err := os.Stat(heard[3]); !os.IsNotExist(err) {
		t.Error("the recording was left on the disk")
	}
	if _, err := s.Transcribe(base64.StdEncoding.EncodeToString([]byte("not sound"))); err == nil {
		t.Error("took something that is not a recording")
	}
}
