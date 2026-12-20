package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net/http"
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
	client   *http.Client
	modelURL string // where the speech model comes from
}

// speechModel is the model Studio downloads: whisper.cpp's multilingual base
// model, which hears Arabic and English, from the whisper.cpp project's own page.
const (
	speechModel     = "ggml-base.bin"
	speechModelURL  = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin"
	speechModelSize = 147_951_465 // bytes, about 148 MB
)

func newVoiceService(home string) *VoiceService {
	return &VoiceService{home: home, lookPath: exec.LookPath, client: &http.Client{Timeout: 30 * time.Minute}, modelURL: speechModelURL, run: func(ctx context.Context, program string, args ...string) ([]byte, error) {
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
	Program   bool   `json:"program"`   // whisper.cpp is installed
	Model     bool   `json:"model"`     // a speech model is there
	Folder    string `json:"folder"`    // where to put one
	ModelSize int64  `json:"modelSize"` // what downloading the model costs, in bytes
}

// Status looks for whisper.cpp and a model.
func (s *VoiceService) Status() VoiceStatus {
	_, err := s.program()
	return VoiceStatus{Program: err == nil, Model: s.model() != "", Folder: filepath.Join(s.home, "whisper"), ModelSize: speechModelSize}
}

// program is whisper.cpp's command: on the PATH, or put in Studio's
// whisper folder by hand.
func (s *VoiceService) program() (string, error) {
	if found, err := s.lookPath("whisper-cli"); err == nil {
		return found, nil
	}
	for _, name := range []string{"whisper-cli", "whisper-cli.exe"} {
		local := filepath.Join(s.home, "whisper", name)
		if info, err := os.Stat(local); err == nil && !info.IsDir() {
			return local, nil
		}
	}
	return "", exec.ErrNotFound
}

// DownloadModel downloads the speech model into Studio's whisper folder, so
// the microphone works with one button. It is about 148 MB.
func (s *VoiceService) DownloadModel() error {
	folder := filepath.Join(s.home, "whisper")
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return err
	}
	response, err := s.client.Get(s.modelURL)
	if err != nil {
		return fmt.Errorf(lang.F("مقدرتش أنزّل موديل الصوت: %w", "Could not download the speech model: %w"), err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf(lang.F("مقدرتش أنزّل موديل الصوت: %s", "Could not download the speech model: %s"), response.Status)
	}
	part, err := os.CreateTemp(folder, speechModel+".*.part")
	if err != nil {
		return err
	}
	defer os.Remove(part.Name())
	// A little more than the model, so a wrong page can't fill the disk.
	n, err := io.Copy(part, io.LimitReader(response.Body, speechModelSize+1<<20))
	if closeErr := part.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return fmt.Errorf(lang.F("التنزيل وقف قبل ما يخلص: %w", "The download stopped before it finished: %w"), err)
	}
	// A model is binary and big; an error page is neither.
	if n < 1<<20 || !isModel(part.Name()) {
		return errors.New(lang.T("الملف اللي نزل مش موديل صوت", "What downloaded is not a speech model"))
	}
	return os.Rename(part.Name(), filepath.Join(folder, speechModel))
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
	program, err := s.program()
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

// isModel says whether a file starts the way whisper.cpp's models do.
func isModel(path string) bool {
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	head := make([]byte, 4)
	if _, err := io.ReadFull(f, head); err != nil {
		return false
	}
	return bytes.Equal(head, []byte("lmgg")) || bytes.Equal(head, []byte("ggjt"))
}
