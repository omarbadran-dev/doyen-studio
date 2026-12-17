package main

import (
	"testing"
	"time"
)

func TestStartRefusesUnknownTools(t *testing.T) {
	service := &TerminalService{projects: &ProjectService{dir: t.TempDir()}, emit: func(string, any) {}}
	if _, err := service.Start("cmd.exe /c calc", 80, 24); err == nil {
		t.Error("Start accepted a command line")
	}
}

func waitFor(t *testing.T, what string, done func() bool) {
	t.Helper()
	for deadline := time.Now().Add(30 * time.Second); !done(); time.Sleep(100 * time.Millisecond) {
		if time.Now().After(deadline) {
			t.Fatalf("timed out waiting for %s", what)
		}
	}
}
