// Package execx runs helper programs such as git, without a console window
// flashing up on Windows.
package execx

import (
	"context"
	"os/exec"
)

// Command is exec.CommandContext with the window hidden.
func Command(ctx context.Context, name string, args ...string) *exec.Cmd {
	cmd := exec.CommandContext(ctx, name, args...)
	hide(cmd)
	return cmd
}
