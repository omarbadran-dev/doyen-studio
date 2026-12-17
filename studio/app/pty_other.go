//go:build !windows && !linux && !darwin

package main

import (
	"errors"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// startPTY is written for Windows, Linux and macOS.
func startPTY(program string, args []string, dir string, env []string, cols, rows int) (terminalProcess, error) {
	return nil, errors.New(lang.T("الترمنال مش شغال على النظام ده", "Terminals do not work on this system"))
}

func shellSpec() toolSpec { return toolSpec{id: "shell", name: "Shell", program: "sh"} }
