package main

import (
	"slices"
	"strings"
)

// keptSettings are Claude Code settings a person sets for themselves. They stay
// even when the rest of Claude's variables are dropped.
var keptSettings = []string{
	"CLAUDE_CONFIG_DIR",
	"CLAUDE_CODE_GIT_BASH_PATH",
	"CLAUDE_CODE_USE_BEDROCK",
	"CLAUDE_CODE_USE_VERTEX",
}

// sessionEnv is the environment a tool starts with: Studio's own, minus what an
// agent session left in it. If Studio was started from inside Claude Code, the
// tools it opens must not think they are part of that session, or they would
// not use the user's own login. Otherwise nothing of the user's is touched.
func sessionEnv(environ []string) []string {
	name := func(variable string) string {
		n, _, _ := strings.Cut(variable, "=")
		return strings.ToUpper(n) // Windows ignores case
	}
	has := func(prefix string) bool {
		return slices.ContainsFunc(environ, func(v string) bool { return strings.HasPrefix(name(v), prefix) })
	}
	nested := has("CLAUDECODE")
	hosted := nested && has("CLAUDE_CODE_HOST_") // a desktop app runs that session

	env := slices.DeleteFunc(slices.Clone(environ), func(v string) bool {
		n := name(v)
		switch {
		case !nested || slices.Contains(keptSettings, n):
			return false
		case n == "CLAUDECODE" || n == "AI_AGENT" || strings.HasPrefix(n, "CLAUDE_"):
			return true
		}
		return hosted && n == "ANTHROPIC_BASE_URL" // the app's own relay
	})
	return append(env, "TERM=xterm-256color", "COLORTERM=truecolor")
}

// withUTF8Locale gives a terminal's shell a UTF-8 locale when Studio has none,
// as on macOS where an app opened from the Dock or Finder gets no LANG. Without
// it bash prints every Arabic letter as M-… escapes (#227). A locale the person
// set for themselves, even a non-UTF-8 one, is left as it is.
func withUTF8Locale(environ []string, goos string) []string {
	if goos == "windows" {
		return environ
	}
	for _, v := range environ {
		n, value, _ := strings.Cut(v, "=")
		if (n == "LANG" || n == "LC_ALL" || n == "LC_CTYPE") && value != "" {
			return environ
		}
	}
	return append(environ, "LANG=en_US.UTF-8")
}
