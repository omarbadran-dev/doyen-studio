package main

import (
	"strings"
	"testing"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
)

func TestTheNoteSaysWhatWasAskedAnsweredChangedAndRun(t *testing.T) {
	entries := []ChatEntry{
		{Event: agent.Event{Kind: agent.You, Text: "Make the home page"}},
		{Event: agent.Event{Kind: agent.Action, Act: &agent.Act{Kind: "edit", Title: "index.html", Status: agent.Finished}}},
		{Event: agent.Event{Kind: agent.Action, Act: &agent.Act{Kind: "edit", Title: "index.html", Status: agent.Finished}}},
		{Event: agent.Event{Kind: agent.Action, Act: &agent.Act{Kind: "edit", Title: "secret.txt", Status: "declined"}}},
		{Event: agent.Event{Kind: agent.Action, Act: &agent.Act{Kind: "run", Title: "npm test", Status: agent.Finished}}},
		{Event: agent.Event{Kind: agent.Text, ID: "r1", Text: "The page is ready."}},
	}
	note := handoffNote("Claude", "doyen/chat-claude-2", entries)
	for _, want := range []string{"Claude", "1. Make the home page", "> The page is ready.", "- index.html", "- npm test", "doyen/chat-claude-2"} {
		if !strings.Contains(note, want) {
			t.Errorf("the note has no %q:\n%s", want, note)
		}
	}
	if strings.Count(note, "index.html") != 1 {
		t.Errorf("a file changed twice is listed once:\n%s", note)
	}
	if strings.Contains(note, "secret.txt") {
		t.Errorf("a change the person declined is not in the note:\n%s", note)
	}
}

func TestALongAnswerIsCutShort(t *testing.T) {
	long := strings.Repeat("word ", 1000)
	note := handoffNote("Codex", "", []ChatEntry{{Event: agent.Event{Kind: agent.Text, Text: long}}})
	if len([]rune(note)) > 2200 {
		t.Fatalf("the note is %d characters", len([]rune(note)))
	}
}

func TestMovingAChatCarriesOnInTheSameFolderAndSendsNothing(t *testing.T) {
	s, ai, _ := chatWith(t)
	first, err := s.Start("claude", "")
	must(t, err)
	waitState(t, s, first.ID, chatReady)
	must(t, s.Send(first.ID, "Make the home page", nil))
	waitState(t, s, first.ID, chatReady)

	moved, err := s.MoveTo(first.ID, "claude")
	must(t, err)
	if !strings.Contains(moved.Note, "Make the home page") || !strings.Contains(moved.Note, "Done.") {
		t.Fatalf("the note misses the work so far:\n%s", moved.Note)
	}
	waitState(t, s, moved.Chat.ID, chatReady)

	s.mu.Lock()
	from, to := s.find(first.ID), s.find(moved.Chat.ID)
	sameFolder := from.work == to.work
	s.mu.Unlock()
	if !sameFolder {
		t.Fatal("the new chat works somewhere else")
	}
	for _, kind := range eventKinds(t, s, moved.Chat.ID) {
		if kind == agent.You {
			t.Fatal("Studio sent a message the person did not send")
		}
	}
	_ = ai
}
