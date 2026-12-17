//go:build !windows

package execx

import (
	"os/exec"
	"syscall"
)

// prepare gives the program a process group of its own.
func prepare(cmd *exec.Cmd) {
	if cmd.SysProcAttr == nil {
		cmd.SysProcAttr = &syscall.SysProcAttr{}
	}
	cmd.SysProcAttr.Setpgid = true
}

// tree returns how to end the program's whole group.
func tree(cmd *exec.Cmd) (kill func()) {
	group := -cmd.Process.Pid
	return func() { syscall.Kill(group, syscall.SIGKILL) }
}
