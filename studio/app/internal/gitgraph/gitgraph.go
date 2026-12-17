// Package gitgraph reads a project's Git history, for the merge tree. It only
// reads: nothing here changes the repository.
package gitgraph

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// Commit is one commit and the commits it grew from.
type Commit struct {
	Hash    string   `json:"hash"`
	Parents []string `json:"parents"`
	Author  string   `json:"author"`
	Time    string   `json:"time"` // RFC 3339
	Subject string   `json:"subject"`
	Refs    []string `json:"refs"` // branches and tags that point here
}

// Graph is the history, newest first, with children before their parents.
type Graph struct {
	Found   bool     `json:"found"`   // false when the project has no Git repository
	Folder  string   `json:"folder"`  // the repository inside the project; "." is the project
	Folders []string `json:"folders"` // every repository the project has, to switch between
	Head    string   `json:"head"`    // the branch checked out now; empty when none is
	Commits []Commit `json:"commits"`
	More    bool     `json:"more"` // older commits were left out
}

// Repository returns the Git repository of a project: its site folder if that
// has one of its own, otherwise the project folder. It never looks above it.
func Repository(project string) (string, bool) {
	for _, dir := range []string{filepath.Join(project, "site"), project} {
		if _, err := os.Stat(filepath.Join(dir, ".git")); err == nil {
			return dir, true
		}
	}
	return "", false
}

// Repositories lists the project's repositories as folders inside it: "site"
// and "." (the project itself), in Repository's order.
func Repositories(project string) []string {
	folders := []string{}
	for _, folder := range []string{"site", "."} {
		if _, err := os.Stat(filepath.Join(project, folder, ".git")); err == nil {
			folders = append(folders, folder)
		}
	}
	return folders
}

// Read returns up to limit commits of the repository in dir.
func Read(ctx context.Context, dir string, limit int) (Graph, error) {
	graph := Graph{Found: true, Commits: []Commit{}}
	if head, err := git(ctx, dir, "symbolic-ref", "--quiet", "--short", "HEAD"); err == nil {
		graph.Head = strings.TrimSpace(head)
	}
	// A repository with no commits yet has no history to show.
	if first, err := git(ctx, dir, "rev-list", "--all", "--max-count=1"); err != nil || strings.TrimSpace(first) == "" {
		return graph, err
	}
	out, err := git(ctx, dir, "log", "--exclude=refs/stash", "--all", "--topo-order",
		"--no-show-signature", "--decorate=short", "--max-count="+strconv.Itoa(limit+1),
		"--pretty=format:%x1e%H%x1f%P%x1f%an%x1f%aI%x1f%D%x1f%s")
	if err != nil {
		return graph, err
	}
	graph.Commits = parse(out)
	if len(graph.Commits) > limit {
		graph.Commits, graph.More = graph.Commits[:limit], true
	}
	return graph, nil
}

// parse reads the records written by the log format above.
func parse(out string) []Commit {
	commits := []Commit{}
	for record := range strings.SplitSeq(out, "\x1e") {
		fields := strings.Split(strings.TrimRight(record, "\r\n"), "\x1f")
		if len(fields) != 6 {
			continue
		}
		commits = append(commits, Commit{
			Hash:    fields[0],
			Parents: strings.Fields(fields[1]),
			Author:  fields[2],
			Time:    fields[3],
			Refs:    refs(fields[4]),
			Subject: fields[5],
		})
	}
	return commits
}

// refs turns Git's decoration ("HEAD -> main, tag: v1, origin/HEAD") into names.
func refs(decoration string) []string {
	names := []string{}
	for name := range strings.SplitSeq(decoration, ", ") {
		name = strings.TrimPrefix(name, "HEAD -> ")
		if name == "" || name == "HEAD" || strings.HasSuffix(name, "/HEAD") {
			continue
		}
		names = append(names, name)
	}
	return names
}

// git runs one read-only Git command. The -c options keep a repository's own
// settings from starting other programs.
func git(ctx context.Context, dir string, args ...string) (string, error) {
	cmd := execx.Command(ctx, "git", append([]string{
		"-C", dir, "--no-pager",
		"-c", "core.fsmonitor=false",
		"-c", "log.showSignature=false",
		"-c", "core.quotepath=false",
	}, args...)...)
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	if err := cmd.Run(); err != nil {
		if errors.Is(err, exec.ErrNotFound) {
			return "", errors.New(lang.T("Git مش متسطب على الجهاز ده", "Git is not installed on this computer"))
		}
		return "", fmt.Errorf("git %s: %s: %w", args[0], strings.TrimSpace(stderr.String()), err)
	}
	return stdout.String(), nil
}
