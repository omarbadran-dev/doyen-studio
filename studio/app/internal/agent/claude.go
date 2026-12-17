package agent

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// ClaudeOptions is how a conversation with Claude Code starts.
type ClaudeOptions struct {
	Program      string   // the claude program
	Dir          string   // the project folder
	Env          []string // must carry ANTHROPIC_API_KEY
	Model        string
	Plugins      []string // folders of plugins; their skills answer to /name
	Instructions string   // a file Claude Code adds to its own instructions
	ReadDirs     []string // more folders it may read, such as a skill pack's
	Emit         func(Event)
}

// Claude is a conversation with Claude Code, driven the way Anthropic's Agent
// SDK drives it: JSON lines both ways, and its questions before acting come
// to us.
//
// It always runs with --bare, so it can only use an API key, never the login of
// a Claude plan: Anthropic does not clearly allow a plan behind another app's
// own screens. A plan is used in the terminal, where Claude Code runs as itself.
// --bare also leaves out the hooks in a project's settings, which would
// otherwise run without asking. It runs no plugin hooks either and does not
// tell Claude what skills a plugin has, so those go in Instructions. It gives
// Claude three tools, Read, Edit and Bash; Edit also makes new files.
type Claude struct {
	dir  string
	emit func(Event)
	c    *child

	mu       sync.Mutex
	requests int
	waiting  map[string]chan claudeReply // our requests to it
	asks     map[string]claudeAsk        // its questions to us
	acts     map[string]Act              // by the id of the tool use
	streamed map[string]bool             // messages whose text arrived in pieces
	message  string                      // the message arriving now
	session  string
	cost     float64 // so far: it reports a running total
	busy     bool
	stopping bool
	closed   bool
}

type claudeAsk struct {
	tool        string // the tool use it is about
	input       json.RawMessage
	suggestions json.RawMessage // rules that would stop it asking again
}

type claudeReply struct {
	Subtype   string          `json:"subtype"`
	RequestID string          `json:"request_id"`
	Error     string          `json:"error"`
	Response  json.RawMessage `json:"response"`
}

// StartClaude runs Claude Code and waits until it is ready.
func StartClaude(ctx context.Context, o ClaudeOptions) (*Claude, error) {
	args := []string{
		"--bare", "--print",
		"--input-format", "stream-json",
		"--output-format", "stream-json",
		"--verbose", "--include-partial-messages",
		"--permission-prompt-tool", "stdio",
		"--add-dir", ".", // reads the project's CLAUDE.md, which --bare skips
	}
	if o.Model != "" {
		if err := CheckModel(o.Model); err != nil {
			return nil, err
		}
		args = append(args, "--model", o.Model)
	}
	for _, plugin := range o.Plugins {
		args = append(args, "--plugin-dir", plugin)
	}
	if o.Instructions != "" {
		args = append(args, "--append-system-prompt-file", o.Instructions)
	}
	for _, dir := range o.ReadDirs {
		args = append(args, "--add-dir", dir)
	}
	c, err := startChild(o.Program, args, o.Dir, o.Env)
	if err != nil {
		return nil, fmt.Errorf(lang.F("مش قادر أشغّل Claude Code: %w", "Cannot start Claude Code: %w"), err)
	}
	d := &Claude{
		dir:      o.Dir,
		emit:     o.Emit,
		c:        c,
		waiting:  map[string]chan claudeReply{},
		asks:     map[string]claudeAsk{},
		acts:     map[string]Act{},
		streamed: map[string]bool{},
	}
	go d.run()
	if _, err := d.request(ctx, map[string]any{"subtype": "initialize", "hooks": nil}); err != nil {
		d.Close()
		return nil, fmt.Errorf(lang.F("Claude Code مردّش: %s", "Claude Code did not answer: %s"), cmp.Or(c.why(), err.Error()))
	}
	return d, nil
}

func (d *Claude) Send(m Message) error {
	if err := d.begin(); err != nil {
		return err
	}
	err := d.c.send(map[string]any{
		"type":               "user",
		"session_id":         "",
		"parent_tool_use_id": nil,
		"message":            map[string]any{"role": "user", "content": attached(m.Text, m.Files)},
	})
	if err != nil {
		d.mu.Lock()
		d.busy = false
		d.mu.Unlock()
	}
	return err
}

func (d *Claude) Stop() error {
	d.mu.Lock()
	if !d.busy {
		d.mu.Unlock()
		return nil
	}
	d.stopping = true
	d.mu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_, err := d.request(ctx, map[string]any{"subtype": "interrupt"})
	return err
}

func (d *Claude) Reply(id, choice string) error {
	if choice != Yes && choice != Always && choice != No {
		return errUnknownChoice
	}
	d.mu.Lock()
	ask, waiting := d.asks[id]
	delete(d.asks, id)
	if act, known := d.acts[ask.tool]; waiting && known && choice == No {
		act.Status = Declined
		d.acts[ask.tool] = act
	}
	d.mu.Unlock()
	if !waiting {
		return ErrNoQuestion
	}
	response := map[string]any{"behavior": "deny", "message": "The user said no."}
	if choice != No {
		response = map[string]any{"behavior": "allow", "updatedInput": ask.input}
		if choice == Always && hasEntries(ask.suggestions) {
			response["updatedPermissions"] = ask.suggestions
		}
	}
	err := d.c.send(map[string]any{
		"type":     "control_response",
		"response": map[string]any{"subtype": "success", "request_id": id, "response": response},
	})
	if err != nil {
		return err
	}
	d.emit(Event{Kind: Answer, ID: id, Text: choice})
	return nil
}

func (d *Claude) SetModel(model string) error {
	var value any // null goes back to Claude Code's own default
	if model != "" {
		if err := CheckModel(model); err != nil {
			return err
		}
		value = model
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_, err := d.request(ctx, map[string]any{"subtype": "set_model", "model": value})
	return err
}

func (d *Claude) Conversation() string {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.session
}

func (d *Claude) Close() error {
	d.mu.Lock()
	d.closed = true
	d.mu.Unlock()
	d.c.close()
	return nil
}

// begin marks a turn as running.
func (d *Claude) begin() error {
	d.mu.Lock()
	defer d.mu.Unlock()
	select {
	case <-d.c.done:
		return ErrClosed
	default:
	}
	switch {
	case d.closed:
		return ErrClosed
	case d.busy:
		return ErrBusy
	}
	d.busy = true
	return nil
}

// run reads what Claude Code says until it ends.
func (d *Claude) run() {
	d.c.read(d.line)
	d.mu.Lock()
	busy, closed := d.busy, d.closed
	d.busy = false
	d.mu.Unlock()
	if closed {
		return
	}
	if busy {
		d.emit(Event{Kind: Problem, Text: lang.T("Claude Code وقف: ", "Claude Code stopped: ") + lang.Isolate(d.c.why())})
		d.emit(Event{Kind: Done, Text: Failed})
	}
	d.emit(Event{Kind: Ended})
}

// request asks Claude Code something about itself and waits for the answer.
func (d *Claude) request(ctx context.Context, body map[string]any) (json.RawMessage, error) {
	reply := make(chan claudeReply, 1)
	d.mu.Lock()
	d.requests++
	id := fmt.Sprintf("studio-%d", d.requests)
	d.waiting[id] = reply
	d.mu.Unlock()
	defer func() {
		d.mu.Lock()
		delete(d.waiting, id)
		d.mu.Unlock()
	}()
	if err := d.c.send(map[string]any{"type": "control_request", "request_id": id, "request": body}); err != nil {
		return nil, err
	}
	select {
	case r := <-reply:
		if r.Subtype == "error" {
			return nil, errors.New(r.Error)
		}
		return r.Response, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-d.c.done:
		return nil, ErrClosed
	}
}

// line handles one message from Claude Code.
func (d *Claude) line(data []byte) {
	var m struct {
		Type      string          `json:"type"`
		Subtype   string          `json:"subtype"`
		SessionID string          `json:"session_id"`
		Parent    *string         `json:"parent_tool_use_id"` // set for a helper's messages
		Event     json.RawMessage `json:"event"`
		Message   json.RawMessage `json:"message"`
		RequestID string          `json:"request_id"`
		Request   json.RawMessage `json:"request"`
		Response  json.RawMessage `json:"response"`
	}
	if json.Unmarshal(data, &m) != nil {
		return // not one of its messages
	}
	switch m.Type {
	case "control_response":
		var r claudeReply
		if json.Unmarshal(m.Response, &r) != nil {
			return
		}
		d.mu.Lock()
		reply := d.waiting[r.RequestID]
		delete(d.waiting, r.RequestID)
		d.mu.Unlock()
		if reply != nil {
			reply <- r
		}
	case "control_request":
		d.asked(m.RequestID, m.Request)
	case "control_cancel_request":
		d.mu.Lock()
		_, waiting := d.asks[m.RequestID]
		delete(d.asks, m.RequestID)
		d.mu.Unlock()
		if waiting {
			d.emit(Event{Kind: Answer, ID: m.RequestID, Text: No})
		}
	case "system":
		if m.Subtype == "init" && m.SessionID != "" {
			d.mu.Lock()
			d.session = m.SessionID
			d.mu.Unlock()
		}
	case "stream_event":
		if m.Parent == nil {
			d.piece(m.Event)
		}
	case "assistant":
		d.assistant(m.Message, m.Parent != nil)
	case "user":
		d.results(m.Message)
	case "result":
		d.result(data)
	}
}

// piece shows a reply as it is written.
func (d *Claude) piece(raw json.RawMessage) {
	var e struct {
		Type    string `json:"type"`
		Index   int    `json:"index"`
		Message struct {
			ID string `json:"id"`
		} `json:"message"`
		Delta struct {
			Type     string `json:"type"`
			Text     string `json:"text"`
			Thinking string `json:"thinking"`
		} `json:"delta"`
	}
	if json.Unmarshal(raw, &e) != nil {
		return
	}
	d.mu.Lock()
	if e.Type == "message_start" {
		d.message = e.Message.ID
	}
	var event Event
	switch e.Delta.Type {
	case "text_delta":
		event = Event{Kind: Text, Text: e.Delta.Text}
	case "thinking_delta":
		event = Event{Kind: Thought, Text: e.Delta.Thinking}
	}
	if event.Text != "" {
		event.ID = fmt.Sprintf("%s-%d", d.message, e.Index)
		d.streamed[d.message] = true
	}
	d.mu.Unlock()
	if event.Text != "" {
		d.emit(event)
	}
}

// assistant handles a finished part of a reply: what it does, and its text if
// that did not already arrive in pieces.
func (d *Claude) assistant(raw json.RawMessage, fromHelper bool) {
	var m struct {
		ID      string `json:"id"`
		Content []struct {
			Type     string          `json:"type"`
			Text     string          `json:"text"`
			Thinking string          `json:"thinking"`
			ID       string          `json:"id"`
			Name     string          `json:"name"`
			Input    json.RawMessage `json:"input"`
		} `json:"content"`
	}
	if json.Unmarshal(raw, &m) != nil {
		return
	}
	var events []Event
	d.mu.Lock()
	for _, block := range m.Content {
		switch {
		case block.Type == "tool_use":
			act := claudeAct(d.dir, block.Name, block.Input)
			act.Status = Running
			d.acts[block.ID] = act
			events = append(events, Event{Kind: Action, ID: block.ID, Act: &act})
		case fromHelper || d.streamed[m.ID]:
		case block.Type == "text" && block.Text != "":
			events = append(events, Event{Kind: Text, ID: m.ID, Text: block.Text})
		case block.Type == "thinking" && block.Thinking != "":
			events = append(events, Event{Kind: Thought, ID: m.ID, Text: block.Thinking})
		}
	}
	d.mu.Unlock()
	for _, e := range events {
		d.emit(e)
	}
}

// results handles what came out of the things it did.
func (d *Claude) results(raw json.RawMessage) {
	var m struct {
		Content json.RawMessage `json:"content"`
	}
	var blocks []struct {
		Type      string          `json:"type"`
		ToolUseID string          `json:"tool_use_id"`
		Content   json.RawMessage `json:"content"`
		IsError   bool            `json:"is_error"`
	}
	if json.Unmarshal(raw, &m) != nil || json.Unmarshal(m.Content, &blocks) != nil {
		return // our own message, sent back
	}
	for _, block := range blocks {
		if block.Type != "tool_result" {
			continue
		}
		d.mu.Lock()
		act, known := d.acts[block.ToolUseID]
		delete(d.acts, block.ToolUseID)
		d.mu.Unlock()
		if !known {
			continue
		}
		switch {
		case act.Status == Declined:
		case block.IsError:
			act.Status = Broke
		default:
			act.Status = Finished
		}
		// For a change to a file, the change says more than "file updated".
		if act.Kind == "run" || act.Kind == "search" || act.Status == Broke {
			act.Detail = clip(textOf(block.Content), maxDetail)
		}
		d.emit(Event{Kind: Action, ID: block.ToolUseID, Act: &act})
	}
}

// asked handles a request from Claude Code: whether it may do something.
func (d *Claude) asked(id string, raw json.RawMessage) {
	var r struct {
		Subtype     string          `json:"subtype"`
		ToolName    string          `json:"tool_name"`
		Input       json.RawMessage `json:"input"`
		Suggestions json.RawMessage `json:"permission_suggestions"`
		ToolUseID   string          `json:"tool_use_id"`
	}
	if json.Unmarshal(raw, &r) != nil || r.Subtype != "can_use_tool" {
		d.c.send(map[string]any{
			"type":     "control_response",
			"response": map[string]any{"subtype": "error", "request_id": id, "error": "not supported by Doyen Studio"},
		})
		return
	}
	act := claudeAct(d.dir, r.ToolName, r.Input)
	d.mu.Lock()
	d.asks[id] = claudeAsk{tool: r.ToolUseID, input: r.Input, suggestions: r.Suggestions}
	d.mu.Unlock()
	d.emit(Event{Kind: Question, ID: id, Act: &act, Always: hasEntries(r.Suggestions)})
}

// result ends a turn.
func (d *Claude) result(data []byte) {
	var r struct {
		Subtype string   `json:"subtype"`
		IsError bool     `json:"is_error"`
		Result  string   `json:"result"`
		Errors  []string `json:"errors"`
		Cost    float64  `json:"total_cost_usd"`
		Usage   struct {
			Input         int `json:"input_tokens"`
			Output        int `json:"output_tokens"`
			CacheCreation int `json:"cache_creation_input_tokens"`
			CacheRead     int `json:"cache_read_input_tokens"`
		} `json:"usage"`
	}
	if json.Unmarshal(data, &r) != nil {
		return
	}
	used := Usage{
		Input:  r.Usage.Input + r.Usage.CacheCreation + r.Usage.CacheRead,
		Cached: r.Usage.CacheRead,
		Output: r.Usage.Output,
	}
	d.mu.Lock()
	if r.Cost > d.cost {
		used.Cost, d.cost = r.Cost-d.cost, r.Cost
	}
	stopped := d.stopping
	d.busy, d.stopping = false, false
	d.mu.Unlock()

	if used.Input+used.Output > 0 {
		d.emit(Event{Kind: Tokens, Usage: &used})
	}
	state := OK
	switch {
	case stopped:
		state = Stopped
	case r.IsError || (r.Subtype != "" && r.Subtype != "success"):
		state = Failed
		d.emit(Event{Kind: Problem, Text: claudeProblem(r.Subtype, cmp.Or(r.Result, strings.Join(r.Errors, "\n")))})
	}
	d.emit(Event{Kind: Done, Text: state})
}

// claudeProblem says what went wrong in plain words where it can.
func claudeProblem(subtype, text string) string {
	lower := strings.ToLower(text)
	for _, sign := range []string{"invalid api key", "invalid x-api-key", "authentication_error", "api error: 401"} {
		if strings.Contains(lower, sign) {
			return lang.T("مفتاح الـ API مش مقبول. راجعه في الإعدادات.", "The API key was not accepted. Check it in Settings.")
		}
	}
	if subtype == "error_max_turns" {
		return lang.T("وقف بعد خطوات كتير. ابعت «كمّل» عشان يكمّل.", "It stopped after many steps. Send “continue” to go on.")
	}
	if text == "" {
		return lang.T("حصلت مشكلة", "Something went wrong") + " (" + lang.Isolate(subtype) + ")"
	}
	return text
}

// claudeAct describes one of Claude Code's tools in a few words.
func claudeAct(dir, tool string, raw json.RawMessage) Act {
	var in struct {
		Command      string `json:"command"`
		Description  string `json:"description"`
		FilePath     string `json:"file_path"`
		NotebookPath string `json:"notebook_path"`
		Path         string `json:"path"`
		Content      string `json:"content"`
		OldString    string `json:"old_string"`
		NewString    string `json:"new_string"`
		Edits        []struct {
			OldString string `json:"old_string"`
			NewString string `json:"new_string"`
		} `json:"edits"`
		Pattern string `json:"pattern"`
		URL     string `json:"url"`
		Query   string `json:"query"`
	}
	json.Unmarshal(raw, &in) // what is missing stays empty
	file := within(dir, cmp.Or(in.FilePath, in.NotebookPath, in.Path))
	switch tool {
	case "Bash", "PowerShell":
		// The whole command is in Detail: a yes must be to all of it.
		return Act{Kind: "run", Title: oneLine(in.Command), Detail: clip(in.Command, maxDetail)}
	case "Read", "LS":
		return Act{Kind: "read", Title: file}
	case "Write":
		return Act{Kind: "edit", Title: file, Detail: changes("", in.Content)}
	case "Edit":
		return Act{Kind: "edit", Title: file, Detail: changes(in.OldString, in.NewString)}
	case "MultiEdit":
		var all strings.Builder
		for _, e := range in.Edits {
			all.WriteString(changes(e.OldString, e.NewString))
		}
		return Act{Kind: "edit", Title: file, Detail: clip(all.String(), maxDetail)}
	case "NotebookEdit":
		return Act{Kind: "edit", Title: file}
	case "Glob", "Grep":
		return Act{Kind: "search", Title: oneLine(in.Pattern)}
	case "WebFetch":
		return Act{Kind: "web", Title: in.URL}
	case "WebSearch":
		return Act{Kind: "web", Title: oneLine(in.Query)}
	case "Task", "Agent":
		return Act{Kind: "other", Title: oneLine(cmp.Or(in.Description, tool))}
	}
	return Act{Kind: "other", Title: tool, Detail: clip(string(raw), maxDetail)}
}

// textOf reads a tool's output, which is a string or a list of blocks.
func textOf(raw json.RawMessage) string {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text
	}
	var blocks []struct {
		Text string `json:"text"`
	}
	json.Unmarshal(raw, &blocks)
	var all []string
	for _, b := range blocks {
		if b.Text != "" {
			all = append(all, b.Text)
		}
	}
	return strings.Join(all, "\n")
}

// hasEntries reports whether raw is a list with something in it.
func hasEntries(raw json.RawMessage) bool {
	var list []json.RawMessage
	return json.Unmarshal(raw, &list) == nil && len(list) > 0
}
