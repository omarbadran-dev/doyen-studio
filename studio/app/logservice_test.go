package main

import (
	"fmt"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestTheProblemLogKeepsNoKeysOrClientFolders(t *testing.T) {
	cases := map[string]string{
		"Anthropic did not accept sk-ant-api03-abcdefghijklmnop":                          "Anthropic did not accept [hidden]",
		"open /home/sam/Clients/Sample Salon/site/index.html: denied":                     "open …/index.html: denied",
		`open C:\Users\sam\Clients\sample\brief.md: denied`:                               "open …/brief.md: denied",
		"GET https://api.example.com/v1?key=abc123&x=1 failed":                            "GET https://api.example.com/v1?key=[hidden]&x=1 failed",
		"see https://example.com/a/b then /home/sam/x y/z.md":                             "see https://example.com/a/b then …/z.md",
		"mail sam@example.com bounced":                                                    "mail [e-mail] bounced",
		"token ghp_ABCDEFGHIJKLMNOP1234 refused":                                          "token [hidden] refused",
		"مش قادر أكتب \u2068/home/sam/Clients/sample/report.md\u2069: \u2068denied\u2069": "مش قادر أكتب \u2068…/report.md\u2069: \u2068denied\u2069",
	}
	for in, want := range cases {
		if got := scrub(in); got != want {
			t.Errorf("scrub(%q) = %q, want %q", in, got, want)
		}
	}
	if got := scrub(strings.Repeat("ا", 900)); len([]rune(got)) != logWidth+1 {
		t.Errorf("a long problem was not cut: %d", len([]rune(got)))
	}
}

func TestTheProblemLogKeepsTheNewestAndCanBeCleared(t *testing.T) {
	at := time.Date(2026, 12, 15, 1, 0, 0, 0, time.UTC)
	s := &LogService{file: filepath.Join(t.TempDir(), "home", logName), now: func() time.Time { return at }}
	if !strings.Contains(s.Text(), "0 problems") {
		t.Fatalf("empty log: %q", s.Text())
	}
	for i := range logLines + 5 {
		must(t, s.Record(fmt.Sprintf("problem %d", i)))
	}
	text := s.Text()
	if !strings.Contains(text, fmt.Sprintf("%d problems", logLines)) || strings.Contains(text, "problem 4\n") || !strings.Contains(text, fmt.Sprintf("problem %d\n", logLines+4)) {
		t.Fatalf("log did not keep the newest %d:\n%s", logLines, text[:200])
	}
	if !strings.HasPrefix(text, "Doyen Studio "+version) {
		t.Fatalf("no header: %q", text[:60])
	}
	must(t, s.Clear())
	must(t, s.Clear())
	if !strings.Contains(s.Text(), "0 problems") {
		t.Fatal("clear left lines")
	}
}
