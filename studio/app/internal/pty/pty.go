//go:build linux || darwin

// Package pty runs a program in a real terminal on Linux and macOS, so it
// behaves exactly as it does in its own terminal window. Windows has its own
// pseudo console in the main package.
package pty

import (
	"errors"
	"io"
	"os"
	"os/exec"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"golang.org/x/sys/unix"
)

// Process is a program running in a terminal.
type Process struct {
	cmd    *exec.Cmd
	master *os.File

	mu     sync.Mutex
	closed bool
	ended  atomic.Bool // the program has ended and Wait has its exit code
}

// Start runs program with args in dir, with env, in a new terminal of the given size.
func Start(program string, args []string, dir string, env []string, cols, rows int) (*Process, error) {
	master, name, err := open()
	if err != nil {
		return nil, err
	}
	if err := setSize(master, cols, rows); err != nil {
		master.Close()
		return nil, err
	}
	slave, err := os.OpenFile(name, os.O_RDWR|syscall.O_NOCTTY, 0)
	if err != nil {
		master.Close()
		return nil, err
	}
	defer slave.Close() // the program keeps its own copies

	cmd := exec.Command(program, args...)
	cmd.Dir = dir
	cmd.Env = env
	cmd.Stdin, cmd.Stdout, cmd.Stderr = slave, slave, slave
	// A new session with this terminal as its controlling terminal, so Ctrl+C,
	// job control and full-screen programs work as they do anywhere else.
	cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true, Setctty: true, Ctty: 0}
	if err := cmd.Start(); err != nil {
		master.Close()
		return nil, err
	}
	return &Process{cmd: cmd, master: master}, nil
}

func setSize(f *os.File, cols, rows int) error {
	return unix.IoctlSetWinsize(int(f.Fd()), unix.TIOCSWINSZ, &unix.Winsize{Col: uint16(cols), Row: uint16(rows)})
}

// Read returns what the program prints. Once the program and everything it
// started have ended, it returns io.EOF.
func (p *Process) Read(b []byte) (int, error) {
	n, err := p.master.Read(b)
	// Linux reports the far end closing as an input/output error.
	if err != nil && (errors.Is(err, syscall.EIO) || errors.Is(err, os.ErrClosed)) {
		err = io.EOF
	}
	return n, err
}

func (p *Process) Write(b []byte) (int, error) { return p.master.Write(b) }

// Resize tells the program its terminal has a new size.
func (p *Process) Resize(cols, rows int) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.closed {
		return nil
	}
	return setSize(p.master, cols, rows)
}

// Wait blocks until the program ends and returns its exit code. Call it once.
func (p *Process) Wait() int {
	err := p.cmd.Wait()
	p.ended.Store(true)
	var exit *exec.ExitError
	switch {
	case err == nil:
		return 0
	case errors.As(err, &exit):
		return exit.ExitCode()
	}
	return -1
}

// Close ends the program, and whatever it started in its terminal, together
// with the terminal. Safe to call twice.
func (p *Process) Close() error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.closed {
		return nil
	}
	p.closed = true
	// The program leads its own session, so its process group has its id.
	// Hanging up is what a terminal window does when it closes.
	if !p.ended.Load() {
		group := -p.cmd.Process.Pid
		_ = syscall.Kill(group, syscall.SIGHUP)
		// A program that ignores the hang-up is stopped for good a little later,
		// so nothing is left running after its terminal is gone.
		time.AfterFunc(3*time.Second, func() {
			if !p.ended.Load() {
				_ = syscall.Kill(group, syscall.SIGKILL)
			}
		})
	}
	return p.master.Close()
}
