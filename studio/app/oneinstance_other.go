//go:build !linux

package main

// canKeepOneWindow tells whether a second launch can find the open Studio.
func canKeepOneWindow() bool { return true }
