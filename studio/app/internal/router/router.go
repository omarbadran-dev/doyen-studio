// Package router chooses which model answers, from the cheapest to the most
// capable, and says why every time it changes.
//
// A message goes to the everyday model, to the light one for a small job, or to
// the heavy one for architecture and security. When the work fails its checks
// twice in a row, the router moves one level up until they pass.
package router

import (
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

// The levels, from the cheapest.
const (
	Light = iota
	Everyday
	Heavy
	Top // only if the person turns it on
)

// Models names the model of each level.
type Models [4]string

// Claude is the models used with a Claude API key.
var Claude = Models{"claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5", "claude-fable-5-2"}

// Why the model changed.
const (
	SmallJob    = "small"
	EverydayJob = "everyday"
	HardJob     = "hard"
	TwoFails    = "failed"
	Passed      = "passed"
	YouChose    = "you"
	AutoAgain   = "auto"
)

// Change is a switch from one model to another.
type Change struct {
	At   time.Time `json:"at"`
	From string    `json:"from"`
	To   string    `json:"to"`
	Why  string    `json:"why"`
}

// Router picks models for one conversation. Use it from one goroutine at a time.
type Router struct {
	models  Models
	top     bool
	current string
	level   int
	raised  int // the lowest level allowed after failed checks
	fails   int // checks failed in a row
	pinned  bool
}

// New starts on the everyday model. With top, the router may move up to the top
// model.
func New(models Models, top bool) *Router {
	return &Router{models: models, top: top, current: models[Everyday], level: Everyday}
}

// Model is the model in use.
func (r *Router) Model() string { return r.current }

// Auto reports whether the router is the one choosing.
func (r *Router) Auto() bool { return !r.pinned }

// ForMessage picks the model for a message. It returns nil when nothing changes.
func (r *Router) ForMessage(message string) *Change {
	if r.pinned {
		return nil
	}
	level, why := judge(message)
	if r.raised > level {
		level, why = r.raised, TwoFails
	}
	return r.move(level, why)
}

// Checked tells the router whether the work passed its checks.
func (r *Router) Checked(passed bool) *Change {
	if passed {
		wasRaised := r.raised > Light
		r.fails, r.raised = 0, Light
		if r.pinned || !wasRaised {
			return nil
		}
		return r.move(Everyday, Passed)
	}
	r.fails++
	if r.fails < 2 || r.pinned {
		return nil
	}
	r.fails = 0
	highest := Heavy
	if r.top {
		highest = Top
	}
	r.raised = min(r.level+1, highest)
	return r.move(r.raised, TwoFails)
}

// Pin keeps one model until Unpin.
func (r *Router) Pin(model string) *Change {
	r.pinned = true
	return r.set(model, YouChose)
}

// Unpin lets the router choose again.
func (r *Router) Unpin() *Change {
	r.pinned, r.raised, r.fails, r.level = false, Light, 0, Everyday
	return r.set(r.models[Everyday], AutoAgain)
}

func (r *Router) move(level int, why string) *Change {
	r.level = level
	return r.set(r.models[level], why)
}

func (r *Router) set(model, why string) *Change {
	if model == r.current {
		return nil
	}
	change := &Change{At: time.Now(), From: r.current, To: model, Why: why}
	r.current = model
	return change
}

var (
	hardWords = []string{
		"architecture", "security", "vulnerab", "threat model",
		"معمارية", "ثغرة", "ثغرات", "أمان", "الأمن",
	}
	smallWords = []string{
		"summari", "summary", "translat", "typo", "spelling", "proofread",
		"لخص", "لخّص", "ملخص", "ترجم", "إملائي", "املائي",
	}
)

// judge guesses how big a job is from its words.
func judge(message string) (level int, why string) {
	lower := strings.ToLower(message)
	has := func(word string) bool { return strings.Contains(lower, word) }
	switch {
	case slices.ContainsFunc(hardWords, has):
		return Heavy, HardJob
	case utf8.RuneCountInString(message) < 300 && slices.ContainsFunc(smallWords, has):
		return Light, SmallJob
	}
	return Everyday, EverydayJob
}
