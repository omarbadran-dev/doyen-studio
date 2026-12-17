//go:build server

package main

import (
	"fmt"
	"net/netip"
	"os"
	"strings"
)

// serverMode is true: this build serves the interface to a web browser.
const serverMode = true

// Studio opens terminals, so whoever can reach it can run commands on this
// computer. It only ever listens to this computer itself. Wails already refuses
// requests from other websites and rebound host names.
func checkServerHost() error {
	host := os.Getenv("WAILS_SERVER_HOST")
	if host == "" || strings.EqualFold(host, "localhost") {
		return nil
	}
	if ip, err := netip.ParseAddr(strings.Trim(host, "[]")); err == nil && ip.IsLoopback() {
		return nil
	}
	return fmt.Errorf("WAILS_SERVER_HOST=%s: Doyen Studio only serves this computer (localhost)", host)
}
