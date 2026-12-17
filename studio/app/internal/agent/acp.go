package agent

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"path/filepath"
	"slices"
	"strings"
	"sync"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// ACPOptions is how a conversation over the Agent Client Protocol starts.
type ACPOptions struct {
	Name    string // of the tool, for messages
	Program string
	Args    []string
	Dir     string
	Env     []string
	Version string // of Studio
	Emit    func(Event)
}

// ACP talks to a coding agent over the Agent Client Protocol, as code editors
// do: Antigravity ("agy acp"), GitHub Copilot ("copilot --acp --stdio") and
// OpenCode ("opencode acp"). The person signs in to each in its own terminal.
// https://agentclientprotocol.com
type ACP struct {
	name string
	dir  string
	emit func(Event)
	p    *peer

	mu       sync.Mutex
	session  string
	turns    int
	acts     map[string]Act
	asks     map[string]acpAsk
	busy     bool
	stopping bool
	closed   bool
}

type acpAsk struct {
	request json.RawMessage
	options []acpOption
}

type acpOption struct {
	ID   string `json:"optionId"`
	Kind string `json:"kind"`
}

type acpUpdate struct {
	Kind       string          `json:"sessionUpdate"`
	MessageID  string          `json:"messageId"`
	Content    json.RawMessage `json:"content"`
	ToolCallID string          `json:"toolCallId"`
	Title      string          `json:"title"`
	ToolKind   string          `json:"kind"`
	Status     string          `json:"status"`
	Input      json.RawMessage `json:"rawInput"`
	Entries    []struct {
		Content string `json:"content"`
		Status  string `json:"status"`
	} `json:"entries"`
}

// signInRequired is the protocol's error code for "sign in first".
const signInRequired = -32000

// StartACP runs the tool and opens a conversation in the project folder.
func StartACP(ctx context.Context, o ACPOptions) (*ACP, error) {
	c, err := startChild(o.Program, o.Args, o.Dir, o.Env)
	if err != nil {
		return nil, fmt.Errorf(lang.F("مش قادر أشغّل %s: %w", "Cannot start %s: %w"), o.Name, err)
	}
	d := &ACP{name: o.Name, dir: o.Dir, emit: o.Emit, acts: map[string]Act{}, asks: map[string]acpAsk{}}
	d.p = newPeer(c, "2.0", d.notified, d.requested)
	go d.run()
	if err := d.open(ctx, o.Version); err != nil {
		why := c.why()
		d.Close()
		var answer *rpcError
		if errors.As(err, &answer) && answer.Code == signInRequired {
			return nil, ErrSignIn
		}
		return nil, fmt.Errorf(lang.F("%s مردّش: %s", "%s did not answer: %s"), o.Name, cmp.Or(why, err.Error()))
	}
	return d, nil
}

func (d *ACP) open(ctx context.Context, version string) error {
	// Studio offers it no files or terminal of its own: the tool uses its own,
	// and asks first.
	hello := map[string]any{
		"protocolVersion": 1,
		"clientCapabilities": map[string]any{
			"fs":       map[string]bool{"readTextFile": false, "writeTextFile": false},
			"terminal": false,
		},
		"clientInfo": map[string]string{"name": "doyen-studio", "title": "Doyen Studio", "version": version},
	}
	if err := d.p.call(ctx, "initialize", hello, nil); err != nil {
		return err
	}
	var r struct {
		SessionID string `json:"sessionId"`
	}
	if err := d.p.call(ctx, "session/new", map[string]any{"cwd": d.dir, "mcpServers": []any{}}, &r); err != nil {
		return err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	d.session = r.SessionID
	return nil
}

func (d *ACP) Send(m Message) error {
	d.mu.Lock()
	switch {
	case d.closed:
		d.mu.Unlock()
		return ErrClosed
	case d.busy:
		d.mu.Unlock()
		return ErrBusy
	}
	d.busy = true
	d.turns++
	session := d.session
	d.mu.Unlock()

	prompt := []any{map[string]any{"type": "text", "text": m.Text}}
	for _, f := range m.Files {
		prompt = append(prompt, map[string]any{"type": "resource_link", "uri": fileURI(filepath.Join(d.dir, filepath.FromSlash(f))), "name": f})
	}
	// The answer to a prompt comes when the whole turn is over.
	go func() {
		var r struct {
			StopReason string `json:"stopReason"`
		}
		err := d.p.call(context.Background(), "session/prompt", map[string]any{"sessionId": session, "prompt": prompt}, &r)
		d.finish(r.StopReason, err)
	}()
	return nil
}

func (d *ACP) finish(reason string, err error) {
	d.mu.Lock()
	if !d.busy {
		d.mu.Unlock()
		return // the program ended, and run has said so
	}
	d.busy = false
	stopped := d.stopping
	d.stopping = false
	asks := d.asks
	d.asks = map[string]acpAsk{}
	d.mu.Unlock()
	for id := range asks {
		d.emit(Event{Kind: Answer, ID: id, Text: No})
	}
	state := OK
	switch {
	case stopped || reason == "cancelled":
		state = Stopped
	case err != nil:
		state = Failed
		d.emit(Event{Kind: Problem, Text: d.name + ": " + err.Error()})
	case reason == "refusal":
		state = Failed
		d.emit(Event{Kind: Problem, Text: lang.T("رفض يعمل ده", "It declined to do this")})
	case reason == "max_tokens" || reason == "max_turn_requests":
		d.emit(Event{Kind: Notice, Text: lang.T("وقف عند الحد. ابعت «كمّل» عشان يكمّل.", "It reached its limit. Send “continue” to go on.")})
	}
	d.emit(Event{Kind: Done, Text: state})
}

func (d *ACP) Stop() error {
	d.mu.Lock()
	if !d.busy {
		d.mu.Unlock()
		return nil
	}
	d.stopping = true
	session := d.session
	asks := d.asks
	d.asks = map[string]acpAsk{}
	d.mu.Unlock()
	err := d.p.notify("session/cancel", map[string]any{"sessionId": session})
	// The protocol wants every waiting question answered "cancelled".
	for id, ask := range asks {
		d.p.respond(ask.request, map[string]any{"outcome": map[string]string{"outcome": "cancelled"}})
		d.emit(Event{Kind: Answer, ID: id, Text: No})
	}
	return err
}

func (d *ACP) Reply(id, choice string) error {
	kinds, ok := map[string][]string{
		Yes:    {"allow_once", "allow_always"},
		Always: {"allow_always", "allow_once"},
		No:     {"reject_once", "reject_always"},
	}[choice]
	if !ok {
		return errUnknownChoice
	}
	d.mu.Lock()
	ask, waiting := d.asks[id]
	delete(d.asks, id)
	d.mu.Unlock()
	if !waiting {
		return ErrNoQuestion
	}
	outcome := map[string]string{"outcome": "cancelled"}
	for _, kind := range kinds {
		if i := slices.IndexFunc(ask.options, func(o acpOption) bool { return o.Kind == kind }); i >= 0 {
			outcome = map[string]string{"outcome": "selected", "optionId": ask.options[i].ID}
			break
		}
	}
	if err := d.p.respond(ask.request, map[string]any{"outcome": outcome}); err != nil {
		return err
	}
	d.emit(Event{Kind: Answer, ID: id, Text: choice})
	return nil
}

func (d *ACP) SetModel(string) error {
	return fmt.Errorf(lang.F("الموديل بيتغير من إعدادات %s نفسه", "Change the model in %s’s own settings"), d.name)
}

func (d *ACP) Conversation() string {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.session
}

func (d *ACP) Close() error {
	d.mu.Lock()
	d.closed = true
	d.mu.Unlock()
	d.p.c.close()
	return nil
}

func (d *ACP) run() {
	d.p.run()
	d.mu.Lock()
	busy, closed := d.busy, d.closed
	d.busy = false
	d.mu.Unlock()
	if closed {
		return
	}
	if busy {
		d.emit(Event{Kind: Problem, Text: d.name + lang.T(" وقف: ", " stopped: ") + lang.Isolate(d.p.c.why())})
		d.emit(Event{Kind: Done, Text: Failed})
	}
	d.emit(Event{Kind: Ended})
}

func (d *ACP) notified(method string, params json.RawMessage) {
	var n struct {
		Update acpUpdate `json:"update"`
	}
	if method != "session/update" || json.Unmarshal(params, &n) != nil {
		return
	}
	u := n.Update
	d.mu.Lock()
	turn := d.turns
	d.mu.Unlock()
	switch u.Kind {
	case "agent_message_chunk", "agent_thought_chunk":
		var content struct {
			Text string `json:"text"`
		}
		if json.Unmarshal(u.Content, &content) != nil || content.Text == "" {
			return
		}
		kind := Text
		if u.Kind == "agent_thought_chunk" {
			kind = Thought
		}
		d.emit(Event{Kind: kind, ID: cmp.Or(u.MessageID, fmt.Sprintf("turn-%d-%s", turn, kind)), Text: content.Text})
	case "tool_call", "tool_call_update":
		act := d.merge(u)
		d.emit(Event{Kind: Action, ID: u.ToolCallID, Act: &act})
	case "plan":
		plan := Act{Kind: "other", Title: lang.T("خطة الشغل", "Plan of work"), Status: Finished}
		var lines []string
		for _, e := range u.Entries {
			mark := "✓"
			if e.Status != "completed" {
				mark, plan.Status = "○", Running
			}
			lines = append(lines, mark+" "+e.Content)
		}
		plan.Detail = clip(strings.Join(lines, "\n"), maxDetail)
		d.emit(Event{Kind: Action, ID: fmt.Sprintf("plan-%d", turn), Act: &plan})
	}
}

// merge adds what an update says about a tool call to what is already known.
func (d *ACP) merge(u acpUpdate) Act {
	d.mu.Lock()
	defer d.mu.Unlock()
	act := d.acts[u.ToolCallID]
	if u.Title != "" {
		act.Title = oneLine(u.Title)
	}
	switch u.ToolKind {
	case "":
	case "read", "search":
		act.Kind = u.ToolKind
	case "edit", "delete", "move":
		act.Kind = "edit"
	case "execute":
		act.Kind = "run"
	case "fetch":
		act.Kind = "web"
	default:
		act.Kind = "other"
	}
	act.Kind = cmp.Or(act.Kind, "other")
	switch u.Status {
	case "completed":
		act.Status = Finished
	case "failed":
		act.Status = Broke
	case "pending", "in_progress":
		act.Status = Running
	}
	act.Status = cmp.Or(act.Status, Running)
	if detail := d.content(u.Content); detail != "" {
		act.Detail = detail
	} else if act.Detail == "" && len(u.Input) > 0 {
		var input struct {
			Command string `json:"command"`
		}
		json.Unmarshal(u.Input, &input)
		act.Detail = clip(cmp.Or(input.Command, string(u.Input)), maxDetail)
	}
	d.acts[u.ToolCallID] = act
	return act
}

// content reads a tool call's output: text, or a change to a file.
func (d *ACP) content(raw json.RawMessage) string {
	var items []struct {
		Type    string `json:"type"`
		Content struct {
			Text string `json:"text"`
		} `json:"content"`
		Path    string `json:"path"`
		OldText string `json:"oldText"`
		NewText string `json:"newText"`
	}
	if json.Unmarshal(raw, &items) != nil {
		return ""
	}
	var parts []string
	for _, item := range items {
		switch item.Type {
		case "content":
			parts = append(parts, item.Content.Text)
		case "diff":
			parts = append(parts, within(d.dir, item.Path)+"\n"+changes(item.OldText, item.NewText))
		}
	}
	return clip(strings.TrimSpace(strings.Join(parts, "\n")), maxDetail)
}

// requested handles the tool asking before it does something.
func (d *ACP) requested(id json.RawMessage, method string, params json.RawMessage) {
	var r struct {
		ToolCall acpUpdate   `json:"toolCall"`
		Options  []acpOption `json:"options"`
	}
	if method != "session/request_permission" || json.Unmarshal(params, &r) != nil {
		d.p.refuse(id)
		return
	}
	act := d.merge(r.ToolCall)
	act.Status = ""
	question := "acp-" + string(id)
	d.mu.Lock()
	d.asks[question] = acpAsk{request: id, options: r.Options}
	d.mu.Unlock()
	always := slices.ContainsFunc(r.Options, func(o acpOption) bool { return o.Kind == "allow_always" })
	d.emit(Event{Kind: Question, ID: question, Act: &act, Always: always})
}

// fileURI is path as a file: link.
func fileURI(path string) string {
	slashed := filepath.ToSlash(path)
	if !strings.HasPrefix(slashed, "/") {
		slashed = "/" + slashed // "C:/…" becomes "/C:/…"
	}
	return (&url.URL{Scheme: "file", Path: slashed}).String()
}
