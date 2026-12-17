package main

import (
	"context"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

// writerAI writes each message into note.txt in the folder its chat works in.
type writerAI struct {
	mu   sync.Mutex
	dirs map[string]int // folders chats were opened in
}

func (w *writerAI) connection(id string) (Connection, error) {
	return Connection{ID: id, Name: id, Kind: kindCodex, Status: statusReady}, nil
}

func (w *writerAI) open(_ context.Context, _, _, dir string, emit func(agent.Event)) (agent.Driver, error) {
	w.mu.Lock()
	w.dirs[dir]++
	w.mu.Unlock()
	return &writerDriver{dir: dir, emit: emit}, nil
}

type writerDriver struct {
	dir  string
	emit func(agent.Event)
}

func (d *writerDriver) Send(m agent.Message) error {
	err := os.WriteFile(filepath.Join(d.dir, "note.txt"), []byte(m.Text), 0o644)
	go d.emit(agent.Event{Kind: agent.Done, Text: agent.OK})
	return err
}
func (d *writerDriver) Stop() error                { return nil }
func (d *writerDriver) Reply(string, string) error { return nil }
func (d *writerDriver) SetModel(string) error      { return nil }
func (d *writerDriver) Conversation() string       { return "" }
func (d *writerDriver) Close() error               { return nil }

func gitRepo(t *testing.T, dir string) {
	t.Helper()
	t.Setenv("GIT_AUTHOR_NAME", "Test")
	t.Setenv("GIT_AUTHOR_EMAIL", "test@example.com")
	t.Setenv("GIT_COMMITTER_NAME", "Test")
	t.Setenv("GIT_COMMITTER_EMAIL", "test@example.com")
	for _, args := range [][]string{{"init", "-q"}, {"add", "-A"}, {"commit", "-q", "-m", "start"}} {
		if _, err := git(dir, args...); err != nil {
			t.Fatal(err)
		}
	}
}

func TestThreeChatsOnTwoAIsDoNotWriteOverEachOther(t *testing.T) {
	projects := &ProjectService{}
	p, err := projects.keep(project.Create(t.TempDir(), "client"))
	must(t, err)
	gitRepo(t, p.Dir)
	ai := &writerAI{dirs: map[string]int{}}
	s := newChatService(projects, ai, &TerminalService{projects: projects})
	s.home = t.TempDir()

	var chats []Chat
	for _, which := range []string{"codex", "opencode", "codex"} {
		c, err := s.Start(which, "")
		must(t, err)
		chats = append(chats, waitState(t, s, c.ID, chatReady))
	}
	if chats[0].Branch != "" || chats[1].Branch == "" || chats[2].Branch == "" || chats[1].Branch == chats[2].Branch {
		t.Fatalf("branches: %q %q %q", chats[0].Branch, chats[1].Branch, chats[2].Branch)
	}
	if len(ai.dirs) != 3 || ai.dirs[p.Dir] != 1 {
		t.Fatalf("chats opened in %v", ai.dirs)
	}
	// All three write the same file at once.
	var wg sync.WaitGroup
	for _, c := range chats {
		wg.Add(1)
		go func(c Chat) {
			defer wg.Done()
			must(t, s.Send(c.ID, c.ID, nil))
		}(c)
	}
	wg.Wait()
	for i, c := range chats {
		folder := p.Dir
		if i > 0 {
			folder = c.Folder
		}
		got, err := os.ReadFile(filepath.Join(folder, "note.txt"))
		must(t, err)
		if string(got) != c.ID {
			t.Errorf("%s's note says %q", c.ID, got)
		}
		waitState(t, s, c.ID, chatReady)
	}

	// A worktree with work in it stays when its chat closes; an empty one goes.
	must(t, s.Close(chats[1].ID))
	if _, err := os.Stat(chats[1].Folder); err != nil {
		t.Error("the worktree with work in it went away")
	}
	must(t, os.Remove(filepath.Join(chats[2].Folder, "note.txt")))
	must(t, s.Close(chats[2].ID))
	if _, err := os.Stat(chats[2].Folder); !os.IsNotExist(err) {
		t.Error("the empty worktree stayed")
	}
	if branches, _ := git(p.Dir, "branch", "--list", chats[2].Branch); branches != "" {
		t.Error("the empty worktree's branch stayed")
	}
}

func TestChatsShareTheFolderWithoutGit(t *testing.T) {
	projects := &ProjectService{}
	p, err := projects.keep(project.Create(t.TempDir(), "client"))
	must(t, err)
	ai := &writerAI{dirs: map[string]int{}}
	s := newChatService(projects, ai, &TerminalService{projects: projects})
	s.home = t.TempDir()
	for range 2 {
		c, err := s.Start("codex", "")
		must(t, err)
		if c = waitState(t, s, c.ID, chatReady); c.Branch != "" {
			t.Errorf("a branch without Git: %q", c.Branch)
		}
	}
	if ai.dirs[p.Dir] != 2 {
		t.Errorf("chats opened in %v", ai.dirs)
	}
}
