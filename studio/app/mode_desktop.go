//go:build !server

package main

// serverMode is false: this build opens its own window.
const serverMode = false

func checkServerHost() error { return nil }
