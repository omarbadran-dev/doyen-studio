//go:build linux

package main

import "github.com/godbus/dbus/v5"

// canKeepOneWindow tells whether a second launch can find the open Studio.
// On Linux that goes through the session bus, and without one Wails would
// stop Studio from starting at all, so Studio then opens a window per launch.
func canKeepOneWindow() bool {
	conn, err := dbus.SessionBusPrivate()
	if err != nil {
		return false
	}
	defer conn.Close()
	return conn.Auth(nil) == nil && conn.Hello() == nil
}
