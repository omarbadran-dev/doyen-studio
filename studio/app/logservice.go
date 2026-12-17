package main

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/settings"
)

// LogService keeps a short record of the problems Studio showed, on this
// computer only, so the person can copy it into a report. Keys, tokens, e-mail
// addresses and the folders around a file are taken out before a line is kept.
type LogService struct {
	mu   sync.Mutex
	file string
	now  func() time.Time
}

const (
	logName  = "problems.log"
	logLines = 200 // the newest are kept
	logWidth = 500 // characters in one problem
)

func newLogService() *LogService {
	s := &LogService{now: time.Now}
	if home, err := settings.Home(); err == nil {
		s.file = filepath.Join(home, logName)
	}
	return s
}

var (
	secretLike = regexp.MustCompile(`(?i)\b(sk-[a-z0-9_-]{8,}|gh[pousr]_[a-z0-9]{8,}|github_pat_[a-z0-9_]{8,}|xox[a-z]-[a-z0-9-]{8,}|AIza[a-z0-9_-]{20,}|bearer\s+[a-z0-9._~+/=-]{8,}|[a-f0-9]{32,}|[a-z0-9+/_-]{40,}={0,2})\b`)
	emailLike  = regexp.MustCompile(`[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}`)
	keyParam   = regexp.MustCompile(`(?i)\b(key|token|secret|password|passwd|auth|code)=[^\s&"']+`)
	// A path keeps only its last part: the folders say whose computer and
	// which client it is.
	pathLike   = regexp.MustCompile(`(?:[A-Za-z]:\\|\\\\|/|~/)(?:[^/\\"'\n\x{2068}\x{2069}:]+[/\\])+([^\s/\\"'\x{2068}\x{2069}:]*)`)
	webAddress = regexp.MustCompile(`(?i)\b[a-z][a-z0-9+.-]*://[^\s"'\x{2068}\x{2069}]+`)
)

// scrub takes out what must not leave the computer.
func scrub(text string) string {
	text = strings.ReplaceAll(text, "\n", " ")
	text = keyParam.ReplaceAllString(text, "$1=[hidden]")
	text = secretLike.ReplaceAllString(text, "[hidden]")
	text = emailLike.ReplaceAllString(text, "[e-mail]")
	text = shortenPaths(text)
	text = strings.TrimSpace(text)
	if r := []rune(text); len(r) > logWidth {
		text = string(r[:logWidth]) + "…"
	}
	return text
}

// shortenPaths keeps only a path's last part. A folder name may hold spaces,
// so everything up to the last separator goes. Web addresses are left alone.
func shortenPaths(text string) string {
	var out strings.Builder
	last := 0
	for _, u := range webAddress.FindAllStringIndex(text, -1) {
		out.WriteString(pathLike.ReplaceAllString(text[last:u[0]], "…/$1"))
		out.WriteString(text[u[0]:u[1]])
		last = u[1]
	}
	out.WriteString(pathLike.ReplaceAllString(text[last:], "…/$1"))
	return out.String()
}

// Record keeps one problem the person was shown.
func (s *LogService) Record(problem string) error {
	problem = scrub(problem)
	if s.file == "" || problem == "" {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	lines := s.lines()
	lines = append(lines, s.now().UTC().Format(time.RFC3339)+" "+problem)
	if len(lines) > logLines {
		lines = lines[len(lines)-logLines:]
	}
	if err := os.MkdirAll(filepath.Dir(s.file), 0o700); err != nil {
		return err
	}
	return os.WriteFile(s.file, []byte(strings.Join(lines, "\n")+"\n"), 0o600)
}

func (s *LogService) lines() []string {
	data, err := os.ReadFile(s.file)
	if err != nil {
		return nil
	}
	return strings.FieldsFunc(string(data), func(r rune) bool { return r == '\n' })
}

// Text is the log to copy into a report, with the version and the system.
func (s *LogService) Text() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	lines := s.lines()
	head := fmt.Sprintf("Doyen Studio %s · %s/%s · %d problems\n", version, runtime.GOOS, runtime.GOARCH, len(lines))
	if len(lines) == 0 {
		return head
	}
	return head + strings.Join(lines, "\n") + "\n"
}

// Clear empties the log.
func (s *LogService) Clear() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.file == "" {
		return nil
	}
	err := os.Remove(s.file)
	if os.IsNotExist(err) {
		return nil
	}
	return err
}
