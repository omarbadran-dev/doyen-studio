package main

import (
	"slices"
	"testing"
)

func TestSessionEnvDropsAnAgentSessionsVariables(t *testing.T) {
	got := sessionEnv([]string{
		"PATH=C:\\tools",
		"CLAUDECODE=1",
		"CLAUDE_CODE_CHILD_SESSION=1",
		"CLAUDE_CODE_HOST_SESSION_ID=abc",
		"claude_pid=7",
		"AI_AGENT=claude",
		"ANTHROPIC_BASE_URL=http://relay",
		"ANTHROPIC_API_KEY=the-users-own",
		"CLAUDE_CONFIG_DIR=C:\\config",
	})
	want := []string{
		"PATH=C:\\tools",
		"ANTHROPIC_API_KEY=the-users-own",
		"CLAUDE_CONFIG_DIR=C:\\config",
		"TERM=xterm-256color",
		"COLORTERM=truecolor",
	}
	if !slices.Equal(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestSessionEnvKeepsTheUsersOwnSettings(t *testing.T) {
	mine := []string{"CLAUDE_CODE_MAX_OUTPUT_TOKENS=9000", "ANTHROPIC_BASE_URL=https://my.proxy"}
	got := sessionEnv(mine)
	want := append(slices.Clone(mine), "TERM=xterm-256color", "COLORTERM=truecolor")
	if !slices.Equal(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestWithUTF8LocaleFillsAMissingLocale(t *testing.T) {
	got := withUTF8Locale([]string{"PATH=/usr/bin"}, "darwin")
	if !slices.Contains(got, "LANG=en_US.UTF-8") {
		t.Fatalf("got %q, want a UTF-8 LANG", got)
	}
}

func TestWithUTF8LocaleKeepsTheUsersOwnLocale(t *testing.T) {
	for _, mine := range [][]string{{"LANG=ar_EG.UTF-8"}, {"LC_ALL=C"}, {"LC_CTYPE=UTF-8"}} {
		got := withUTF8Locale(slices.Clone(mine), "linux")
		if !slices.Equal(got, mine) {
			t.Fatalf("got %q, want %q untouched", got, mine)
		}
	}
	if got := withUTF8Locale([]string{"PATH=C:\\tools"}, "windows"); len(got) != 1 {
		t.Fatalf("got %q, want Windows untouched", got)
	}
}
