package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
)

// TestRealClaudeCode drives the Claude Code installed on this computer against
// a stand-in for Anthropic's API on this computer, so no key is used and nothing
// leaves the machine. It checks that the protocol in claude.go is the one the
// real program speaks.
//
//	STUDIO_REAL_CLAUDE=1 go test ./internal/agent -run RealClaude -v
func TestRealClaudeCode(t *testing.T) {
	if os.Getenv("STUDIO_REAL_CLAUDE") != "1" {
		t.Skip("set STUDIO_REAL_CLAUDE=1 to try the installed Claude Code")
	}
	program, err := exec.LookPath("claude")
	if err != nil {
		t.Skip("Claude Code is not installed")
	}
	dir := t.TempDir()
	api := newStandInAPI(t, filepath.Join(dir, "hello.txt"))

	env := slices.DeleteFunc(os.Environ(), func(v string) bool {
		name := strings.ToUpper(v)
		return strings.HasPrefix(name, "CLAUDE") || strings.HasPrefix(name, "ANTHROPIC") || strings.HasPrefix(name, "AI_AGENT=")
	})
	env = append(env,
		"ANTHROPIC_API_KEY=sk-ant-stand-in-not-a-real-key",
		"ANTHROPIC_BASE_URL="+api.URL,
		"CLAUDE_CONFIG_DIR="+t.TempDir(),
		"CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1", "DISABLE_TELEMETRY=1", "DISABLE_AUTOUPDATER=1",
		// Anything that tried to leave this computer would fail.
		"HTTPS_PROXY=http://127.0.0.1:9", "HTTP_PROXY=http://127.0.0.1:9", "NO_PROXY=127.0.0.1,localhost",
	)

	events := make(chan Event, 256)
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	claude, err := StartClaude(ctx, ClaudeOptions{
		Program: program, Dir: dir, Env: env, Model: "claude-sonnet-5-5",
		Emit: func(e Event) { events <- e },
	})
	if err != nil {
		t.Fatal(err)
	}
	defer claude.Close()

	if err := claude.Send(Message{Text: "Write hello.txt"}); err != nil {
		t.Fatal(err)
	}
	var seen []string
	var asked bool
	waitFor(t, ctx, events, func(e Event) bool {
		seen = append(seen, describe(e))
		if e.Kind == Question {
			asked = true
			if err := claude.Reply(e.ID, Yes); err != nil {
				t.Fatal(err)
			}
		}
		return e.Kind == Done
	})
	t.Log("first turn:\n  " + strings.Join(seen, "\n  "))
	t.Log("tools offered: " + strings.Join(api.tools(), ", "))

	if !asked {
		t.Error("it did not ask before writing the file")
	}
	data, err := os.ReadFile(filepath.Join(dir, "hello.txt"))
	if err != nil || string(data) != "hi\n" {
		t.Errorf("hello.txt = %q, %v", data, err)
	}
	if claude.Conversation() == "" {
		t.Error("no conversation id")
	}

	// A model change reaches the API on the next turn.
	if err := claude.SetModel("claude-opus-5-5"); err != nil {
		t.Fatal(err)
	}
	if err := claude.Send(Message{Text: "Say done"}); err != nil {
		t.Fatal(err)
	}
	waitFor(t, ctx, events, func(e Event) bool { return e.Kind == Done })
	if got := api.lastModel(); got != "claude-opus-5-5" {
		t.Errorf("model = %q, want claude-opus-5-5", got)
	}

	// Stop ends a reply that is still arriving.
	api.slow(true)
	if err := claude.Send(Message{Text: "Say something long"}); err != nil {
		t.Fatal(err)
	}
	waitFor(t, ctx, events, func(e Event) bool { return e.Kind == Text })
	if err := claude.Stop(); err != nil {
		t.Fatal(err)
	}
	var end Event
	waitFor(t, ctx, events, func(e Event) bool { end = e; return e.Kind == Done })
	if end.Text != Stopped {
		t.Errorf("after Stop the turn ended %q", end.Text)
	}
}

func describe(e Event) string {
	switch {
	case e.Act != nil:
		return fmt.Sprintf("%s %s %q %s", e.Kind, e.Act.Kind, e.Act.Title, e.Act.Status)
	case e.Usage != nil:
		return fmt.Sprintf("%s %+v", e.Kind, *e.Usage)
	}
	return fmt.Sprintf("%s %q", e.Kind, e.Text)
}

func waitFor(t *testing.T, ctx context.Context, events <-chan Event, until func(Event) bool) {
	t.Helper()
	for {
		select {
		case e := <-events:
			if e.Kind == Problem {
				t.Log("problem: " + e.Text)
			}
			if until(e) {
				return
			}
		case <-ctx.Done():
			t.Fatal("timed out")
		}
	}
}

// standInAPI answers like Anthropic's Messages API: it asks to write a file,
// then says it is done.
type standInAPI struct {
	URL  string
	file string

	mu      sync.Mutex
	offered []string
	model   string
	slowly  bool
	count   int
}

func newStandInAPI(t *testing.T, file string) *standInAPI {
	a := &standInAPI{file: file}
	server := httptest.NewServer(a)
	t.Cleanup(server.Close)
	a.URL = server.URL
	return a
}

func (a *standInAPI) tools() []string   { a.mu.Lock(); defer a.mu.Unlock(); return a.offered }
func (a *standInAPI) lastModel() string { a.mu.Lock(); defer a.mu.Unlock(); return a.model }
func (a *standInAPI) slow(on bool)      { a.mu.Lock(); defer a.mu.Unlock(); a.slowly = on }

func (a *standInAPI) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	body, _ := io.ReadAll(r.Body)
	if !strings.HasSuffix(r.URL.Path, "/v1/messages") {
		http.Error(w, `{"type":"error","error":{"type":"not_found_error","message":"no"}}`, http.StatusNotFound)
		return
	}
	var req struct {
		Model    string `json:"model"`
		Stream   bool   `json:"stream"`
		Messages []struct {
			Role    string          `json:"role"`
			Content json.RawMessage `json:"content"`
		} `json:"messages"`
		Tools []struct {
			Name string `json:"name"`
		} `json:"tools"`
	}
	json.Unmarshal(body, &req)

	a.mu.Lock()
	a.count++
	id := fmt.Sprintf("msg_%d", a.count)
	slowly := a.slowly
	if len(req.Tools) > 0 {
		a.offered = nil
		for _, tool := range req.Tools {
			a.offered = append(a.offered, tool.Name)
		}
		a.model = req.Model
	}
	a.mu.Unlock()

	// Claude Code adds notes of its own after the person's message, so look at
	// the whole conversation: ask for the file once, before any result.
	var all strings.Builder
	for _, msg := range req.Messages {
		all.Write(msg.Content)
	}
	canEdit := slices.ContainsFunc(req.Tools, func(t struct {
		Name string `json:"name"`
	}) bool {
		return t.Name == "Edit"
	})
	wantsTool := canEdit && strings.Contains(all.String(), "Write hello.txt") && !strings.Contains(all.String(), "tool_result")

	if !req.Stream {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `{"id":%q,"type":"message","role":"assistant","model":%q,"content":[{"type":"text","text":"ok"}],"stop_reason":"end_turn","usage":{"input_tokens":3,"output_tokens":1}}`, id, req.Model)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	flush := w.(http.Flusher).Flush
	send := func(event string, data any) {
		encoded, _ := json.Marshal(data)
		fmt.Fprintf(w, "event: %s\ndata: %s\n\n", event, encoded)
		flush()
	}
	type m = map[string]any
	send("message_start", m{"type": "message_start", "message": m{"id": id, "type": "message", "role": "assistant", "model": req.Model, "content": []any{}, "stop_reason": nil, "usage": m{"input_tokens": 100, "output_tokens": 1}}})
	send("content_block_start", m{"type": "content_block_start", "index": 0, "content_block": m{"type": "text", "text": ""}})
	text := "All done."
	if wantsTool {
		text = "I will write the file."
	}
	send("content_block_delta", m{"type": "content_block_delta", "index": 0, "delta": m{"type": "text_delta", "text": text}})
	if slowly {
		for range 200 {
			select {
			case <-r.Context().Done():
				return
			case <-time.After(100 * time.Millisecond):
			}
			send("content_block_delta", m{"type": "content_block_delta", "index": 0, "delta": m{"type": "text_delta", "text": " more"}})
		}
	}
	send("content_block_stop", m{"type": "content_block_stop", "index": 0})
	stop := "end_turn"
	if wantsTool {
		stop = "tool_use"
		// An Edit with nothing to replace makes a new file.
		input, _ := json.Marshal(m{"file_path": a.file, "old_string": "", "new_string": "hi\n"})
		send("content_block_start", m{"type": "content_block_start", "index": 1, "content_block": m{"type": "tool_use", "id": "toolu_" + id, "name": "Edit", "input": m{}}})
		send("content_block_delta", m{"type": "content_block_delta", "index": 1, "delta": m{"type": "input_json_delta", "partial_json": string(input)}})
		send("content_block_stop", m{"type": "content_block_stop", "index": 1})
	}
	send("message_delta", m{"type": "message_delta", "delta": m{"stop_reason": stop, "stop_sequence": nil}, "usage": m{"output_tokens": 20}})
	send("message_stop", m{"type": "message_stop"})
}
