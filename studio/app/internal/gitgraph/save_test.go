package gitgraph

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func run(t *testing.T, dir string, args ...string) string {
	t.Helper()
	cmd := exec.Command("git", append([]string{"-C", dir, "-c", "user.name=T", "-c", "user.email=t@x"}, args...)...)
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("git %v: %s", args, out)
	}
	return strings.TrimSpace(string(out))
}

func write(t *testing.T, path, text string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
}

// TestWorkGoesUpOnlyWhereThereIsARemote: a copy with a remote records the
// work, pushes it, and adopts the remote in a copy that came without Git; a
// copy with no repository shows nothing.
func TestWorkGoesUpOnlyWhereThereIsARemote(t *testing.T) {
	ctx := context.Background()
	if s, _ := State(ctx, t.TempDir()); s.On {
		t.Fatal("a folder without Git showed Git")
	}
	remote := filepath.Join(t.TempDir(), "site.git")
	run(t, t.TempDir(), "init", "--quiet", "--bare", "-b", "main", remote)
	omar := t.TempDir()
	run(t, omar, "init", "--quiet", "-b", "main")
	run(t, omar, "remote", "add", "origin", remote)
	write(t, filepath.Join(omar, "index.html"), "<h1>Nour</h1>\n")
	if ok, err := Record(ctx, omar, nil, "", "First"); err != nil || !ok {
		t.Fatal(ok, err)
	}
	s, err := State(ctx, omar)
	if err != nil || !s.On || s.Changes != 0 || s.Ahead != 1 || s.Branch != "main" {
		t.Fatalf("%+v %v", s, err)
	}
	if err := Push(ctx, omar); err != nil {
		t.Fatal(err)
	}
	if s, _ := State(ctx, omar); s.Ahead != 0 {
		t.Fatalf("still ahead after pushing: %+v", s)
	}

	// Sara's work, synced in: recorded under her name, the rest left alone.
	write(t, filepath.Join(omar, "about.html"), "Sara's page\n")
	write(t, filepath.Join(omar, "draft.md"), "Omar's, not done\n")
	if ok, err := Record(ctx, omar, []string{"about.html", "../outside.md", "never-there.md"}, "Sara", "From Sara"); err != nil || !ok {
		t.Fatal(ok, err)
	}
	if who := run(t, omar, "log", "-1", "--format=%an %s"); who != "Sara From Sara" {
		t.Errorf("last commit: %q", who)
	}
	if s, _ := State(ctx, omar); s.Changes != 1 || s.Ahead != 1 {
		t.Errorf("after Sara's: %+v", s)
	}
	if ok, _ := Record(ctx, omar, []string{"about.html"}, "Sara", "again"); ok {
		t.Error("recorded nothing new")
	}
	// A file Sara deleted goes as a deletion.
	must(t, os.Remove(filepath.Join(omar, "about.html")))
	if ok, err := Record(ctx, omar, []string{"about.html"}, "Sara", "Sara deleted about"); err != nil || !ok {
		t.Fatal(ok, err)
	}
	run(t, omar, "revert", "--no-edit", "HEAD")

	// A teammate with GitHub whose copy came without Git.
	copy := t.TempDir()
	write(t, filepath.Join(copy, "index.html"), "<h1>Nour, by Lina</h1>\n")
	if err := Adopt(ctx, copy, remote); err != nil {
		t.Fatal(err)
	}
	if got, _ := os.ReadFile(filepath.Join(copy, "index.html")); string(got) != "<h1>Nour, by Lina</h1>\n" {
		t.Fatalf("adopting changed a file: %q", got)
	}
	if s, _ := State(ctx, copy); !s.On || s.Changes != 1 || s.Ahead != 0 || s.Branch != "main" {
		t.Fatalf("adopted: %+v", s)
	}
	if Adopt(ctx, copy, remote) == nil {
		t.Error("adopted twice")
	}
	if _, err := Record(ctx, copy, nil, "", "Lina's heading"); err != nil {
		t.Fatal(err)
	}
	must(t, Push(ctx, copy))
	// Omar pushes after Lina: his commits go on top of hers.
	must(t, Push(ctx, omar))
	if log := run(t, remote, "log", "--format=%s", "main"); log != "Revert \"Sara deleted about\"\nSara deleted about\nFrom Sara\nLina's heading\nFirst" {
		t.Errorf("remote history: %q", log)
	}
	// Both change the same line: the push is turned away and nothing moves.
	run(t, copy, "pull", "--quiet", "origin", "main")
	write(t, filepath.Join(copy, "about.html"), "Lina's version\n")
	_, _ = Record(ctx, copy, nil, "", "Lina's about")
	must(t, Push(ctx, copy))
	write(t, filepath.Join(omar, "about.html"), "Omar's version\n")
	_, _ = Record(ctx, omar, nil, "", "Omar's about")
	if err := Push(ctx, omar); err != ErrBehind {
		t.Fatalf("clash: %v", err)
	}
	if got, _ := os.ReadFile(filepath.Join(omar, "about.html")); string(got) != "Omar's version\n" {
		t.Errorf("the clash changed Omar's file: %q", got)
	}
	if _, err := os.Stat(filepath.Join(omar, ".git", "rebase-merge")); err == nil {
		t.Error("left a rebase half done")
	}
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}
