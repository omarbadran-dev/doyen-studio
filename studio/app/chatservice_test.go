package main

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/plan"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/usage"
)

// pretendAI answers each message with "Done.", and asks first when the message
// says "run".
type pretendAI struct {
	mu     sync.Mutex
	emit   func(agent.Event)
	models []string
	closed bool
}

func (f *pretendAI) connection(id string) (Connection, error) {
	return Connection{ID: id, Name: "Claude", Kind: kindClaude, Status: statusReady, Router: true, Models: claudeModels()}, nil
}

func (f *pretendAI) open(_ context.Context, _, model, _ string, emit func(agent.Event)) (agent.Driver, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.emit, f.models = emit, append(f.models, model)
	return f, nil
}

func (f *pretendAI) say(events ...agent.Event) {
	f.mu.Lock()
	emit := f.emit
	f.mu.Unlock()
	for _, e := range events {
		emit(e)
	}
}

func (f *pretendAI) Send(m agent.Message) error {
	if strings.Contains(m.Text, "run") {
		go f.say(agent.Event{Kind: agent.Question, ID: "q1", Act: &agent.Act{Kind: "run", Title: "npm test"}})
		return nil
	}
	go f.say(
		agent.Event{Kind: agent.Text, ID: "r1", Text: "Do"},
		agent.Event{Kind: agent.Text, ID: "r1", Text: "ne."},
		agent.Event{Kind: agent.Tokens, Usage: &agent.Usage{Input: 120, Cached: 100, Output: 10}},
		agent.Event{Kind: agent.Done, Text: agent.OK},
	)
	return nil
}

func (f *pretendAI) Reply(id, choice string) error {
	f.say(agent.Event{Kind: agent.Answer, ID: id, Text: choice}, agent.Event{Kind: agent.Done, Text: agent.OK})
	return nil
}

func (f *pretendAI) Stop() error { return nil }

func (f *pretendAI) SetModel(model string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.models = append(f.models, model)
	return nil
}

func (f *pretendAI) Conversation() string { return "abc-123" }

func (f *pretendAI) Close() error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.closed = true
	return nil
}

func chatWith(t *testing.T) (*ChatService, *pretendAI, string) {
	t.Helper()
	projects := &ProjectService{}
	p, err := projects.keep(project.Create(t.TempDir(), "client"))
	must(t, err)
	ai := &pretendAI{}
	s := newChatService(projects, ai, &TerminalService{projects: projects})
	s.lookPath = func(string) (string, error) { return "", errors.New("not installed") }
	return s, ai, p.Dir
}

// waitState waits until the chat is in the state.
func waitState(t *testing.T, s *ChatService, id, state string) Chat {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for {
		list := s.Chats()
		if i := slices.IndexFunc(list, func(c Chat) bool { return c.ID == id }); i >= 0 && list[i].State == state {
			return list[i]
		}
		if time.Now().After(deadline) {
			t.Fatalf("the chat never became %s: %+v", state, list)
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func eventKinds(t *testing.T, s *ChatService, id string) []string {
	t.Helper()
	history, err := s.History(id)
	must(t, err)
	var kinds []string
	for _, e := range history.Entries {
		kinds = append(kinds, e.Event.Kind)
	}
	return kinds
}

func TestAMessageGoesToTheModelForItsSize(t *testing.T) {
	s, ai, dir := chatWith(t)
	c, err := s.Start("claude", "")
	must(t, err)
	if c.State != chatConnecting || !c.Auto || c.Model != "claude-sonnet-5-5" {
		t.Fatalf("new chat: %+v", c)
	}
	waitState(t, s, c.ID, chatReady)

	must(t, s.Send(c.ID, "fix the typo in the footer", nil))
	got := waitState(t, s, c.ID, chatReady)

	if got.Model != "claude-haiku-5-5" || got.Tokens != 30 || got.Title != "fix the typo in the footer" {
		t.Errorf("after a small job: %+v", got)
	}
	if want := []string{eventSwitch, agent.You, agent.Text, agent.Tokens, agent.Done}; !slices.Equal(eventKinds(t, s, c.ID), want) {
		t.Errorf("history: %v, want %v", eventKinds(t, s, c.ID), want)
	}
	history, _ := s.History(c.ID)
	if text := history.Entries[2].Event.Text; text != "Done." {
		t.Errorf("the pieces of a reply are not joined: %q", text)
	}
	if !slices.Equal(ai.models, []string{"claude-sonnet-5-5", "claude-haiku-5-5"}) {
		t.Errorf("the AI was given %v", ai.models)
	}
	record, err := usage.Load(dir)
	must(t, err)
	if record.Tokens != 30 || len(record.Runs) != 1 || record.Runs[0].Model != "claude-haiku-5-5" || record.Runs[0].Result != agent.OK {
		t.Errorf("usage: %+v", record)
	}
}

func TestAQuestionWaitsForTheAnswer(t *testing.T) {
	s, _, _ := chatWith(t)
	c, err := s.Start("claude", "")
	must(t, err)
	waitState(t, s, c.ID, chatReady)

	must(t, s.Send(c.ID, "run the tests", nil))
	waitState(t, s, c.ID, chatWaiting)
	if err := s.Send(c.ID, "hurry", nil); !errors.Is(err, agent.ErrBusy) {
		t.Errorf("a second message while it waits: %v", err)
	}
	must(t, s.Reply(c.ID, "q1", agent.Yes))
	waitState(t, s, c.ID, chatReady)
}

func TestNothingIsSentOutsideTheProjectOrPastTheBudget(t *testing.T) {
	s, _, _ := chatWith(t)
	c, err := s.Start("claude", "")
	must(t, err)
	waitState(t, s, c.ID, chatReady)

	if err := s.Send(c.ID, "look", []string{"../secret.txt"}); err == nil {
		t.Error("a file outside the project was sent")
	}
	must(t, s.Send(c.ID, "add a page", nil))
	waitState(t, s, c.ID, chatReady)

	must(t, s.SetBudget(30))
	if err := s.Send(c.ID, "add another", nil); err == nil {
		t.Error("sent past the budget")
	}
	if got, err := s.Usage(); err != nil || got != (ProjectUsage{Tokens: 30, Budget: 30}) {
		t.Errorf("usage = %+v, %v", got, err)
	}
	must(t, s.SetBudget(0))
	must(t, s.Send(c.ID, "add another", nil))
	waitState(t, s, c.ID, chatReady)
}

func TestTheModelCanBePinned(t *testing.T) {
	s, ai, _ := chatWith(t)
	c, err := s.Start("claude", "claude-opus-5-5")
	must(t, err)
	if c.Auto || c.Model != "claude-opus-5-5" {
		t.Fatalf("%+v", c)
	}
	waitState(t, s, c.ID, chatReady)
	must(t, s.Send(c.ID, "fix the typo", nil))
	if got := waitState(t, s, c.ID, chatReady); got.Model != "claude-opus-5-5" {
		t.Errorf("a pinned model changed to %s", got.Model)
	}
	must(t, s.SetModel(c.ID, "auto"))
	if got := s.Chats()[0]; !got.Auto || got.Model != "claude-sonnet-5-5" {
		t.Errorf("after auto: %+v", got)
	}
	if last := ai.models[len(ai.models)-1]; last != "claude-sonnet-5-5" {
		t.Errorf("the AI was not told: %v", ai.models)
	}
	if err := s.SetModel(c.ID, `x" & del`); err == nil {
		t.Error("a bad model name was accepted")
	}
}

func TestChatsBelongToTheirProject(t *testing.T) {
	s, ai, dir := chatWith(t)
	c, err := s.Start("claude", "")
	must(t, err)
	waitState(t, s, c.ID, chatReady)

	_, err = s.projects.keep(project.Open(t.TempDir())) // any folder
	must(t, err)
	if list := s.Chats(); len(list) != 0 {
		t.Errorf("another project shows %+v", list)
	}
	_, err = s.projects.keep(project.Open(dir))
	must(t, err)
	must(t, s.Close(c.ID))
	if !ai.closed || len(s.Chats()) != 0 {
		t.Error("the chat did not end")
	}
	if _, err := s.History(c.ID); err == nil {
		t.Error("a closed chat still has a history")
	}
}

func TestCheckingWithNothingToCheck(t *testing.T) {
	s, _, _ := chatWith(t)
	c, err := s.Start("claude", "")
	must(t, err)
	waitState(t, s, c.ID, chatReady)
	must(t, s.Check(c.ID))
	history, _ := s.History(c.ID)
	if last := history.Entries[len(history.Entries)-1]; last.Check == nil || last.Check.Result != "unmeasured" {
		t.Errorf("%+v", last)
	}
}

func TestResumeArgs(t *testing.T) {
	if got := resumeArgs("claude", "0f8c-1a2b"); !slices.Equal(got, []string{"--resume", "0f8c-1a2b"}) {
		t.Errorf("claude: %v", got)
	}
	for _, id := range []string{"", "a b", "x&calc", `"`} {
		if got := resumeArgs("claude", id); got != nil {
			t.Errorf("%q reached the command line: %v", id, got)
		}
	}
}

// limitedAI is a chat whose AI says how much of the plan is used, as Codex does.
type limitedAI struct {
	pretendAI
	asked bool
}

func (f *limitedAI) Limits(context.Context) (agent.Limits, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.asked = true
	return f.LastLimits(), nil
}

func (f *limitedAI) LastLimits() agent.Limits {
	return agent.Limits{Primary: &agent.Limit{Used: 91, Minutes: 300, Resets: time.Now().Add(time.Hour).Unix()}}
}

func (f *limitedAI) open(_ context.Context, _, model, _ string, emit func(agent.Event)) (agent.Driver, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.emit, f.models = emit, append(f.models, model)
	return f, nil
}

func TestPlanLimits(t *testing.T) {
	projects := &ProjectService{}
	_, err := projects.keep(project.Create(t.TempDir(), "client"))
	must(t, err)
	ai := &limitedAI{}
	s := newChatService(projects, ai, &TerminalService{projects: projects})
	s.home = t.TempDir()
	if uses := s.PlanLimits(); len(uses) != 0 {
		t.Fatalf("nothing heard yet: %+v", uses)
	}

	// Claude's, as its status line kept them.
	soon := time.Now().Add(2 * time.Hour).Unix()
	must(t, plan.Save(s.home, plan.Use{AI: "claude", At: time.Now().Unix(), Windows: []plan.Window{{Name: plan.FiveHour, Used: 40, Resets: soon}}}))
	chat, err := s.Start("codex", "")
	must(t, err)
	waitState(t, s, chat.ID, chatReady)
	if !ai.asked {
		t.Error("the chat did not ask how much of the plan is used")
	}

	uses := s.PlanLimits()
	if len(uses) != 2 || uses[0].Name != "Claude" || uses[1].Name != "Codex" {
		t.Fatalf("uses = %+v", uses)
	}
	if w := uses[1].Windows; len(w) != 1 || w[0].Name != plan.FiveHour || w[0].Used != 91 || !w[0].Near() {
		t.Errorf("Codex windows = %+v", w)
	}
	// Still known once the chat is closed.
	must(t, s.Close(chat.ID))
	if uses := s.PlanLimits(); len(uses) != 2 || uses[1].Windows[0].Used != 91 {
		t.Errorf("after closing: %+v", uses)
	}
}

// waitEntry waits for an entry the test is looking for.
func waitEntry(t *testing.T, s *ChatService, id string, found func(ChatEntry) bool) ChatEntry {
	t.Helper()
	deadline := time.Now().Add(60 * time.Second)
	for {
		history, _ := s.History(id)
		for _, entry := range history.Entries {
			if found(entry) {
				return entry
			}
		}
		if time.Now().After(deadline) {
			t.Fatalf("not found in %+v", history.Entries)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func TestCheckingAfterEachPartRunsOnlyWhatWasAgreed(t *testing.T) {
	s, ai, dir := chatWith(t)
	npm, err := exec.LookPath("npm")
	if err != nil {
		t.Skip("no npm")
	}
	s.lookPath = func(name string) (string, error) {
		if name == "npm" {
			return npm, nil
		}
		return "", errors.New("not installed")
	}
	c, err := s.Start("claude", "")
	must(t, err)
	waitState(t, s, c.ID, chatReady)
	if err := s.CheckEachPart(c.ID, true); err == nil {
		t.Fatal("agreed to a check with nothing to run")
	}
	site := filepath.Join(dir, "site")
	must(t, os.MkdirAll(site, 0o755))
	must(t, os.WriteFile(filepath.Join(site, "package.json"), []byte(`{"scripts":{"check":"node -e \"process.exit(3)\""}}`), 0o644))
	must(t, s.CheckEachPart(c.ID, true))
	if !s.Chats()[0].AutoCheck {
		t.Fatal("not on")
	}

	ai.say(agent.Event{Kind: agent.Done, Text: "built the hero"})
	entry := waitEntry(t, s, c.ID, func(e ChatEntry) bool { return e.Check != nil })
	if entry.Check.Result != "failed" || entry.Check.Steps[0].Command != "npm run check" {
		t.Fatalf("%+v", entry.Check)
	}

	// A check the person did not see is not run on its own.
	must(t, os.WriteFile(filepath.Join(site, "package.json"), []byte(`{"scripts":{"lint":"node -e \"\""}}`), 0o644))
	ai.say(agent.Event{Kind: agent.Done, Text: "built the footer"})
	waitEntry(t, s, c.ID, func(e ChatEntry) bool {
		return e.Event.Kind == agent.Notice && strings.Contains(e.Event.Text, "فحص")
	})
	if s.Chats()[0].AutoCheck {
		t.Fatal("still on after the check changed")
	}
	history, _ := s.History(c.ID)
	checks := 0
	for _, e := range history.Entries {
		if e.Check != nil {
			checks++
		}
	}
	if checks != 1 {
		t.Fatalf("ran %d checks", checks)
	}
}
