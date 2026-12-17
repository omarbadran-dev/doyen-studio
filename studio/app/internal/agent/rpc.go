package agent

import (
	"context"
	"encoding/json"
	"strconv"
	"sync"
)

// peer speaks JSON-RPC with a program: requests go both ways, one message per
// line. Codex leaves out the "jsonrpc" field; the Agent Client Protocol needs it.
type peer struct {
	c       *child
	version string

	// Called one at a time, in the order the program sent them. Neither may
	// wait for an answer from the program, or nothing more would be read.
	notified  func(method string, params json.RawMessage)
	requested func(id json.RawMessage, method string, params json.RawMessage)

	mu      sync.Mutex
	next    int
	waiting map[int]chan rpcMessage
}

type rpcMessage struct {
	JSONRPC string          `json:"jsonrpc,omitempty"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method,omitempty"`
	Params  json.RawMessage `json:"params,omitempty"`
	Result  json.RawMessage `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (e *rpcError) Error() string { return e.Message }

func newPeer(c *child, version string, notified func(string, json.RawMessage), requested func(json.RawMessage, string, json.RawMessage)) *peer {
	return &peer{c: c, version: version, notified: notified, requested: requested, waiting: map[int]chan rpcMessage{}}
}

// run reads until the program ends. It runs in its own goroutine.
func (p *peer) run() { p.c.read(p.line) }

func (p *peer) line(data []byte) {
	var m rpcMessage
	if json.Unmarshal(data, &m) != nil {
		return
	}
	switch {
	case m.Method != "" && m.ID != nil:
		p.requested(m.ID, m.Method, m.Params)
	case m.Method != "":
		p.notified(m.Method, m.Params)
	case m.ID != nil:
		id, err := strconv.Atoi(string(m.ID))
		if err != nil {
			return
		}
		p.mu.Lock()
		reply := p.waiting[id]
		delete(p.waiting, id)
		p.mu.Unlock()
		if reply != nil {
			reply <- m
		}
	}
}

// call asks the program something and waits for the answer.
func (p *peer) call(ctx context.Context, method string, params, result any) error {
	reply := make(chan rpcMessage, 1)
	p.mu.Lock()
	p.next++
	id := p.next
	p.waiting[id] = reply
	p.mu.Unlock()
	defer func() {
		p.mu.Lock()
		delete(p.waiting, id)
		p.mu.Unlock()
	}()
	if err := p.send(rpcMessage{ID: json.RawMessage(strconv.Itoa(id)), Method: method}, params); err != nil {
		return err
	}
	var m rpcMessage
	select {
	case m = <-reply:
	case <-ctx.Done():
		return ctx.Err()
	case <-p.c.done:
		select {
		case m = <-reply: // it answered, then ended
		default:
			return ErrClosed
		}
	}
	if m.Error != nil {
		return m.Error
	}
	if result == nil || len(m.Result) == 0 {
		return nil
	}
	return json.Unmarshal(m.Result, result)
}

// notify tells the program something that needs no answer.
func (p *peer) notify(method string, params any) error {
	return p.send(rpcMessage{Method: method}, params)
}

// respond answers a request the program made.
func (p *peer) respond(id json.RawMessage, result any) error {
	encoded, err := json.Marshal(result)
	if err != nil {
		return err
	}
	return p.c.send(rpcMessage{JSONRPC: p.version, ID: id, Result: encoded})
}

// refuse answers a request Studio does not handle.
func (p *peer) refuse(id json.RawMessage) error {
	return p.c.send(rpcMessage{JSONRPC: p.version, ID: id, Error: &rpcError{Code: -32601, Message: "not supported by Doyen Studio"}})
}

func (p *peer) send(m rpcMessage, params any) error {
	m.JSONRPC = p.version
	if params != nil {
		encoded, err := json.Marshal(params)
		if err != nil {
			return err
		}
		m.Params = encoded
	}
	return p.c.send(m)
}
