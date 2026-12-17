package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// MeetingService keeps the meeting stage's transcript. The recording is turned
// into text on this computer by the VoiceService and then dropped: only the
// words are kept, in meeting/transcript.md, a part at a time.
type MeetingService struct {
	projects *ProjectService
	voice    *VoiceService
	now      func() time.Time
	reveal   func(path string) error
}

func newMeetingService(projects *ProjectService, voice *VoiceService) *MeetingService {
	return &MeetingService{projects: projects, voice: voice, now: time.Now, reveal: func(path string) error {
		return application.Get().Env.OpenFileManager(path, true)
	}}
}

const (
	transcriptFile   = "meeting/transcript.md"
	requirementsFile = "requirements.md"
)

// MeetingView says what the meeting stage has so far.
type MeetingView struct {
	Transcript string      `json:"transcript"` // relative to the project
	Parts      int         `json:"parts"`      // parts written to the transcript
	Voice      VoiceStatus `json:"voice"`
}

// partHeading starts each part of the transcript.
const partHeading = "## "

// Meeting reads where the meeting stage stands.
func (s *MeetingService) Meeting() (MeetingView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return MeetingView{}, errNoProject
	}
	text, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(transcriptFile)))
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return MeetingView{}, err
	}
	parts := 0
	for line := range strings.SplitSeq(string(text), "\n") {
		if strings.HasPrefix(line, partHeading) {
			parts++
		}
	}
	return MeetingView{Transcript: transcriptFile, Parts: parts, Voice: s.voice.Status()}, nil
}

// AddPart turns one part of the recording into text and adds it to the
// transcript, with the time it was added. A part with no words adds nothing.
func (s *MeetingService) AddPart(recording string) (MeetingView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return MeetingView{}, errNoProject
	}
	words, err := s.voice.Transcribe(recording)
	if err != nil {
		return MeetingView{}, err
	}
	view, err := s.Meeting()
	if err != nil || strings.TrimSpace(words) == "" {
		return view, err
	}
	var text strings.Builder
	if view.Parts == 0 && !exists(dir, transcriptFile) {
		p, err := project.Open(dir)
		if err != nil {
			return MeetingView{}, err
		}
		text.WriteString(lang.T("# محضر الاجتماع: ", "# Meeting transcript: ") + p.Name + "\n\n")
		text.WriteString(lang.T(
			"> اتكتب من التسجيل على الجهاز ده. راجعه وصلّح الأسامي والأرقام قبل ما تطلع منه الاحتياجات.\n\n",
			"> Written from the recording on this computer. Check names and numbers before taking the requirements from it.\n\n"))
	}
	fmt.Fprintf(&text, "%s%s %d · %s\n\n%s\n\n", partHeading, lang.T("جزء", "Part"), view.Parts+1, s.now().Format("2006-01-02 15:04"), words)

	root, err := os.OpenRoot(dir)
	if err != nil {
		return MeetingView{}, err
	}
	defer root.Close()
	if err := root.MkdirAll("meeting", 0o755); err != nil {
		return MeetingView{}, err
	}
	file, err := root.OpenFile(transcriptFile, os.O_WRONLY|os.O_CREATE|os.O_APPEND, 0o644)
	if err != nil {
		return MeetingView{}, err
	}
	_, err = file.WriteString(text.String())
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return MeetingView{}, fmt.Errorf(lang.F("مش قادر أكتب المحضر: %w", "Cannot write the transcript: %w"), err)
	}
	return s.Meeting()
}

// RequirementsPrompt is what to ask the AI in a session to turn the transcript
// into the requirements, in the language Studio speaks.
func (s *MeetingService) RequirementsPrompt() string {
	return lang.T(
		"اقرا meeting/transcript.md واكتب requirements.md: قايمة مترقّمة بكل حاجة العميل محتاجها، وجنب كل واحدة الكلام اللي في الاجتماع اللي طالعة منه. "+
			"لو حاجة مش واضحة اكتبها كسؤال للعميل في آخر الملف. متضيفش احتياجات محدش طلبها، ومتغيّرش المحضر.",
		"Read meeting/transcript.md and write requirements.md: a numbered list of everything the client needs, each with the words from the meeting it comes from. "+
			"Put anything unclear at the end as a question for the client. Add nothing nobody asked for, and leave the transcript as it is.")
}

// Show opens the file manager at the transcript.
func (s *MeetingService) Show() error {
	dir := s.projects.openDir()
	if dir == "" {
		return errNoProject
	}
	if !exists(dir, transcriptFile) {
		return errors.New(lang.T("لسه مفيش محضر", "There is no transcript yet"))
	}
	return s.reveal(filepath.Join(dir, filepath.FromSlash(transcriptFile)))
}
