package documents

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// A browser built on Chromium prints a page to PDF the way it looks on screen,
// Arabic shaping included. Windows always has Edge; nothing is ever downloaded.
var (
	browserNames        = []string{"chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome", "microsoft-edge", "microsoft-edge-stable", "brave-browser"}
	windowsBrowserRoots = []string{"ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"}
	windowsBrowsers     = [][]string{
		{"Microsoft", "Edge", "Application", "msedge.exe"},
		{"Google", "Chrome", "Application", "chrome.exe"},
		{"Chromium", "Application", "chrome.exe"},
	}
	macBrowsers = []string{
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
		"/Applications/Chromium.app/Contents/MacOS/Chromium",
		"/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
	}
)

// Printer turns a page into a PDF.
type Printer struct {
	// Find returns the browser to print with, or "" when there is none.
	Find func() string
	// Render starts the browser with args and a profile of its own, opens page
	// and returns its PDF.
	Render func(ctx context.Context, program, profile string, args []string, page string) ([]byte, error)
}

// NewPrinter looks for an installed browser: DOYEN_CHROME first, then the usual
// places for the system Studio runs on.
func NewPrinter() Printer {
	return Printer{Find: findBrowser, Render: renderPDF}
}

func findBrowser() string {
	runnable := func(path string) bool {
		info, err := os.Stat(path)
		return err == nil && !info.IsDir()
	}
	if set := os.Getenv("DOYEN_CHROME"); set != "" {
		if runnable(set) {
			return set
		}
		return ""
	}
	switch runtime.GOOS {
	case "windows":
		for _, parts := range windowsBrowsers {
			for _, root := range windowsBrowserRoots {
				if base := os.Getenv(root); base != "" {
					if path := filepath.Join(append([]string{base}, parts...)...); runnable(path) {
						return path
					}
				}
			}
		}
		for _, name := range []string{"msedge", "chrome"} {
			if path, err := exec.LookPath(name); err == nil {
				return path
			}
		}
	case "darwin":
		for _, path := range macBrowsers {
			if runnable(path) {
				return path
			}
		}
	}
	for _, name := range browserNames {
		if path, err := exec.LookPath(name); err == nil {
			return path
		}
	}
	return ""
}

// ErrNoBrowser means no browser that can print was found. The page is still
// written, so it can be opened and printed by hand.
var ErrNoBrowser = errors.New("no browser")

// NoBrowserHint says in one line, for the system goos, what to install so
// Studio can print, and how to get the PDF by hand until then.
func NoBrowserHint(goos string) string {
	switch goos {
	case "darwin":
		return lang.T(
			"عشان أعمل الـ PDF لوحدي محتاج Chrome أو Edge أو Brave على الماك. لحد ما تنزّل واحد منهم، افتح الصفحة في Safari واضغط ⌘P، وبعدين PDF ثم Save as PDF.",
			"To make the PDF myself I need Chrome, Edge or Brave on this Mac. Until one is installed, open the page in Safari, press ⌘P, then choose PDF and Save as PDF.")
	case "windows":
		return lang.T(
			"مش لاقي Edge اللي بييجي مع Windows، فمقدرش أعمل الـ PDF لوحدي. افتح الصفحة واضغط Ctrl+P، واختار Microsoft Print to PDF.",
			"I can't find the Edge that comes with Windows, so I can't make the PDF myself. Open the page, press Ctrl+P, and choose Microsoft Print to PDF.")
	default:
		return lang.T(
			"عشان أعمل الـ PDF لوحدي محتاج Chromium أو Chrome، وتقدر تنزّل Chromium من برنامج السوفتوير بتاع جهازك. لحد كده، افتح الصفحة واضغط Ctrl+P واحفظها PDF.",
			"To make the PDF myself I need Chromium or Chrome, and you can install Chromium from your system's software app. Until then, open the page, press Ctrl+P and save it as a PDF.")
	}
}

// Print writes the PDF of the page file at pagePath to pdfPath. The browser
// runs without a window, with a profile of its own that is deleted afterwards,
// without scripts, and without its header and footer lines.
func (p Printer) Print(pagePath, pdfPath string) error {
	program := p.Find()
	if program == "" {
		return ErrNoBrowser
	}
	profile, err := os.MkdirTemp("", "doyen-print-*")
	if err != nil {
		return err
	}
	defer os.RemoveAll(profile)
	absolute, err := filepath.Abs(pagePath)
	if err != nil {
		return err
	}
	page := url.URL{Scheme: "file", Path: filepath.ToSlash(absolute)}
	if runtime.GOOS == "windows" {
		page.Path = "/" + page.Path // file:///C:/...
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	data, err := p.Render(ctx, program, profile, []string{
		"--headless=new",
		"--disable-gpu",
		"--no-first-run",
		"--no-default-browser-check",
		"--disable-extensions",
		"--disable-background-networking",
		"--disable-sync",
		"--blink-settings=scriptEnabled=false",
		"--user-data-dir=" + profile,
		// The port is chosen by the system and written to the profile; only
		// this computer can reach it, and only while the page prints.
		"--remote-debugging-address=127.0.0.1",
		"--remote-debugging-port=0",
		"about:blank",
	}, page.String())
	if err != nil {
		return fmt.Errorf(lang.F("المتصفح مقدرش يطبع الـ PDF: %w", "The browser could not print the PDF: %w"), err)
	}
	if !strings.HasPrefix(string(data[:min(len(data), 5)]), "%PDF-") {
		return errors.New(lang.T("المتصفح خلص من غير ما يكتب PDF", "The browser finished without writing a PDF"))
	}
	// Written beside the final file first, so a failed write never leaves half a PDF.
	partial := pdfPath + ".part"
	defer os.Remove(partial)
	if err := os.WriteFile(partial, data, 0o644); err != nil {
		return err
	}
	return os.Rename(partial, pdfPath)
}
