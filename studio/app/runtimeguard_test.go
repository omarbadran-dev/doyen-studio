package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func guarded(req *http.Request) int {
	reached := false
	h := guardRuntime(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { reached = true }))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code == http.StatusOK && !reached {
		return -1
	}
	if reached {
		return http.StatusOK
	}
	return rec.Code
}

func call(method, target, origin, client string) *http.Request {
	r := httptest.NewRequest(method, target, strings.NewReader(`{"object":0,"method":0}`))
	r.Host = "wails.localhost"
	if origin != "" {
		r.Header.Set("Origin", origin)
	}
	if client != "" {
		r.Header.Set("x-wails-client-id", client)
	}
	return r
}

func TestRuntimeGuardAllowsStudiosOwnCalls(t *testing.T) {
	if got := guarded(call("POST", "/wails/runtime", "http://wails.localhost", "abc")); got != http.StatusOK {
		t.Fatalf("own call got %d", got)
	}
	// No Origin header is fine when the client id is there.
	if got := guarded(call("POST", "/wails/runtime", "", "abc")); got != http.StatusOK {
		t.Fatalf("own call without Origin got %d", got)
	}
	// Everything that is not a runtime call goes straight through.
	if got := guarded(call("GET", "/index.html", "", "")); got != http.StatusOK {
		t.Fatalf("page got %d", got)
	}
	if got := guarded(call("GET", "/wails/runtime.js", "", "")); got != http.StatusOK {
		t.Fatalf("a path that only starts the same way got %d", got)
	}
}

func TestRuntimeGuardRefusesPagesCallingIn(t *testing.T) {
	cases := map[string]*http.Request{
		"an <img> with the call in the address": call("GET", `/wails/runtime?object=0&method=0&args={"call-id":"x"}`, "", ""),
		"a GET with a client id":                call("GET", "/wails/runtime", "", "abc"),
		"a POST with no client id":              call("POST", "/wails/runtime", "http://wails.localhost", ""),
		"a POST from another site":              call("POST", "/wails/runtime", "http://localhost:5173", "abc"),
		"a POST from a sandboxed page":          call("POST", "/wails/runtime", "null", "abc"),
		"a permission check from another site":  call("OPTIONS", "/wails/runtime", "http://localhost:5173", ""),
		"a look-alike host":                     call("POST", "/wails/runtime", "http://wails.localhost.evil.test", "abc"),
	}
	for name, req := range cases {
		if got := guarded(req); got != http.StatusForbidden {
			t.Errorf("%s: got %d, want 403", name, got)
		}
	}
}
