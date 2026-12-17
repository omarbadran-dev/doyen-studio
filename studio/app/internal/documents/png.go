package documents

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// Picture writes a PNG of the page file at pagePath, width by height pixels,
// through the browser's DevTools protocol like Print, with the same limits:
// no window, a profile of its own, no scripts.
func (p Printer) Picture(pagePath, pngPath string, width, height int) error {
	program := p.Find()
	if program == "" {
		return ErrNoBrowser
	}
	profile, err := os.MkdirTemp("", "doyen-picture-*")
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
		page.Path = "/" + page.Path
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	data, err := renderPNG(ctx, program, profile, []string{
		"--headless=new",
		"--disable-gpu",
		"--no-first-run",
		"--no-default-browser-check",
		"--disable-extensions",
		"--disable-background-networking",
		"--disable-sync",
		"--blink-settings=scriptEnabled=false",
		"--hide-scrollbars",
		"--user-data-dir=" + profile,
		"--remote-debugging-address=127.0.0.1",
		"--remote-debugging-port=0",
		"about:blank",
	}, page.String(), width, height)
	if err != nil {
		return fmt.Errorf(lang.F("المتصفح مقدرش يعمل الصورة: %w", "The browser could not make the picture: %w"), err)
	}
	if !bytes.HasPrefix(data, []byte("\x89PNG")) {
		return errors.New(lang.T("المتصفح خلص من غير ما يكتب صورة", "The browser finished without writing a picture"))
	}
	if err := os.WriteFile(pngPath+".part", data, 0o644); err != nil {
		return err
	}
	return os.Rename(pngPath+".part", pngPath)
}
