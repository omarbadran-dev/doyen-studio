package agent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

// conversation collects a driver's events.
type conversation struct {
	t      *testing.T
	events chan Event
}

func listen(t *testing.T) *conversation {
	return &conversation{t: t, events: make(chan Event, 256)}
}

func (c *conversation) emit(e Event) { c.events <- e }

// until returns every event up to the first one of kind, which it includes.
func (c *conversation) until(kind string) []Event {
	c.t.Helper()
	var seen []Event
	deadline := time.After(20 * time.Second)
	for {
		select {
		case e := <-c.events:
			seen = append(seen, e)
			if e.Kind == kind {
				return seen
			}
		case <-deadline:
			c.t.Fatalf("no %q event; saw %v", kind, kinds(seen))
		}
	}
}

func kinds(events []Event) []string {
	var list []string
	for _, e := range events {
		list = append(list, e.Kind)
	}
	return list
}

func find(t *testing.T, events []Event, kind string) Event {
	t.Helper()
	i := slices.IndexFunc(events, func(e Event) bool { return e.Kind == kind })
	if i < 0 {
		t.Fatalf("no %q event in %v", kind, kinds(events))
	}
	return events[i]
}

func said(events []Event) string {
	var b strings.Builder
	for _, e := range events {
		if e.Kind == Text {
			b.WriteString(e.Text)
		}
	}
	return b.String()
}

func fake(name string, extra ...string) []string {
	return append(append(os.Environ(), "FAKE_AGENT="+name), extra...)
}

func startFakeClaude(t *testing.T) (*Claude, *conversation, string) {
	t.Helper()
	talk := listen(t)
	args := filepath.Join(t.TempDir(), "args")
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	claude, err := StartClaude(ctx, ClaudeOptions{Program: os.Args[0], Dir: t.TempDir(), Env: fake("claude", "FAKE_ARGS="+args), Model: "claude-sonnet-5-5", Emit: talk.emit})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { claude.Close() })
	return claude, talk, args
}

func TestClaudeTurn(t *testing.T) {
	claude, talk, args := startFakeClaude(t)
	if err := claude.Send(Message{Text: "run the tests"}); err != nil {
		t.Fatal(err)
	}
	before := talk.until(Question)
	question := before[len(before)-1]
	if question.Act.Detail != "npm test\nnpm run lint" || !question.Always {
		t.Errorf("question = %+v: the whole command must be shown", question.Act)
	}
	if err := claude.Reply(question.ID, Always); err != nil {
		t.Fatal(err)
	}
	after := talk.until(Done)

	if got := said(append(before, after...)); got != "Running the tests. " {
		t.Errorf("text = %q", got)
	}
	var last Act
	for _, e := range after {
		if e.Kind == Action {
			last = *e.Act
		}
	}
	if last.Status != Finished || last.Detail != "allow, rules=true" {
		t.Errorf("action = %+v", last)
	}
	if u := find(t, after, Tokens).Usage; *u != (Usage{Input: 110, Cached: 100, Output: 5, Cost: 0.5}) {
		t.Errorf("usage = %+v", u)
	}
	if end := after[len(after)-1]; end.Text != OK {
		t.Errorf("ended %q", end.Text)
	}
	if claude.Conversation() != "sess-1" {
		t.Errorf("conversation = %q", claude.Conversation())
	}
	given, _ := os.ReadFile(args)
	for _, want := range []string{"--bare", "--permission-prompt-tool\nstdio", "--model\nclaude-sonnet-5-5"} {
		if !strings.Contains(string(given), want) {
			t.Errorf("claude was not started with %q:\n%s", want, given)
		}
	}
	if err := claude.Reply(question.ID, Yes); !errors.Is(err, ErrNoQuestion) {
		t.Errorf("answering twice: %v", err)
	}
}

func TestClaudeNo(t *testing.T) {
	claude, talk, _ := startFakeClaude(t)
	claude.Send(Message{Text: "run the tests"})
	question := talk.until(Question)
	if err := claude.Reply(question[len(question)-1].ID, No); err != nil {
		t.Fatal(err)
	}
	for _, e := range talk.until(Done) {
		if e.Kind == Action && e.Act.Status != Declined {
			t.Errorf("a refused action shows %q", e.Act.Status)
		}
	}
}

func TestClaudeStopAndModel(t *testing.T) {
	claude, talk, args := startFakeClaude(t)
	claude.Send(Message{Text: "wait"})
	talk.until(Text)
	if err := claude.Send(Message{Text: "again"}); !errors.Is(err, ErrBusy) {
		t.Errorf("sending while busy: %v", err)
	}
	if err := claude.Stop(); err != nil {
		t.Fatal(err)
	}
	if end := talk.until(Done); end[len(end)-1].Text != Stopped {
		t.Errorf("after Stop: %q", end[len(end)-1].Text)
	}
	if err := claude.SetModel("claude-opus-5-5"); err != nil {
		t.Fatal(err)
	}
	if got, _ := os.ReadFile(args + ".model"); string(got) != "claude-opus-5-5" {
		t.Errorf("model = %q", got)
	}
	if err := claude.SetModel(`x" & del *`); err == nil {
		t.Error("a model name that could run a command was accepted")
	}
}

func TestClaudeCrash(t *testing.T) {
	claude, talk, _ := startFakeClaude(t)
	claude.Send(Message{Text: "crash"})
	events := talk.until(Ended)
	if problem := find(t, events, Problem); !strings.Contains(problem.Text, "boom") {
		t.Errorf("problem = %q", problem.Text)
	}
	if find(t, events, Done).Text != Failed {
		t.Error("the turn did not fail")
	}
	if err := claude.Send(Message{Text: "hi"}); !errors.Is(err, ErrClosed) {
		t.Errorf("sending after it ended: %v", err)
	}
}

func TestCodex(t *testing.T) {
	talk := listen(t)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	codex, err := StartCodex(ctx, CodexOptions{Program: os.Args[0], Dir: t.TempDir(), Env: fake("codex"), Version: "test", Emit: talk.emit})
	if err != nil {
		t.Fatal(err)
	}
	defer codex.Close()

	if account, err := codex.Account(ctx); err != nil || account.SignedIn {
		t.Errorf("account = %+v, %v", account, err)
	}
	page, wait, err := codex.SignIn(ctx)
	if err != nil || page != "https://auth.openai.com/fake" {
		t.Fatalf("sign in = %q, %v", page, err)
	}
	if err := wait(ctx); err != nil {
		t.Errorf("waiting for sign in: %v", err)
	}
	if models, err := codex.Models(ctx); err != nil || len(models) != 1 || models[0].ID != "gpt-6.2-sol" {
		t.Errorf("models = %+v, %v", models, err)
	}
	if limits, err := codex.Limits(ctx); err != nil || limits.Primary == nil || limits.Primary.Used != 42 {
		t.Errorf("limits = %+v, %v", limits, err)
	}

	if err := codex.Send(Message{Text: "run the tests"}); err != nil {
		t.Fatal(err)
	}
	before := talk.until(Question)
	question := before[len(before)-1]
	if !strings.Contains(question.Act.Detail, "npm test") || !strings.Contains(question.Act.Detail, "to check the change") {
		t.Errorf("question = %+v", question.Act)
	}
	if err := codex.Reply(question.ID, Always); err != nil {
		t.Fatal(err)
	}
	after := talk.until(Done)
	var action Act
	for _, e := range after {
		if e.Kind == Action {
			action = *e.Act
		}
	}
	if action.Status != Finished || action.Detail != "decision: acceptForSession" {
		t.Errorf("action = %+v", action)
	}
	if said(after) != "Tests pass." {
		t.Errorf("text = %q: the finished reply must not repeat the pieces", said(after))
	}
	if u := find(t, after, Tokens).Usage; u.Input != 200 || u.Cached != 50 || u.Output != 30 {
		t.Errorf("usage = %+v", u)
	}
	if codex.Conversation() != "thread-1" {
		t.Errorf("conversation = %q", codex.Conversation())
	}

	codex.Send(Message{Text: "again"})
	talk.until(Question)
	if err := codex.Stop(); err != nil {
		t.Fatal(err)
	}
	if end := talk.until(Done); end[len(end)-1].Text != Stopped {
		t.Errorf("after Stop: %q", end[len(end)-1].Text)
	}
}

func TestACP(t *testing.T) {
	talk := listen(t)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	dir := t.TempDir()
	agent, err := StartACP(ctx, ACPOptions{Name: "Fake", Program: os.Args[0], Dir: dir, Env: fake("acp"), Version: "test", Emit: talk.emit})
	if err != nil {
		t.Fatal(err)
	}
	defer agent.Close()

	if err := agent.Send(Message{Text: "change the title", Files: []string{"index.html"}}); err != nil {
		t.Fatal(err)
	}
	before := talk.until(Question)
	question := before[len(before)-1]
	if question.Act.Title != "Edit index.html" || question.Act.Kind != "edit" || question.Always {
		t.Errorf("question = %+v, always %v", question.Act, question.Always)
	}
	if !strings.Contains(said(before), "file:///") {
		t.Errorf("the attached file was not sent as a link: %q", said(before))
	}
	if err := agent.Reply(question.ID, Always); err != nil { // no "always" offered: once
		t.Fatal(err)
	}
	after := talk.until(Done)
	action := find(t, after, Action).Act
	if action.Status != Finished || !strings.Contains(action.Detail, "- <h1>Hi</h1>") || !strings.Contains(action.Detail, "+ <h1>Hello</h1>") {
		t.Errorf("action = %+v", action)
	}
	if !strings.Contains(said(after), "Chose yes-once") {
		t.Errorf("text = %q", said(after))
	}

	agent.Send(Message{Text: "again"})
	talk.until(Question)
	if err := agent.Stop(); err != nil {
		t.Fatal(err)
	}
	if end := talk.until(Done); end[len(end)-1].Text != Stopped {
		t.Errorf("after Stop: %q", end[len(end)-1].Text)
	}
}

func TestACPSignIn(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	_, err := StartACP(ctx, ACPOptions{Name: "Fake", Program: os.Args[0], Dir: t.TempDir(), Env: fake("acp", "FAKE_SIGN_IN=1"), Emit: func(Event) {}})
	if !errors.Is(err, ErrSignIn) {
		t.Errorf("err = %v, want ErrSignIn", err)
	}
}

func TestOpenAI(t *testing.T) {
	var asked []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer test-key" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		if r.URL.Path == "/v1/models" {
			fmt.Fprint(w, `{"data":[{"id":"qwen3.5:9b"}]}`)
			return
		}
		body, _ := io.ReadAll(r.Body)
		asked = append(asked, string(body))
		var request struct {
			Messages []chatMessage `json:"messages"`
		}
		json.Unmarshal(body, &request)
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"Hel\"}}]}\n\n")
		w.(http.Flusher).Flush()
		if strings.Contains(request.Messages[len(request.Messages)-1].Content, "slowly") {
			<-r.Context().Done()
			return
		}
		fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"lo\"}}]}\n\n")
		fmt.Fprint(w, "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":7,\"completion_tokens\":2}}\n\ndata: [DONE]\n\n")
	}))
	defer server.Close()
	base, err := NormalizeURL(server.URL, true)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	if models, err := ListModels(ctx, base, "test-key"); err != nil || len(models) != 1 {
		t.Errorf("models = %v, %v", models, err)
	}
	if _, err := ListModels(ctx, base, "wrong"); err == nil {
		t.Error("a wrong key passed the test")
	}

	dir := t.TempDir()
	os.WriteFile(filepath.Join(dir, "notes.md"), []byte("blue logo"), 0o600)
	talk := listen(t)
	chat, err := StartOpenAI(OpenAIOptions{BaseURL: base, Key: "test-key", Model: "qwen3.5:9b", Dir: dir, System: "You help.", Emit: talk.emit})
	if err != nil {
		t.Fatal(err)
	}
	defer chat.Close()
	if err := chat.Send(Message{Text: "hi", Files: []string{"notes.md"}}); err != nil {
		t.Fatal(err)
	}
	events := talk.until(Done)
	if said(events) != "Hello" || events[len(events)-1].Text != OK {
		t.Errorf("said %q, ended %q", said(events), events[len(events)-1].Text)
	}
	if u := find(t, events, Tokens).Usage; u.Input != 7 || u.Output != 2 {
		t.Errorf("usage = %+v", u)
	}
	if !strings.Contains(asked[0], "blue logo") || !strings.Contains(asked[0], "You help.") {
		t.Errorf("the file or the instructions were not sent: %s", asked[0])
	}

	chat.Send(Message{Text: "slowly"})
	talk.until(Text)
	chat.Stop()
	if end := talk.until(Done); end[len(end)-1].Text != Stopped {
		t.Errorf("after Stop: %q", end[len(end)-1].Text)
	}
	if !strings.Contains(asked[1], `"role":"assistant","content":"Hello"`) {
		t.Errorf("the second message does not carry the first reply: %s", asked[1])
	}
	if err := chat.Send(Message{Text: "x", Files: []string{"../outside.txt"}}); err == nil {
		t.Error("a file outside the project was read")
	}
}

func TestNormalizeURL(t *testing.T) {
	cases := []struct {
		typed string
		key   bool
		want  string
	}{
		{"localhost:11434", false, "http://localhost:11434/v1"},
		{"http://127.0.0.1:1234/v1/", true, "http://127.0.0.1:1234/v1"},
		{"https://api.example.com/openai/v1/chat/completions", true, "https://api.example.com/openai/v1"},
		{"http://192.168.1.20:8000", true, "http://192.168.1.20:8000/v1"},
		{"http://api.example.com", false, "http://api.example.com/v1"},
		{"http://api.example.com", true, ""}, // a key must not travel unencrypted
		{"ftp://example.com", false, ""},
		{"https://user:pass@example.com", false, ""},
		{"", false, ""},
	}
	for _, c := range cases {
		got, err := NormalizeURL(c.typed, c.key)
		if got != c.want || (err == nil) != (c.want != "") {
			t.Errorf("NormalizeURL(%q, %v) = %q, %v; want %q", c.typed, c.key, got, err, c.want)
		}
	}
}
