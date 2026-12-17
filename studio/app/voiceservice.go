package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// VoiceService turns speech into text on this computer with whisper.cpp, so a
// recording never leaves it.
type VoiceService struct {
	home     string // Studio's folder; speech models go in its "whisper" folder
	lookPath func(string) (string, error)
	run      func(ctx context.Context, program string, args ...string) ([]byte, error)
}

func newVoiceService(home string) *VoiceService {
	return &VoiceService{home: home, lookPath: exec.LookPath, run: func(ctx context.Context, program string, args ...string) ([]byte, error) {
		var problems execx.Tail
		cmd := execx.Command(ctx, program, args...)
		cmd.Stderr = &problems
		out, err := cmd.Output()
		if err != nil {
			return nil, fmt.Errorf("%w: %s", err, strings.TrimSpace(problems.String()))
		}
		return out, nil
	}}
}

// VoiceStatus says whether the microphone can be used, and what is missing.
type VoiceStatus struct {
	Program bool   `json:"program"` // whisper.cpp is installed
	Model   bool   `json:"model"`   // a speech model is there
	Folder  string `json:"folder"`  // where to put one
}

// Status looks for whisper.cpp and a model.
func (s *VoiceService) Status() VoiceStatus {
	_, err := s.lookPath("whisper-cli")
	return VoiceStatus{Program: err == nil, Model: s.model() != "", Folder: filepath.Join(s.home, "whisper")}
}

// model is the speech model to use: DOYEN_WHISPER_MODEL, else the biggest
// ggml-*.bin in Studio's whisper folder, which is the most accurate.
func (s *VoiceService) model() string {
	if set := os.Getenv("DOYEN_WHISPER_MODEL"); set != "" {
		return set
	}
	found, _ := filepath.Glob(filepath.Join(s.home, "whisper", "ggml-*.bin"))
	size := func(path string) int64 {
		info, err := os.Stat(path)
		if err != nil {
			return 0
		}
		return info.Size()
	}
	if len(found) == 0 {
		return ""
	}
	return slices.MaxFunc(found, func(a, b string) int { return int(size(a) - size(b)) })
}

// maxRecording is about ten minutes of speech.
const maxRecording = 20 << 20

// Transcribe turns a recording, a 16 kHz WAV file in base64, into text.
func (s *VoiceService) Transcribe(recording string) (string, error) {
	program, err := s.lookPath("whisper-cli")
	model := s.model()
	if err != nil || model == "" {
		return "", errors.New(lang.T("المايك محتاج whisper.cpp وموديل صوت. التفاصيل في الإعدادات", "The microphone needs whisper.cpp and a speech model. See Settings"))
	}
	if base64.StdEncoding.DecodedLen(len(recording)) > maxRecording {
		return "", errors.New(lang.T("التسجيل طويل أوي", "The recording is too long"))
	}
	audio, err := base64.StdEncoding.DecodeString(recording)
	if err != nil || !bytes.HasPrefix(audio, []byte("RIFF")) {
		return "", errors.New(lang.T("التسجيل ده مش مفهوم", "That is not a sound recording"))
	}
	file, err := os.CreateTemp("", "doyen-voice-*.wav")
	if err != nil {
		return "", err
	}
	defer os.Remove(file.Name())
	_, err = file.Write(audio)
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	// -l auto hears Arabic and English; -nt and -np print only the words.
	out, err := s.run(ctx, program, "-m", model, "-f", file.Name(), "-l", "auto", "-nt", "-np")
	if err != nil {
		return "", fmt.Errorf(lang.F("مقدرتش أحوّل الصوت لكلام: %w", "Could not turn the speech into text: %w"), err)
	}
	return strings.Join(strings.Fields(string(out)), " "), nil
}
