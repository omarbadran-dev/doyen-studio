package main

import (
	"context"
	"encoding/base64"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

// meetingProject is a project with a speech model and a whisper that hears
// the given words, one part at a time.
func meetingProject(t *testing.T, heard ...string) (*MeetingService, string) {
	t.Helper()
	t.Setenv("DOYEN_WHISPER_MODEL", "")
	home := t.TempDir()
	must(t, os.MkdirAll(filepath.Join(home, "whisper"), 0o755))
	must(t, os.WriteFile(filepath.Join(home, "whisper", "ggml-base.bin"), []byte("model"), 0o644))
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	voice := &VoiceService{
		home:     home,
		lookPath: func(string) (string, error) { return "whisper-cli", nil },
		run: func(context.Context, string, ...string) ([]byte, error) {
			words := heard[0]
			heard = heard[1:]
			return []byte(words), nil
		},
	}
	minute := 0
	return &MeetingService{projects: &ProjectService{dir: p.Dir}, voice: voice, now: func() time.Time {
		minute += 8
		return time.Date(2026, 12, 13, 14, minute, 0, 0, time.UTC)
	}}, p.Dir
}

var aRecording = base64.StdEncoding.EncodeToString([]byte("RIFF....WAVEfmt "))

func TestTheMeetingIsWrittenDownAPartAtATime(t *testing.T) {
	meeting, dir := meetingProject(t, " We need online booking.\n", "", "And prices on one page. ")
	first, err := meeting.Meeting()
	must(t, err)
	if first.Parts != 0 || !first.Voice.Program || !first.Voice.Model {
		t.Fatalf("before the meeting: %+v", first)
	}
	for range 3 {
		_, err = meeting.AddPart(aRecording)
		must(t, err)
	}
	view, err := meeting.Meeting()
	must(t, err)
	if view.Parts != 2 {
		t.Errorf("a part with no words should add nothing: %d parts", view.Parts)
	}
	text, err := os.ReadFile(filepath.Join(dir, "meeting", "transcript.md"))
	must(t, err)
	for _, want := range []string{"Nour Salon", "جزء 1 · 2026-12-13 14:08\n\nWe need online booking.\n", "جزء 2 · 2026-12-13 14:16\n\nAnd prices on one page.\n"} {
		if !strings.Contains(string(text), want) {
			t.Errorf("the transcript lacks %q:\n%s", want, text)
		}
	}
	if strings.Count(string(text), "# محضر الاجتماع") != 1 {
		t.Errorf("the title should be written once:\n%s", text)
	}
}

func TestARecordingThatIsNotSoundIsRefused(t *testing.T) {
	meeting, dir := meetingProject(t, "words")
	if _, err := meeting.AddPart(base64.StdEncoding.EncodeToString([]byte("not sound"))); err == nil {
		t.Fatal("a recording that is not a WAV file was taken")
	}
	if exists(dir, transcriptFile) {
		t.Error("a failed part should write nothing")
	}
}

func TestTheRequirementsPromptNamesBothFiles(t *testing.T) {
	meeting, _ := meetingProject(t)
	prompt := meeting.RequirementsPrompt()
	if !strings.Contains(prompt, transcriptFile) || !strings.Contains(prompt, requirementsFile) {
		t.Errorf("the prompt: %s", prompt)
	}
}
