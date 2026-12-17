// Package lang picks the language of the messages Go sends to the interface.
// The interface keeps its own texts; this covers errors and the notes written
// into new projects.
package lang

import (
	"regexp"
	"sync/atomic"
)

var english atomic.Bool

// Set chooses the language: "en" for English, anything else for Arabic.
func Set(code string) { english.Store(code == "en") }

// English reports whether messages are in English now.
func English() bool { return english.Load() }

// T returns the message in the current language.
func T(ar, en string) string {
	if english.Load() {
		return en
	}
	return ar
}

// verb finds a fmt verb that prints text: %s, %q, %v, %w, %d and the like.
var verb = regexp.MustCompile(`%[-+# 0]*[0-9]*(?:\.[0-9]+)?[sqvwdx]`)

// F is T for a fmt format. In Arabic each value is put inside Unicode isolates,
// so a path, a link or an English name keeps its own order in the sentence
// instead of having its slashes and dots moved by the Arabic around it.
func F(ar, en string) string {
	if english.Load() {
		return en
	}
	return verb.ReplaceAllString(ar, "⁨$0⁩")
}

// Isolate keeps a value in its own order when it is joined onto an Arabic
// message by hand. English is left as it is.
func Isolate(text string) string {
	if english.Load() || text == "" {
		return text
	}
	return "⁨" + text + "⁩"
}
