package gitgraph

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// Git underneath: on a computer whose copy of the project has a repository
// with a remote, Studio commits the work there and pushes it when the person
// says so. A copy without one never sees Git.

// Saved is where the work stands against the remote.
type Saved struct {
	On      bool   `json:"on"`      // the copy has a repository with an origin
	Remote  string `json:"remote"`  // the origin's address
	Branch  string `json:"branch"`  // the branch checked out
	Changes int    `json:"changes"` // files changed since the last commit
	Ahead   int    `json:"ahead"`   // commits not on the remote yet
}

// ErrBehind is a push the remote turned away because someone else pushed
// work that does not fit with this computer's.
var ErrBehind = errors.New("the remote has other work that clashes with this computer's")

// State reads where the repository in dir stands.
func State(ctx context.Context, dir string) (Saved, error) {
	remote, err := git(ctx, dir, "remote", "get-url", "origin")
	if err != nil {
		return Saved{}, nil // no repository, or no origin: Git stays out of sight
	}
	s := Saved{On: true, Remote: strings.TrimSpace(remote)}
	if head, err := git(ctx, dir, "symbolic-ref", "--quiet", "--short", "HEAD"); err == nil {
		s.Branch = strings.TrimSpace(head)
	}
	status, err := git(ctx, dir, "status", "--porcelain", "--untracked-files=all")
	if err != nil {
		return s, err
	}
	for line := range strings.Lines(status) {
		if strings.TrimSpace(line) != "" {
			s.Changes++
		}
	}
	// Commits on no remote branch: right for a new branch as for one behind.
	if out, err := git(ctx, dir, "rev-list", "--count", "HEAD", "--not", "--remotes=origin"); err == nil {
		s.Ahead, _ = strconv.Atoi(strings.TrimSpace(out))
	}
	return s, nil
}

// Record records the work in paths, or all of it when paths is nil, as
// author (a name), with message. It says false when there was nothing to
// record. Paths outside the repository are left out.
func Record(ctx context.Context, dir string, paths []string, author, message string) (bool, error) {
	args := []string{"add", "--all", "--"}
	if paths == nil {
		args = append(args, ".")
	} else {
		inside := []string{}
		for _, p := range paths {
			if p != "" && !strings.HasPrefix(p, "..") && !filepath.IsAbs(p) {
				inside = append(inside, filepath.ToSlash(p))
			}
		}
		// A path that is gone is recorded only if Git had it; Git refuses
		// one it never knew.
		tracked := map[string]bool{}
		if len(inside) > 0 {
			out, err := git(ctx, dir, append([]string{"ls-files", "-z", "--"}, inside...)...)
			if err != nil {
				return false, err
			}
			for _, name := range strings.Split(out, "\x00") {
				tracked[name] = true
			}
		}
		kept := 0
		for _, p := range inside {
			if _, err := os.Lstat(filepath.Join(dir, filepath.FromSlash(p))); err == nil || tracked[p] {
				args = append(args, p)
				kept++
			}
		}
		if kept == 0 {
			return false, nil
		}
	}
	if _, err := git(ctx, dir, args...); err != nil {
		return false, err
	}
	if _, err := git(ctx, dir, "diff", "--cached", "--quiet"); err == nil {
		return false, nil // nothing staged
	}
	commit := []string{"commit", "--quiet", "--no-verify", "-m", message}
	if author != "" {
		commit = append(commit, "--author", author+" <studio@doyen.invalid>")
	}
	_, err := writeGit(ctx, dir, commit...)
	return err == nil, err
}

// Push sends the commits to origin. When someone else pushed first, it puts
// this computer's commits on top of theirs and tries once more; when they
// clash, it leaves everything as it was and returns ErrBehind.
func Push(ctx context.Context, dir string) error {
	state, err := State(ctx, dir)
	if err != nil {
		return err
	}
	if !state.On || state.Branch == "" {
		return errors.New("this copy has no branch to push")
	}
	if _, err := writeGit(ctx, dir, "push", "--quiet", "-u", "origin", "HEAD"); err == nil {
		return nil
	}
	if _, err := writeGit(ctx, dir, "pull", "--quiet", "--rebase", "--autostash", "origin", state.Branch); err != nil {
		_, _ = writeGit(ctx, dir, "rebase", "--abort")
		return ErrBehind
	}
	_, err = writeGit(ctx, dir, "push", "--quiet", "-u", "origin", "HEAD")
	return err
}

// Adopt puts a copy that came without Git on the remote at url: it fetches
// the history and points the branch at it, changing no file, so what differs
// shows as work to commit.
func Adopt(ctx context.Context, dir, url string) error {
	if _, err := os.Stat(filepath.Join(dir, ".git")); err == nil {
		return errors.New("this copy already has Git")
	}
	steps := [][]string{{"init", "--quiet"}, {"remote", "add", "origin", url}, {"fetch", "--quiet", "origin"}}
	for _, step := range steps {
		if _, err := writeGit(ctx, dir, step...); err != nil {
			_ = os.RemoveAll(filepath.Join(dir, ".git"))
			return err
		}
	}
	branch := "main"
	if out, err := git(ctx, dir, "ls-remote", "--symref", "origin", "HEAD"); err == nil {
		for line := range strings.Lines(out) {
			if rest, ok := strings.CutPrefix(line, "ref: refs/heads/"); ok {
				branch = strings.Fields(rest)[0]
			}
		}
	}
	for _, step := range [][]string{
		{"symbolic-ref", "HEAD", "refs/heads/" + branch},
		{"reset", "--quiet", "origin/" + branch},
		{"branch", "--quiet", "--set-upstream-to", "origin/" + branch},
	} {
		if _, err := writeGit(ctx, dir, step...); err != nil {
			_ = os.RemoveAll(filepath.Join(dir, ".git"))
			return err
		}
	}
	return nil
}

// writeGit runs a Git command that changes the repository, with a name to
// commit under when the computer has none set.
func writeGit(ctx context.Context, dir string, args ...string) (string, error) {
	if name, _ := git(ctx, dir, "config", "user.name"); strings.TrimSpace(name) == "" {
		args = append([]string{"-c", "user.name=Doyen Studio", "-c", "user.email=studio@doyen.invalid"}, args...)
	}
	return git(ctx, dir, args...)
}
