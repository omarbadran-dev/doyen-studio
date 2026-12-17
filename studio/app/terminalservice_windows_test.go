package main

import (
	"bytes"
	"encoding/base64"
	"os"
	"sync"
	"testing"
)

// A real terminal: start PowerShell, type into it, read the answer, end it.
func TestSessionRunsWhatIsTyped(t *testing.T) {
	var mu sync.Mutex
	var printed bytes.Buffer
	// Not t.TempDir: Windows keeps the folder busy for a moment after the shell ends.
	dir, err := os.MkdirTemp("", "studio-test-")
	must(t, err)
	t.Cleanup(func() { os.RemoveAll(dir) })
	service := &TerminalService{
		projects: &ProjectService{dir: dir},
		emit: func(_ string, data any) {
			if piece, ok := data.(Output); ok {
				text, _ := base64.StdEncoding.DecodeString(piece.Data)
				mu.Lock()
				defer mu.Unlock()
				printed.Write(text)
			}
		},
	}
	session, err := service.Start("shell", 100, 30)
	must(t, err)
	defer service.ServiceShutdown()

	// The word is built from two halves, so only the output can match it, not the typing.
	must(t, service.Write(session.ID, "echo ('studio-' + 'works')\r"))
	waitFor(t, "the shell's answer", func() bool {
		mu.Lock()
		defer mu.Unlock()
		return bytes.Contains(printed.Bytes(), []byte("studio-works"))
	})
	history, err := service.History(session.ID)
	must(t, err)
	if history.End == 0 {
		t.Error("History is empty")
	}

	must(t, service.Resize(session.ID, 120, 40))
	must(t, service.Write(session.ID, "exit\r"))
	waitFor(t, "the session to end", func() bool { return !service.Sessions()[0].Running })

	must(t, service.Stop(session.ID))
	if left := service.Sessions(); len(left) != 0 {
		t.Errorf("Sessions() after Stop = %+v", left)
	}
}
