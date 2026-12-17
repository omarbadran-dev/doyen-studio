package agent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// CodexOptions is how a conversation with Codex starts.
type CodexOptions struct {
	Program string
	Dir     string
	Env     []string
	Model   string // "" is Codex's own default
	Version string // of Studio
	Emit    func(Event)
}

// Codex talks to "codex app-server", the interface OpenAI offers to apps that
// build their own screens on Codex, signed in with the person's ChatGPT plan.
// https://learn.chatgpt.com/docs/app-server
type Codex struct {
	dir  string
	emit func(Event)
	p    *peer

	mu       sync.Mutex
	thread   string
	turn     string
	model    string
	acts     map[string]Act      // by item id
	streamed map[string]bool     // replies that arrived in pieces
	asks     map[string]codexAsk // by question id
	total    codexTokens         // used so far in the thread
	before   codexTokens         // when this turn began
	logins   map[string]chan error
	limits   Limits
	busy     bool
	stopping bool
	closed   bool
}

type codexAsk struct{ request json.RawMessage }

type codexTokens struct {
	Input  int `json:"inputTokens"`
	Cached int `json:"cachedInputTokens"`
	Output int `json:"outputTokens"`
}

// Account is who Codex is signed in as. Studio never sees the token.
type Account struct {
	SignedIn bool   `json:"signedIn"`
	Kind     string `json:"kind"` // chatgpt, apiKey or another
	Plan     string `json:"plan"`
}

// Model is one the person can choose.
type Model struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

// Limit is how much of one usage window of a plan is used.
type Limit struct {
	Used    float64 `json:"usedPercent"`
	Minutes int     `json:"windowDurationMins"` // how long the window is
	Resets  int64   `json:"resetsAt"`           // Unix time
}

// Limits are the two windows ChatGPT plans have.
type Limits struct {
	Primary   *Limit `json:"primary"`
	Secondary *Limit `json:"secondary"`
}

// StartCodex runs the app server and greets it. The conversation itself starts
// with the first message.
func StartCodex(ctx context.Context, o CodexOptions) (*Codex, error) {
	if o.Model != "" {
		if err := CheckModel(o.Model); err != nil {
			return nil, err
		}
	}
	c, err := startChild(o.Program, []string{"app-server"}, o.Dir, o.Env)
	if err != nil {
		return nil, fmt.Errorf(lang.F("مش قادر أشغّل Codex: %w", "Cannot start Codex: %w"), err)
	}
	d := &Codex{
		dir: o.Dir, emit: o.Emit, model: o.Model,
		acts: map[string]Act{}, streamed: map[string]bool{}, asks: map[string]codexAsk{}, logins: map[string]chan error{},
	}
	d.p = newPeer(c, "", d.notified, d.requested)
	go d.run()
	hello := map[string]any{"clientInfo": map[string]string{"name": "doyen_studio", "title": "Doyen Studio", "version": o.Version}}
	err = d.p.call(ctx, "initialize", hello, nil)
	if err == nil {
		err = d.p.notify("initialized", map[string]any{})
	}
	if err != nil {
		why := c.why()
		d.Close()
		if why == "" {
			why = err.Error()
		}
		return nil, fmt.Errorf(lang.F("Codex مردّش: %s", "Codex did not answer: %s"), why)
	}
	return d, nil
}

// Account asks who is signed in.
func (d *Codex) Account(ctx context.Context) (Account, error) {
	var r struct {
		Account *struct {
			Type     string `json:"type"`
			PlanType string `json:"planType"`
		} `json:"account"`
		RequiresAuth bool `json:"requiresOpenaiAuth"`
	}
	if err := d.p.call(ctx, "account/read", map[string]any{"refreshToken": false}, &r); err != nil {
		return Account{}, err
	}
	if r.Account == nil {
		return Account{SignedIn: !r.RequiresAuth}, nil
	}
	return Account{SignedIn: true, Kind: r.Account.Type, Plan: r.Account.PlanType}, nil
}

// SignIn starts "Sign in with ChatGPT". It returns OpenAI's page to open in the
// browser; wait returns once the person has finished there. Codex keeps the
// login itself.
func (d *Codex) SignIn(ctx context.Context) (page string, wait func(context.Context) error, err error) {
	var r struct {
		LoginID string `json:"loginId"`
		AuthURL string `json:"authUrl"`
	}
	if err := d.p.call(ctx, "account/login/start", map[string]any{"type": "chatgpt"}, &r); err != nil {
		return "", nil, err
	}
	if u, err := url.Parse(r.AuthURL); err != nil || u.Scheme != "https" {
		return "", nil, errors.New(lang.T("Codex بعت لينك دخول غريب", "Codex sent a sign-in link that is not secure"))
	}
	done := d.login(r.LoginID)
	return r.AuthURL, func(ctx context.Context) error {
		select {
		case err := <-done:
			return err
		case <-ctx.Done():
			return errors.New(lang.T("الدخول مكملش", "The sign-in was not finished"))
		case <-d.p.c.done:
			return ErrClosed
		}
	}, nil
}

// Models lists the models the account can use.
func (d *Codex) Models(ctx context.Context) ([]Model, error) {
	var r struct {
		Data []struct {
			ID     string `json:"id"`
			Model  string `json:"model"`
			Name   string `json:"displayName"`
			Hidden bool   `json:"hidden"`
		} `json:"data"`
	}
	if err := d.p.call(ctx, "model/list", map[string]any{}, &r); err != nil {
		return nil, err
	}
	var models []Model
	for _, m := range r.Data {
		if !m.Hidden && m.Model != "" {
			models = append(models, Model{ID: m.Model, Label: m.Name})
		}
	}
	return models, nil
}

// LastLimits is what Codex last said about the plan, without asking again.
func (d *Codex) LastLimits() Limits {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.limits
}

// Limits asks how much of the plan is used.
func (d *Codex) Limits(ctx context.Context) (Limits, error) {
	var r struct {
		RateLimits Limits `json:"rateLimits"`
	}
	if err := d.p.call(ctx, "account/rateLimits/read", map[string]any{}, &r); err != nil {
		return Limits{}, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	d.limits = r.RateLimits
	return d.limits, nil
}

func (d *Codex) Send(m Message) error {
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
	d.before = d.total
	d.mu.Unlock()

	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	if err := d.startTurn(ctx, m); err != nil {
		d.mu.Lock()
		d.busy = false
		d.mu.Unlock()
		return err
	}
	return nil
}

func (d *Codex) startTurn(ctx context.Context, m Message) error {
	d.mu.Lock()
	thread, model := d.thread, d.model
	d.mu.Unlock()
	if thread == "" {
		// Codex works inside the project and asks before anything else.
		params := map[string]any{"cwd": d.dir, "approvalPolicy": "on-request", "sandbox": "workspace-write"}
		if model != "" {
			params["model"] = model
		}
		var r struct {
			Thread struct {
				ID string `json:"id"`
			} `json:"thread"`
		}
		if err := d.p.call(ctx, "thread/start", params, &r); err != nil {
			return err
		}
		thread = r.Thread.ID
		d.mu.Lock()
		d.thread = thread
		d.mu.Unlock()
	}
	var files []string
	input := []map[string]any{}
	for _, f := range m.Files {
		switch strings.ToLower(filepath.Ext(f)) {
		case ".png", ".jpg", ".jpeg", ".gif", ".webp":
			input = append(input, map[string]any{"type": "localImage", "path": filepath.Join(d.dir, filepath.FromSlash(f))})
		default:
			files = append(files, f)
		}
	}
	input = slices.Insert(input, 0, map[string]any{"type": "text", "text": attached(m.Text, files)})
	params := map[string]any{"threadId": thread, "input": input}
	if model != "" {
		params["model"] = model
	}
	var r struct {
		Turn struct {
			ID string `json:"id"`
		} `json:"turn"`
	}
	if err := d.p.call(ctx, "turn/start", params, &r); err != nil {
		return err
	}
	d.mu.Lock()
	d.turn = r.Turn.ID
	d.mu.Unlock()
	return nil
}

func (d *Codex) Stop() error {
	d.mu.Lock()
	thread, turn, busy := d.thread, d.turn, d.busy
	d.stopping = busy
	asks := d.asks
	d.asks = map[string]codexAsk{}
	d.mu.Unlock()
	if !busy {
		return nil
	}
	for id, ask := range asks {
		d.p.respond(ask.request, map[string]any{"decision": "cancel"})
		d.emit(Event{Kind: Answer, ID: id, Text: No})
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return d.p.call(ctx, "turn/interrupt", map[string]any{"threadId": thread, "turnId": turn}, nil)
}

func (d *Codex) Reply(id, choice string) error {
	decision, ok := map[string]string{Yes: "accept", Always: "acceptForSession", No: "decline"}[choice]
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
	if err := d.p.respond(ask.request, map[string]any{"decision": decision}); err != nil {
		return err
	}
	d.emit(Event{Kind: Answer, ID: id, Text: choice})
	return nil
}

func (d *Codex) SetModel(model string) error {
	if model != "" {
		if err := CheckModel(model); err != nil {
			return err
		}
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	d.model = model
	return nil
}

func (d *Codex) Conversation() string {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.thread
}

func (d *Codex) Close() error {
	d.mu.Lock()
	d.closed = true
	d.mu.Unlock()
	d.p.c.close()
	return nil
}

func (d *Codex) run() {
	d.p.run()
	d.mu.Lock()
	busy, closed := d.busy, d.closed
	d.busy = false
	d.mu.Unlock()
	if closed {
		return
	}
	if busy {
		d.emit(Event{Kind: Problem, Text: lang.T("Codex وقف: ", "Codex stopped: ") + d.p.c.why()})
		d.emit(Event{Kind: Done, Text: Failed})
	}
	d.emit(Event{Kind: Ended})
}

// login is where the result of one sign-in arrives.
func (d *Codex) login(id string) chan error {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.logins[id] == nil {
		d.logins[id] = make(chan error, 1)
	}
	return d.logins[id]
}

func (d *Codex) notified(method string, params json.RawMessage) {
	switch method {
	case "item/agentMessage/delta":
		d.piece(Text, params)
	case "item/reasoning/summaryTextDelta", "item/reasoning/textDelta":
		d.piece(Thought, params)
	case "item/started":
		d.item(params, false)
	case "item/completed":
		d.item(params, true)
	case "thread/tokenUsage/updated":
		var n struct {
			Usage struct {
				Total codexTokens `json:"total"`
			} `json:"tokenUsage"`
		}
		if json.Unmarshal(params, &n) == nil {
			d.mu.Lock()
			d.total = n.Usage.Total
			d.mu.Unlock()
		}
	case "turn/completed":
		d.completed(params)
	case "error":
		var n struct {
			Error struct {
				Message string `json:"message"`
			} `json:"error"`
			WillRetry bool `json:"willRetry"`
		}
		if json.Unmarshal(params, &n) == nil && !n.WillRetry && n.Error.Message != "" {
			d.emit(Event{Kind: Problem, Text: n.Error.Message})
		}
	case "account/login/completed":
		var n struct {
			LoginID string `json:"loginId"`
			Success bool   `json:"success"`
			Error   string `json:"error"`
		}
		if json.Unmarshal(params, &n) != nil {
			return
		}
		var result error
		if !n.Success {
			result = errors.New(lang.T("الدخول فشل: ", "The sign-in failed: ") + n.Error)
		}
		select {
		case d.login(n.LoginID) <- result:
		default:
		}
	case "account/rateLimits/updated":
		var n struct {
			RateLimits Limits `json:"rateLimits"`
		}
		if json.Unmarshal(params, &n) == nil {
			d.mu.Lock()
			d.limits = n.RateLimits
			d.mu.Unlock()
		}
	}
}

// piece shows a reply as it is written.
func (d *Codex) piece(kind string, params json.RawMessage) {
	var n struct {
		ItemID string `json:"itemId"`
		Delta  string `json:"delta"`
	}
	if json.Unmarshal(params, &n) != nil || n.Delta == "" {
		return
	}
	d.mu.Lock()
	d.streamed[n.ItemID] = true
	d.mu.Unlock()
	d.emit(Event{Kind: kind, ID: n.ItemID, Text: n.Delta})
}

type codexItem struct {
	Type    string `json:"type"`
	ID      string `json:"id"`
	Text    string `json:"text"`
	Status  string `json:"status"`
	Command string `json:"command"`
	Output  string `json:"aggregatedOutput"`
	Changes []struct {
		Path string `json:"path"`
		Diff string `json:"diff"`
	} `json:"changes"`
	Server string `json:"server"`
	Tool   string `json:"tool"`
	Query  string `json:"query"`
}

// item shows something Codex does, as it starts and when it ends.
func (d *Codex) item(params json.RawMessage, completed bool) {
	var n struct {
		Item codexItem `json:"item"`
	}
	if json.Unmarshal(params, &n) != nil {
		return
	}
	item := n.Item
	var act Act
	switch item.Type {
	case "agentMessage":
		d.mu.Lock()
		streamed := d.streamed[item.ID]
		d.mu.Unlock()
		if completed && !streamed && item.Text != "" {
			d.emit(Event{Kind: Text, ID: item.ID, Text: item.Text})
		}
		return
	case "commandExecution":
		act = Act{Kind: "run", Title: oneLine(item.Command), Detail: clip(item.Command, maxDetail)}
		if completed {
			act.Detail = clip(item.Output, maxDetail)
		}
	case "fileChange":
		var paths []string
		var diffs strings.Builder
		for _, c := range item.Changes {
			paths = append(paths, within(d.dir, c.Path))
			diffs.WriteString(c.Diff + "\n")
		}
		act = Act{Kind: "edit", Title: strings.Join(paths, ", "), Detail: clip(strings.TrimSpace(diffs.String()), maxDetail)}
	case "mcpToolCall":
		act = Act{Kind: "other", Title: item.Server + " " + item.Tool}
	case "webSearch":
		act = Act{Kind: "web", Title: oneLine(item.Query)}
	default:
		return
	}
	switch {
	case item.Status == "failed":
		act.Status = Broke
	case item.Status == "declined":
		act.Status = Declined
	case completed:
		act.Status = Finished
	default:
		act.Status = Running
	}
	d.mu.Lock()
	d.acts[item.ID] = act
	d.mu.Unlock()
	d.emit(Event{Kind: Action, ID: item.ID, Act: &act})
}

func (d *Codex) completed(params json.RawMessage) {
	var n struct {
		Turn struct {
			Status string `json:"status"`
			Error  *struct {
				Message string `json:"message"`
			} `json:"error"`
		} `json:"turn"`
	}
	if json.Unmarshal(params, &n) != nil {
		return
	}
	d.mu.Lock()
	used := Usage{Input: d.total.Input - d.before.Input, Cached: d.total.Cached - d.before.Cached, Output: d.total.Output - d.before.Output}
	stopped := d.stopping
	d.busy, d.stopping = false, false
	d.mu.Unlock()
	if used.Input+used.Output > 0 {
		d.emit(Event{Kind: Tokens, Usage: &used})
	}
	state := OK
	switch {
	case n.Turn.Status == "interrupted" || stopped:
		state = Stopped
	case n.Turn.Status == "failed":
		state = Failed
		if n.Turn.Error != nil {
			d.emit(Event{Kind: Problem, Text: n.Turn.Error.Message})
		}
	}
	d.emit(Event{Kind: Done, Text: state})
}

// requested handles Codex asking before it does something.
func (d *Codex) requested(id json.RawMessage, method string, params json.RawMessage) {
	var r struct {
		ItemID  string `json:"itemId"`
		Command string `json:"command"`
		Reason  string `json:"reason"`
	}
	json.Unmarshal(params, &r)
	d.mu.Lock()
	act := d.acts[r.ItemID]
	d.mu.Unlock()
	switch method {
	case "item/commandExecution/requestApproval":
		if r.Command != "" {
			act = Act{Kind: "run", Title: oneLine(r.Command), Detail: clip(r.Command, maxDetail)}
		}
	case "item/fileChange/requestApproval":
		if act.Kind == "" {
			act = Act{Kind: "edit", Title: lang.T("تغيير في الملفات", "A change to files")}
		}
	default:
		d.p.refuse(id)
		return
	}
	act.Status = ""
	if r.Reason != "" {
		act.Detail = strings.TrimSpace(r.Reason + "\n\n" + act.Detail)
	}
	question := "codex-" + string(id)
	d.mu.Lock()
	d.asks[question] = codexAsk{request: id}
	d.mu.Unlock()
	d.emit(Event{Kind: Question, ID: question, Act: &act, Always: true})
}
