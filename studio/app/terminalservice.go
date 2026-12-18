package main

import (
	"encoding/base64"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"sync"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// terminalProcess is a program running in a real terminal. Each system has its
// own startPTY.
type terminalProcess interface {
	io.ReadWriteCloser
	Resize(cols, rows int) error
	Wait() int
}

type toolSpec struct {
	id, name, program string
	args              []string
}

// Each AI tool is the provider's own program, run as it is: Studio never reads
// its login and never talks to the provider itself. The interface sends an id
// from this list, never a command line.
var toolSpecs = []toolSpec{
	{id: "claude", name: "Claude Code", program: "claude"},
	{id: "codex", name: "Codex", program: "codex"},
	{id: "antigravity", name: "Antigravity", program: "agy"},
	{id: "copilot", name: "GitHub Copilot", program: "copilot"},
	{id: "opencode", name: "OpenCode", program: "opencode"},
	shellSpec(),
}

// hiddenSpecs are opened by Studio for one job, like a release, and are not
// offered as a new session.
var hiddenSpecs = []toolSpec{
	{id: "doyen", name: "Doyen", program: "doyen"},
}

// Tool is something Studio can open in a terminal.
type Tool struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Found bool   `json:"found"`
}

// Session is one terminal, as the interface sees it.
type Session struct {
	ID      string `json:"id"`
	Tool    string `json:"tool"`
	Name    string `json:"name"`
	Running bool   `json:"running"`
}

// Output is a piece of what a session printed.
type Output struct {
	ID   string `json:"id"`
	Data string `json:"data"` // base64: a piece can end in the middle of a character
	End  int    `json:"end"`  // bytes printed up to the end of this piece
}

type terminal struct {
	Session
	process terminalProcess
	recent  []byte // the latest output, for a window that shows the session later
	printed int
	number  int // its place among the tool's open sessions, for its name
}

// keptOutput is how much of each session's output can be shown again.
const keptOutput = 256 << 10

// TerminalService runs the sessions. Each one starts in the open project's folder.
type TerminalService struct {
	projects *ProjectService
	emit     func(event string, data any)
	// claudeArgs are added when Claude Code starts: the settings that make
	// Studio its status line, which is how Studio hears the plan's limits.
	claudeArgs func() []string

	mu      sync.Mutex
	open    []*terminal
	started map[string]int // how many sessions each tool has had, so every id stays unique
}

var errNoSession = noSession{}

type noSession struct{}

func (noSession) Error() string {
	return lang.T("الجلسة دي اتقفلت", "That session is closed")
}

// Tools lists what can be opened and whether each one is installed.
func (s *TerminalService) Tools() []Tool {
	list := make([]Tool, len(toolSpecs))
	for i, spec := range toolSpecs {
		_, err := exec.LookPath(spec.program)
		list[i] = Tool{ID: spec.id, Name: spec.name, Found: err == nil}
	}
	return list
}

// Sessions lists the sessions, oldest first.
func (s *TerminalService) Sessions() []Session {
	s.mu.Lock()
	defer s.mu.Unlock()
	list := make([]Session, len(s.open))
	for i, t := range s.open {
		list[i] = t.Session
	}
	return list
}

// Start opens a tool in a new session.
func (s *TerminalService) Start(tool string, cols, rows int) (Session, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return Session{}, errNoProject
	}
	if slices.ContainsFunc(hiddenSpecs, func(spec toolSpec) bool { return spec.id == tool }) {
		return Session{}, fmt.Errorf(lang.F("مفيش أداة اسمها %q", "There is no tool called %q"), tool)
	}
	return s.start(dir, tool, nil, cols, rows)
}

// start runs a tool in dir. args come from Studio's own code, never from the
// interface, and have no spaces or quotes.
func (s *TerminalService) start(dir, tool string, args []string, cols, rows int) (Session, error) {
	specs := slices.Concat(toolSpecs, hiddenSpecs)
	i := slices.IndexFunc(specs, func(spec toolSpec) bool { return spec.id == tool })
	if i < 0 {
		return Session{}, fmt.Errorf(lang.F("مفيش أداة اسمها %q", "There is no tool called %q"), tool)
	}
	spec := specs[i]
	path, err := exec.LookPath(spec.program)
	if err != nil {
		return Session{}, fmt.Errorf(lang.F("%s مش متسطب على الجهاز ده", "%s is not installed on this computer"), spec.name)
	}
	cols, rows = fitSize(cols, rows)
	given := slices.Clone(spec.args)
	if spec.id == "claude" && s.claudeArgs != nil {
		given = append(given, s.claudeArgs()...)
	}
	process, err := startPTY(path, append(given, args...), dir, withUTF8Locale(sessionEnv(os.Environ()), runtime.GOOS), cols, rows)
	if err != nil {
		return Session{}, fmt.Errorf(lang.F("مش قادر أشغّل %s: %w", "Cannot start %s: %w"), spec.name, err)
	}

	s.mu.Lock()
	if s.started == nil {
		s.started = map[string]int{}
	}
	s.started[spec.id]++
	t := &terminal{
		Session: Session{ID: fmt.Sprintf("%s-%d", spec.id, s.started[spec.id]), Tool: spec.id, Name: spec.name, Running: true},
		process: process,
		number:  s.freeNumber(spec.id),
	}
	// The name takes the lowest number no open session of the tool has, so a lone
	// Claude after closing the first one is "Claude" again, not "Claude 2" (#260).
	if t.number > 1 {
		t.Name = fmt.Sprintf("%s %d", spec.name, t.number)
	}
	s.open = append(s.open, t)
	session := t.Session
	s.mu.Unlock()

	s.changed()
	go s.follow(t)
	go func() {
		process.Wait()
		process.Close() // closing the console flushes the last output and ends follow
	}()
	return session, nil
}

// freeNumber is the lowest number, from 1, that no open session of tool has. s.mu is held.
func (s *TerminalService) freeNumber(tool string) int {
	taken := map[int]bool{}
	for _, t := range s.open {
		if t.Tool == tool {
			taken[t.number] = true
		}
	}
	n := 1
	for taken[n] {
		n++
	}
	return n
}

// History returns what a session has printed so far.
func (s *TerminalService) History(id string) (Output, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	t := s.find(id)
	if t == nil {
		return Output{}, errNoSession
	}
	return Output{ID: id, Data: base64.StdEncoding.EncodeToString(t.recent), End: t.printed}, nil
}

// Write types into a session.
func (s *TerminalService) Write(id, text string) error {
	process := s.process(id)
	if process == nil {
		return errNoSession
	}
	_, err := process.Write([]byte(text))
	return err
}

// Resize tells a session's program how big its window is now.
func (s *TerminalService) Resize(id string, cols, rows int) error {
	process := s.process(id)
	if process == nil {
		return errNoSession
	}
	cols, rows = fitSize(cols, rows)
	return process.Resize(cols, rows)
}

// Stop ends a session's program and takes it off the list.
func (s *TerminalService) Stop(id string) error {
	s.mu.Lock()
	t := s.find(id)
	if t != nil {
		s.open = slices.DeleteFunc(s.open, func(other *terminal) bool { return other == t })
	}
	s.mu.Unlock()
	if t == nil {
		return errNoSession
	}
	s.changed()
	return t.process.Close()
}

// ServiceShutdown ends every session when the app closes.
func (s *TerminalService) ServiceShutdown() error {
	s.mu.Lock()
	open := slices.Clone(s.open)
	s.mu.Unlock()
	// Not under the lock: closing waits for the last output, which needs it.
	for _, t := range open {
		t.process.Close()
	}
	return nil
}

// follow sends everything a session prints to the windows, until it ends.
func (s *TerminalService) follow(t *terminal) {
	buf := make([]byte, 32<<10)
	for {
		n, err := t.process.Read(buf)
		if n > 0 {
			s.mu.Lock()
			t.recent = append(t.recent, buf[:n]...)
			if extra := len(t.recent) - keptOutput; extra > 0 {
				t.recent = slices.Delete(t.recent, 0, extra)
			}
			t.printed += n
			piece := Output{ID: t.ID, Data: base64.StdEncoding.EncodeToString(buf[:n]), End: t.printed}
			s.mu.Unlock()
			s.emit("terminal:output", piece)
		}
		if err != nil {
			break
		}
	}
	s.mu.Lock()
	t.Running = false
	s.mu.Unlock()
	s.changed()
}

// changed tells the windows that the list of sessions is different now.
func (s *TerminalService) changed() {
	s.emit("terminal:sessions", s.Sessions())
}

// find returns the session with this id, or nil. The caller holds the lock.
func (s *TerminalService) find(id string) *terminal {
	for _, t := range s.open {
		if t.ID == id {
			return t
		}
	}
	return nil
}

func (s *TerminalService) process(id string) terminalProcess {
	s.mu.Lock()
	defer s.mu.Unlock()
	if t := s.find(id); t != nil {
		return t.process
	}
	return nil
}

// commandLine is how Windows is asked to run the program at path. npm installs
// tools as .cmd scripts, which only cmd.exe can start.
func commandLine(path string) string {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".cmd", ".bat":
		return `cmd.exe /d /s /c ""` + path + `""`
	}
	return `"` + path + `"`
}

// fitSize keeps a terminal size within what a console accepts.
func fitSize(cols, rows int) (int, int) {
	return min(max(cols, 20), 500), min(max(rows, 5), 300)
}
