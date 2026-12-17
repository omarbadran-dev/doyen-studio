package main

import "runtime"

// version is the version shown on the About page.
const version = "0.1.0"

// AppInfo is what the interface needs to know about the app itself.
type AppInfo struct {
	Version  string `json:"version"`
	Platform string `json:"platform"` // windows, darwin or linux
	// Browser is true when Studio runs as a local web server. There are no
	// system folder pickers then, so the interface asks for a folder path.
	Browser bool `json:"browser"`
}

// AppService describes the app.
type AppService struct{}

// Info returns it.
func (AppService) Info() AppInfo {
	return AppInfo{Version: version, Platform: runtime.GOOS, Browser: serverMode}
}
