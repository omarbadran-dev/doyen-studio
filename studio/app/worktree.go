package main

import (
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// A chat that starts while another chat is open on the same project works in
// a Git worktree of its own: a second folder on a branch of its own, so two
// AIs never write over each other's files. The first chat works in the
// project's own folder, as before.

// worktreeBranchPrefix starts the name of every branch Studio makes for a chat.
const worktreeBranchPrefix = "doyen/"

// git runs git in dir and returns what it printed.
func git(dir string, args ...string) (string, error) {
	cmd := exec.Command("git", append([]string{"-C", dir}, args...)...)
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")
	out, err := cmd.CombinedOutput()
	text := strings.TrimSpace(string(out))
	if err != nil && text != "" {
		err = errors.New(text)
	}
	return text, err
}

// canBranch reports whether dir is a Git repository with at least one commit.
func canBranch(dir string) bool {
	_, err := git(dir, "rev-parse", "--verify", "--quiet", "HEAD")
	return err == nil
}

// addWorktree makes a worktree of the project in dir for the chat id, under
// home, and returns its folder and branch.
func addWorktree(home, dir, id string, now time.Time) (folder, branch string, err error) {
	sum := sha1.Sum([]byte(filepath.Clean(dir)))
	name := id + "-" + now.Format("20060102-150405")
	folder = filepath.Join(home, "worktrees", hex.EncodeToString(sum[:6]), name)
	branch = worktreeBranchPrefix + name
	if err := os.MkdirAll(filepath.Dir(folder), 0o755); err != nil {
		return "", "", err
	}
	if _, err := git(dir, "worktree", "add", "-b", branch, folder, "HEAD"); err != nil {
		return "", "", err
	}
	return folder, branch, nil
}

// removeWorktree takes away a chat's worktree and its branch, but only when
// nothing was done there: no changed files and no commits of its own.
// It reports whether it removed them.
func removeWorktree(dir, folder, branch string) bool {
	if status, err := git(folder, "status", "--porcelain"); err != nil || status != "" {
		return false
	}
	if ahead, err := git(dir, "rev-list", "--count", "HEAD.."+branch); err != nil || ahead != "0" {
		return false
	}
	if _, err := git(dir, "worktree", "remove", folder); err != nil {
		return false
	}
	_, _ = git(dir, "branch", "-D", branch)
	return true
}
