//go:build linux || darwin

package pty

import (
	"bytes"
	"io"
	"os"
	"strings"
	"testing"
	"time"
)

// read collects what the terminal prints until want appears or time runs out.
func read(t *testing.T, p *Process, out *bytes.Buffer, want string) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	buf := make([]byte, 4096)
	for !strings.Contains(out.String(), want) {
		if time.Now().After(deadline) {
			t.Fatalf("waited for %q, the terminal printed %q", want, out.String())
		}
		n, err := p.Read(buf)
		out.Write(buf[:n])
		if err == io.EOF {
			break
		}
	}
	if !strings.Contains(out.String(), want) {
		t.Fatalf("want %q, the terminal printed %q", want, out.String())
	}
}

func TestShellRunsWhatIsTyped(t *testing.T) {
	p, err := Start("/bin/sh", nil, t.TempDir(), append(os.Environ(), "PS1=$ "), 100, 30)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	// Built from two halves, so only the output can match it, not the typing.
	if _, err := p.Write([]byte("echo studio-$((40+2)); [ -t 0 ] && echo is-a-terminal\r")); err != nil {
		t.Fatal(err)
	}
	read(t, p, &out, "studio-42")
	read(t, p, &out, "is-a-terminal")

	if err := p.Resize(132, 40); err != nil {
		t.Fatal(err)
	}
	out.Reset()
	p.Write([]byte("stty size\r"))
	read(t, p, &out, "40 132")

	p.Write([]byte("exit 3\r"))
	if code := p.Wait(); code != 3 {
		t.Errorf("exit code %d, want 3", code)
	}
	if err := p.Close(); err != nil {
		t.Error(err)
	}
	if err := p.Close(); err != nil {
		t.Errorf("a second Close: %v", err)
	}
}

func TestCloseEndsTheProgram(t *testing.T) {
	p, err := Start("/bin/sh", []string{"-c", "sleep 60"}, t.TempDir(), os.Environ(), 80, 24)
	if err != nil {
		t.Fatal(err)
	}
	done := make(chan int)
	go func() { done <- p.Wait() }()
	p.Close()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("the program kept running after Close")
	}
}

func TestStartFailsForAMissingProgram(t *testing.T) {
	if _, err := Start("/no/such/program", nil, t.TempDir(), nil, 80, 24); err == nil {
		t.Fatal("no error")
	}
}
