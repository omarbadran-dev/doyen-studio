package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// Two chats edit the same file on their own branches; the person sees both,
// brings one in, picks a file from the other, and clears what is left.
func TestKeptBranchesComeBackIntoTheProject(t *testing.T) {
	dir := t.TempDir()
	home := t.TempDir()
	must(t, os.WriteFile(filepath.Join(dir, "index.html"), []byte("<h1>Salon</h1>\n"), 0o644))
	must(t, os.WriteFile(filepath.Join(dir, "old.txt"), []byte("old\n"), 0o644))
	gitRepo(t, dir)

	at := time.Date(2026, 12, 15, 1, 0, 0, 0, time.UTC)
	f1, b1, err := addWorktree(home, dir, "chat-a", at)
	must(t, err)
	f2, b2, err := addWorktree(home, dir, "chat-b", at.Add(time.Second))
	must(t, err)
	_, b3, err := addWorktree(home, dir, "chat-c", at.Add(2*time.Second))
	must(t, err)

	// The first chat commits its change; the second leaves it uncommitted, with a new file and a deletion.
	must(t, os.WriteFile(filepath.Join(f1, "index.html"), []byte("<h1>Nour Salon</h1>\n"), 0o644))
	_, err = git(f1, "commit", "-qam", "title")
	must(t, err)
	must(t, os.WriteFile(filepath.Join(f2, "index.html"), []byte("<h1>Salon Nour</h1>\n"), 0o644))
	must(t, os.WriteFile(filepath.Join(f2, "prices.html"), []byte("<p>100</p>\n"), 0o644))
	must(t, os.Remove(filepath.Join(f2, "old.txt")))

	branches := &BranchService{projects: &ProjectService{dir: dir}, chats: &ChatService{}}
	kept, err := branches.Kept()
	must(t, err)
	byName := map[string]KeptBranch{}
	for _, b := range kept {
		byName[b.Branch] = b
	}
	if len(kept) != 3 || byName[b1].Ahead != 1 || len(byName[b1].Changes) != 1 || byName[b1].Changes[0] != (KeptChange{"index.html", "changed"}) {
		t.Fatalf("kept = %+v", kept)
	}
	if byName[b2].Ahead != 0 || byName[b2].Loose != 3 || byName[b2].Folder == "" || len(byName[b2].Changes) != 3 {
		t.Fatalf("loose work not seen: %+v", byName[b2])
	}
	patch, err := branches.Diff(b2)
	must(t, err)
	if !strings.Contains(patch, "+<h1>Salon Nour</h1>") {
		t.Fatalf("diff without the loose work:\n%s", patch)
	}

	// A chat that still works on a branch keeps it.
	branches.chats.chats = []*conversation{{Chat: Chat{Branch: b1}}}
	if err := branches.Bring(b1); err == nil {
		t.Fatal("brought a branch a chat still uses")
	}
	branches.chats.chats = nil
	for _, bad := range []string{"main", "doyen/../main", "doyen/missing"} {
		if err := branches.Bring(bad); err == nil {
			t.Fatalf("brought %q", bad)
		}
	}

	must(t, branches.Bring(b1))
	if got := read(t, filepath.Join(dir, "index.html")); got != "<h1>Nour Salon</h1>\n" {
		t.Fatalf("after bring: %q", got)
	}
	// The second changed the same line: nothing is merged and the file is named.
	err = branches.Bring(b2)
	if err == nil || !strings.Contains(err.Error(), "index.html") {
		t.Fatalf("conflict = %v", err)
	}
	if status, _ := git(dir, "status", "--porcelain"); status != "" {
		t.Fatalf("a failed merge left changes:\n%s", status)
	}
	// So the person picks files instead.
	must(t, branches.Take(b2, []string{"prices.html", "old.txt"}))
	if read(t, filepath.Join(dir, "prices.html")) != "<p>100</p>\n" {
		t.Fatal("prices.html not taken")
	}
	if _, err := os.Stat(filepath.Join(dir, "old.txt")); !os.IsNotExist(err) {
		t.Fatal("old.txt not deleted")
	}
	if read(t, filepath.Join(dir, "index.html")) != "<h1>Nour Salon</h1>\n" {
		t.Fatal("a file not picked changed")
	}
	if err := branches.Take(b2, []string{"README.md"}); err == nil {
		t.Fatal("took a file the branch did not change")
	}

	// Tidy clears the merged branch and the empty one, and keeps the one with work.
	gone, err := branches.Tidy()
	must(t, err)
	kept, err = branches.Kept()
	must(t, err)
	if gone != 2 || len(kept) != 1 || kept[0].Branch != b2 {
		t.Fatalf("tidy removed %d, kept %+v (b3 %s)", gone, kept, b3)
	}
	must(t, branches.Drop(b2))
	if kept, _ = branches.Kept(); len(kept) != 0 {
		t.Fatalf("after drop: %+v", kept)
	}
	if _, err := os.Stat(f2); !os.IsNotExist(err) {
		t.Fatal("dropped worktree folder stayed")
	}
}

func read(t *testing.T, file string) string {
	t.Helper()
	data, err := os.ReadFile(file)
	must(t, err)
	return string(data)
}
