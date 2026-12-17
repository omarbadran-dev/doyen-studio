//go:build linux || darwin

package main

import (
	"os"
	"path/filepath"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/pty"
)

func startPTY(program string, args []string, dir string, env []string, cols, rows int) (terminalProcess, error) {
	return pty.Start(program, args, dir, env, cols, rows)
}

// shellSpec is the person's own shell, started as a login shell so their
// PATH and settings are the ones they see in any terminal window.
func shellSpec() toolSpec {
	shell := os.Getenv("SHELL")
	if !filepath.IsAbs(shell) {
		shell = "/bin/sh"
	}
	return toolSpec{id: "shell", name: filepath.Base(shell), program: shell, args: []string{"-l"}}
}
