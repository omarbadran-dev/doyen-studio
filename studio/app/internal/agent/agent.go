// Package agent talks to each AI through the interface its maker offers to
// apps, and turns what comes back into one kind of event, so the chat looks the
// same whatever runs underneath.
//
// What each provider allows is in docs/design/studio-system-design.md, under
// "What each provider allows". Studio never reads a CLI's login files.
package agent

import (
	"errors"
	"fmt"
	"path/filepath"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// The kinds of Event.
const (
	You      = "you"      // what the person sent
	Text     = "text"     // a piece of the reply
	Thought  = "thought"  // a piece of the thinking before it
	Action   = "action"   // something the AI is doing or did, such as running a command
	Question = "question" // it wants a yes before doing something
	Answer   = "answer"   // the question was answered: Text is yes, always or no
	Tokens   = "tokens"   // what the turn used
	Notice   = "notice"   // news from Studio, such as a change of model
	Problem  = "problem"  // something went wrong
	Done     = "done"     // the turn ended: Text is ok, stopped or failed
	Ended    = "ended"    // the AI's program closed by itself; the conversation is over
)

// How a turn ends.
const (
	OK      = "ok"
	Stopped = "stopped"
	Failed  = "failed"
)

// The answers to a Question.
const (
	Yes    = "yes"
	Always = "always" // yes, and do not ask about this again in this conversation
	No     = "no"
)

// Event is one thing that happened in a conversation.
type Event struct {
	Kind   string `json:"kind"`
	ID     string `json:"id,omitempty"` // which reply, action or question it belongs to
	Text   string `json:"text,omitempty"`
	Act    *Act   `json:"act,omitempty"`    // for Action and Question
	Always bool   `json:"always,omitempty"` // a Question that can be answered Always
	Usage  *Usage `json:"usage,omitempty"`  // for Tokens
}

// Act is one thing the AI does.
type Act struct {
	Kind   string `json:"kind"`             // read, edit, run, search, web or other
	Title  string `json:"title"`            // the file, command or search
	Detail string `json:"detail,omitempty"` // what came out, or the change to a file
	Status string `json:"status,omitempty"` // running, done, failed or declined
}

// The states of an Act.
const (
	Running  = "running"
	Finished = "done"
	Broke    = "failed"
	Declined = "declined"
)

// Usage is what a turn used, as the provider counts it.
type Usage struct {
	Input  int     `json:"input"`          // tokens read, the cached ones included
	Cached int     `json:"cached"`         // of Input, read from the provider's cache
	Output int     `json:"output"`         // tokens written
	Cost   float64 `json:"cost,omitempty"` // dollars, when the provider says
}

// Message is what the person sends.
type Message struct {
	Text  string
	Files []string // paths inside the project folder, with forward slashes
}

// Driver holds one conversation. Its events go to the function it was started
// with, from any goroutine.
type Driver interface {
	// Send starts a turn. The reply arrives as events and ends with Done.
	Send(Message) error
	// Stop interrupts the running turn.
	Stop() error
	// Reply answers a Question with Yes, Always or No.
	Reply(question, choice string) error
	// SetModel changes the model from the next turn on.
	SetModel(model string) error
	// Conversation is the provider's own id of this conversation, or "".
	Conversation() string
	// Close ends the conversation and whatever it started.
	Close() error
}

var (
	// ErrBusy means a turn is still running.
	ErrBusy = userError{"لسه بيرد على الرسالة اللي قبلها", "It is still answering the last message"}
	// ErrClosed means the conversation has ended.
	ErrClosed = userError{"المحادثة دي اتقفلت", "This conversation has ended"}
	// ErrNoQuestion means there is no such question to answer.
	ErrNoQuestion = userError{"السؤال ده خلص خلاص", "That question is no longer waiting"}
	// ErrSignIn means the tool is not signed in yet.
	ErrSignIn = userError{"سجّل دخول الأول من الترمنال، وبعدين جرّب تاني", "Sign in first in its terminal, then try again"}
)

// userError is an error shown to the person as it is, in their language.
type userError struct{ ar, en string }

func (e userError) Error() string { return lang.T(e.ar, e.en) }

var errUnknownChoice = errors.New("unknown answer")

// modelName is what a model may be called. A model's name goes onto a command
// line, so nothing else gets there.
var modelName = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._:/@\[\]-]{0,127}$`)

// CheckModel refuses a model name that could not be one.
func CheckModel(model string) error {
	if !modelName.MatchString(model) {
		return fmt.Errorf(lang.F("مفيش موديل اسمه %q", "%q is not the name of a model"), model)
	}
	return nil
}

// maxDetail is how much of a command's output or a change is kept.
const maxDetail = 8 << 10

// clip cuts long text without splitting a character.
func clip(s string, limit int) string {
	if len(s) <= limit {
		return s
	}
	for limit > 0 && !utf8.RuneStart(s[limit]) {
		limit--
	}
	return s[:limit] + "\n…"
}

// oneLine is the first line of s, short enough for a title.
func oneLine(s string) string {
	s, _, more := strings.Cut(strings.TrimSpace(s), "\n")
	if len([]rune(s)) > 160 {
		return string([]rune(s)[:160]) + "…"
	}
	if more {
		return s + " …"
	}
	return s
}

// within shows path relative to the project folder when it is inside it.
func within(dir, path string) string {
	if !filepath.IsAbs(path) {
		return filepath.ToSlash(path)
	}
	if rel, err := filepath.Rel(dir, path); err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return filepath.ToSlash(rel)
	}
	return path
}

// changes writes a change to a file the way a diff does.
func changes(before, after string) string {
	var b strings.Builder
	write := func(mark, text string) {
		if text == "" {
			return
		}
		for line := range strings.SplitSeq(strings.TrimSuffix(text, "\n"), "\n") {
			b.WriteString(mark + " " + line + "\n")
		}
	}
	write("-", before)
	write("+", after)
	return clip(b.String(), maxDetail)
}

// attached is how the files are named to a tool that reads them itself.
func attached(text string, files []string) string {
	if len(files) == 0 {
		return text
	}
	return text + "\n\nAttached files (read them):\n- " + strings.Join(files, "\n- ")
}
