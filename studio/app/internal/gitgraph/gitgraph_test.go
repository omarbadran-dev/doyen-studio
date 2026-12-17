package gitgraph

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"testing"
)

// A branch is made, both sides move on, and it is merged back.
func TestReadShowsABranchAndItsMerge(t *testing.T) {
	if _, err := exec.LookPath("git"); err != nil {
		t.Skip("git is not installed")
	}
	dir := t.TempDir()
	run := func(args ...string) {
		t.Helper()
		cmd := exec.Command("git", append([]string{"-C", dir}, args...)...)
		cmd.Env = append(os.Environ(),
			"GIT_AUTHOR_NAME=Tester", "GIT_AUTHOR_EMAIL=tester@example.com",
			"GIT_COMMITTER_NAME=Tester", "GIT_COMMITTER_EMAIL=tester@example.com",
			"GIT_CONFIG_NOSYSTEM=1", "GIT_CONFIG_GLOBAL="+filepath.Join(dir, "no-config"))
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v\n%s", args, err, out)
		}
	}
	commit := func(subject string) { run("commit", "--allow-empty", "-m", subject) }

	run("init", "--initial-branch=main")
	commit("start")
	run("switch", "-c", "feature")
	commit("on the branch | with a pipe")
	run("switch", "main")
	commit("on main")
	run("merge", "--no-ff", "feature", "-m", "merge feature")
	run("tag", "v1")

	graph, err := Read(context.Background(), dir, 100)
	if err != nil {
		t.Fatal(err)
	}
	if !graph.Found || graph.Head != "main" || graph.More || len(graph.Commits) != 4 {
		t.Fatalf("got head %q, more %v and %d commits", graph.Head, graph.More, len(graph.Commits))
	}
	merge := graph.Commits[0]
	if merge.Subject != "merge feature" || len(merge.Parents) != 2 {
		t.Errorf("newest commit: %+v", merge)
	}
	if !slices.Contains(merge.Refs, "main") || !slices.Contains(merge.Refs, "tag: v1") {
		t.Errorf("refs of the merge: %v", merge.Refs)
	}
	if merge.Author != "Tester" || merge.Time == "" {
		t.Errorf("author and time: %+v", merge)
	}
	if !slices.ContainsFunc(graph.Commits, func(c Commit) bool { return c.Subject == "on the branch | with a pipe" }) {
		t.Error("the commit on the branch is missing")
	}

	short, err := Read(context.Background(), dir, 2)
	if err != nil {
		t.Fatal(err)
	}
	if len(short.Commits) != 2 || !short.More {
		t.Errorf("with a limit of 2: %d commits, more %v", len(short.Commits), short.More)
	}
}

func TestReadOfAnEmptyRepositoryHasNoCommits(t *testing.T) {
	if _, err := exec.LookPath("git"); err != nil {
		t.Skip("git is not installed")
	}
	dir := t.TempDir()
	if out, err := exec.Command("git", "-C", dir, "init").CombinedOutput(); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
	graph, err := Read(context.Background(), dir, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(graph.Commits) != 0 {
		t.Errorf("got %d commits", len(graph.Commits))
	}
}

func TestRepositoryPrefersTheSiteAndNeverClimbsAbove(t *testing.T) {
	outer := t.TempDir()
	mkdir := func(parts ...string) {
		t.Helper()
		if err := os.MkdirAll(filepath.Join(parts...), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	project := filepath.Join(outer, "client")
	mkdir(outer, ".git") // a repository around the project is not the project's
	mkdir(project, "site")

	if dir, ok := Repository(project); ok {
		t.Errorf("found %s above the project", dir)
	}
	mkdir(project, ".git")
	if dir, _ := Repository(project); dir != project {
		t.Errorf("got %s, want the project", dir)
	}
	mkdir(project, "site", ".git")
	if dir, _ := Repository(project); dir != filepath.Join(project, "site") {
		t.Errorf("got %s, want the site", dir)
	}
}
