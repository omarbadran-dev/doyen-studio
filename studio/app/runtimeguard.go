package main

import (
	"net/http"
	"net/url"
	"strings"
)

// runtimePath is where the interface calls Studio's Go services (terminals,
// files, keys, everything). Wails answers it for any request in a desktop
// build, including a plain GET with the call written in the address. A web page
// shown inside Studio (a project's own HTML, a site preview, a chat reply with
// an image) could then run commands just by pointing an <img> at it.
const runtimePath = "/wails/runtime"

// guardRuntime lets only Studio's own interface call the services. A call has to
// be a POST that carries the client id header Studio's script adds, and, when
// the browser says where it came from, that place has to be Studio itself. A
// page cannot add that header to a request to another site without a
// permission check, and this answers no such check.
func guardRuntime(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == runtimePath && !ownRuntimeCall(r) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func ownRuntimeCall(r *http.Request) bool {
	if r.Method != http.MethodPost || strings.TrimSpace(r.Header.Get("x-wails-client-id")) == "" {
		return false
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	u, err := url.Parse(origin)
	return err == nil && u.Host != "" && strings.EqualFold(u.Host, r.Host)
}
