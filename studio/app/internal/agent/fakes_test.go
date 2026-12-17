package agent

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"
)

// The tests run this same test program as a stand-in for each tool, told which
// one by FAKE_AGENT. Each speaks the part of the protocol Studio uses.
func TestMain(m *testing.M) {
	switch os.Getenv("FAKE_AGENT") {
	case "claude":
		fakeClaude()
	case "codex":
		fakeCodex()
	case "acp":
		fakeACP()
	default:
		os.Exit(m.Run())
	}
}

type object = map[string]any

// lines calls handle with each JSON message on the input, until it closes.
func lines(handle func(msg object, raw []byte)) {
	in := bufio.NewScanner(os.Stdin)
	in.Buffer(make([]byte, 1<<20), 1<<20)
	for in.Scan() {
		var msg object
		if json.Unmarshal(in.Bytes(), &msg) == nil {
			handle(msg, in.Bytes())
		}
	}
}

func say(message any) {
	data, _ := json.Marshal(message)
	fmt.Println(string(data))
}

// at walks into nested objects: at(msg, "request", "subtype").
func at(value any, path ...string) any {
	for _, key := range path {
		m, _ := value.(object)
		value = m[key]
	}
	return value
}

func text(value any, path ...string) string {
	s, _ := at(value, path...).(string)
	return s
}

func fakeClaude() {
	if file := os.Getenv("FAKE_ARGS"); file != "" {
		os.WriteFile(file, []byte(strings.Join(os.Args[1:], "\n")), 0o600)
	}
	result := func(subtype string, failed bool) {
		say(object{"type": "result", "subtype": subtype, "is_error": failed, "session_id": "sess-1", "total_cost_usd": 0.5,
			"usage": object{"input_tokens": 10, "output_tokens": 5, "cache_read_input_tokens": 100}})
	}
	lines(func(msg object, _ []byte) {
		switch msg["type"] {
		case "control_request":
			subtype := text(msg, "request", "subtype")
			// Note it down before answering: the test looks as soon as it hears back.
			if subtype == "set_model" {
				os.WriteFile(os.Getenv("FAKE_ARGS")+".model", []byte(text(msg, "request", "model")), 0o600)
			}
			say(object{"type": "control_response", "response": object{"subtype": "success", "request_id": msg["request_id"], "response": object{}}})
			if subtype == "interrupt" {
				result("error_during_execution", true)
			}
		case "user":
			prompt := text(msg, "message", "content")
			say(object{"type": "system", "subtype": "init", "session_id": "sess-1"})
			if strings.Contains(prompt, "crash") {
				fmt.Fprintln(os.Stderr, "boom: out of memory")
				os.Exit(3)
			}
			say(object{"type": "stream_event", "parent_tool_use_id": nil, "event": object{"type": "message_start", "message": object{"id": "msg_1"}}})
			say(object{"type": "stream_event", "parent_tool_use_id": nil, "event": object{"type": "content_block_delta", "index": 0, "delta": object{"type": "text_delta", "text": "Running the tests. "}}})
			if strings.Contains(prompt, "wait") {
				return
			}
			// The same text again, whole: it must not show twice.
			say(object{"type": "assistant", "message": object{"id": "msg_1", "content": []any{object{"type": "text", "text": "Running the tests. "}}}})
			say(object{"type": "assistant", "message": object{"id": "msg_1", "content": []any{object{"type": "tool_use", "id": "toolu_1", "name": "Bash", "input": object{"command": "npm test\nnpm run lint"}}}}})
			say(object{"type": "control_request", "request_id": "perm-1", "request": object{"subtype": "can_use_tool", "tool_name": "Bash", "tool_use_id": "toolu_1",
				"input": object{"command": "npm test\nnpm run lint"}, "permission_suggestions": []any{object{"type": "addRules"}}}})
		case "control_response":
			behaviour := text(msg, "response", "response", "behavior")
			output := fmt.Sprintf("%s, rules=%v", behaviour, at(msg, "response", "response", "updatedPermissions") != nil)
			say(object{"type": "user", "message": object{"role": "user", "content": []any{object{"type": "tool_result", "tool_use_id": "toolu_1", "content": output, "is_error": behaviour == "deny"}}}})
			result("success", false)
		}
	})
}

func fakeCodex() {
	reply := func(msg object, result any) { say(object{"id": msg["id"], "result": result}) }
	notify := func(method string, params any) { say(object{"method": method, "params": params}) }
	lines(func(msg object, raw []byte) {
		if strings.Contains(string(raw), `"jsonrpc"`) {
			fmt.Fprintln(os.Stderr, "app-server messages have no jsonrpc field")
			os.Exit(1)
		}
		switch msg["method"] {
		case "initialize":
			reply(msg, object{"userAgent": "fake"})
		case "account/read":
			reply(msg, object{"account": nil, "requiresOpenaiAuth": true})
		case "account/login/start":
			reply(msg, object{"type": "chatgpt", "loginId": "login-1", "authUrl": "https://auth.openai.com/fake"})
			notify("account/login/completed", object{"loginId": "login-1", "success": true})
		case "model/list":
			reply(msg, object{"data": []any{
				object{"id": "a", "model": "gpt-6.2-sol", "displayName": "GPT-6.2 Sol"},
				object{"id": "b", "model": "internal", "displayName": "Internal", "hidden": true},
			}})
		case "account/rateLimits/read":
			reply(msg, object{"rateLimits": object{"primary": object{"usedPercent": 42, "windowDurationMins": 300, "resetsAt": 1790000000}, "secondary": nil}})
		case "thread/start":
			if text(msg, "params", "approvalPolicy") != "on-request" {
				fmt.Fprintln(os.Stderr, "wrong approval policy")
				os.Exit(1)
			}
			reply(msg, object{"thread": object{"id": "thread-1"}})
		case "turn/start":
			reply(msg, object{"turn": object{"id": "turn-1", "status": "inProgress"}})
			notify("turn/started", object{"turn": object{"id": "turn-1"}})
			notify("item/started", object{"item": object{"type": "commandExecution", "id": "item-1", "command": "npm test", "status": "inProgress"}})
			say(object{"id": 900, "method": "item/commandExecution/requestApproval", "params": object{"itemId": "item-1", "command": "npm test", "reason": "to check the change"}})
		case "turn/interrupt":
			reply(msg, object{})
			notify("turn/completed", object{"turn": object{"id": "turn-1", "status": "interrupted"}})
		case nil: // the answer to our approval request
			decision := text(msg, "result", "decision")
			if decision == "cancel" {
				return
			}
			status := "completed"
			if decision == "decline" {
				status = "declined"
			}
			notify("item/completed", object{"item": object{"type": "commandExecution", "id": "item-1", "command": "npm test", "status": status, "aggregatedOutput": "decision: " + decision}})
			notify("item/agentMessage/delta", object{"itemId": "item-2", "delta": "Tests pass."})
			notify("item/completed", object{"item": object{"type": "agentMessage", "id": "item-2", "text": "Tests pass."}})
			notify("thread/tokenUsage/updated", object{"tokenUsage": object{"total": object{"inputTokens": 200, "cachedInputTokens": 50, "outputTokens": 30}}})
			notify("turn/completed", object{"turn": object{"id": "turn-1", "status": "completed"}})
		}
	})
}

func fakeACP() {
	reply := func(id any, result any) { say(object{"jsonrpc": "2.0", "id": id, "result": result}) }
	update := func(update object) {
		say(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": "s1", "update": update}})
	}
	var prompt any // the id of the prompt being answered
	lines(func(msg object, _ []byte) {
		switch msg["method"] {
		case "initialize":
			reply(msg["id"], object{"protocolVersion": 1})
		case "session/new":
			if os.Getenv("FAKE_SIGN_IN") != "" {
				say(object{"jsonrpc": "2.0", "id": msg["id"], "error": object{"code": -32000, "message": "auth required"}})
				return
			}
			reply(msg["id"], object{"sessionId": "s1"})
		case "session/prompt":
			prompt = msg["id"]
			blocks, _ := at(msg, "params", "prompt").([]any)
			links := ""
			if len(blocks) > 1 {
				links = text(blocks[1], "uri")
			}
			update(object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": "Looking. " + links}})
			update(object{"sessionUpdate": "tool_call", "toolCallId": "c1", "title": "Edit index.html", "kind": "edit", "status": "pending"})
			say(object{"jsonrpc": "2.0", "id": 700, "method": "session/request_permission", "params": object{"sessionId": "s1", "toolCall": object{"toolCallId": "c1"},
				"options": []any{object{"optionId": "yes-once", "kind": "allow_once", "name": "Allow"}, object{"optionId": "no-once", "kind": "reject_once", "name": "Reject"}}}})
		case nil: // the answer to the permission request
			switch text(msg, "result", "outcome", "outcome") {
			case "cancelled":
				reply(prompt, object{"stopReason": "cancelled"})
			default:
				chosen := text(msg, "result", "outcome", "optionId")
				status := "completed"
				if chosen == "no-once" {
					status = "failed"
				}
				update(object{"sessionUpdate": "tool_call_update", "toolCallId": "c1", "status": status,
					"content": []any{object{"type": "diff", "path": "index.html", "oldText": "<h1>Hi</h1>", "newText": "<h1>Hello</h1>"}}})
				update(object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": "Chose " + chosen}})
				reply(prompt, object{"stopReason": "end_turn"})
			}
		}
	})
}
