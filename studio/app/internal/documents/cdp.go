package documents

import (
	"bufio"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/coder/websocket"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
)

// renderPDF prints a page through the browser's DevTools protocol, the same way
// on Windows, macOS and Linux: start the browser, read the port it chose from
// its profile, open the page in a new tab, wait for it to load, print it.
func renderPDF(ctx context.Context, program, profile string, args []string, page string) ([]byte, error) {
	return render(ctx, program, profile, args, page, nil, func(tab *devTools, session string) (string, error) {
		var printed struct {
			Data string `json:"data"`
		}
		err := tab.call(session, "Page.printToPDF", map[string]any{
			"printBackground":     true,
			"preferCSSPageSize":   true,
			"displayHeaderFooter": false,
		}, &printed)
		return printed.Data, err
	})
}

// renderPNG takes a picture of a page through the same DevTools protocol, at
// exactly width by height pixels.
func renderPNG(ctx context.Context, program, profile string, args []string, page string, width, height int) ([]byte, error) {
	size := map[string]any{"width": width, "height": height, "deviceScaleFactor": 1, "mobile": false}
	return render(ctx, program, profile, args, page, size, func(tab *devTools, session string) (string, error) {
		var shot struct {
			Data string `json:"data"`
		}
		err := tab.call(session, "Page.captureScreenshot", map[string]any{
			"format": "png",
			"clip":   map[string]any{"x": 0, "y": 0, "width": width, "height": height, "scale": 1},
		}, &shot)
		return shot.Data, err
	})
}

// render starts the browser, opens page in a new tab (at size, when given),
// waits for it to load and returns what take makes of it.
func render(ctx context.Context, program, profile string, args []string, page string, size map[string]any, take func(*devTools, string) (string, error)) ([]byte, error) {
	var problems execx.Tail
	cmd := execx.Command(ctx, program, args...)
	cmd.Stderr = &problems
	// The browser's helpers keep its error output open after it ends; without
	// a limit, waiting for it would never return.
	cmd.WaitDelay = 3 * time.Second
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	// exited is closed when the browser has ended, and waitErr says how. A
	// closed channel can be read by both the wait below and the defer; a value
	// sent once could not, and the defer then waited forever after a browser
	// that failed to start.
	exited := make(chan struct{})
	var waitErr error
	go func() {
		waitErr = cmd.Wait()
		close(exited)
	}()
	defer func() {
		if cmd.Process != nil {
			_ = cmd.Process.Kill()
		}
		<-exited
	}()
	why := func(err error) error {
		if tail := strings.TrimSpace(problems.String()); tail != "" {
			return fmt.Errorf("%w: %s", err, tail)
		}
		return err
	}

	address, err := devToolsAddress(ctx, profile, exited, func() error { return waitErr })
	if err != nil {
		return nil, why(err)
	}
	conn, _, err := websocket.Dial(ctx, address, nil)
	if err != nil {
		return nil, why(err)
	}
	defer conn.CloseNow()
	conn.SetReadLimit(256 << 20)
	tab := &devTools{ctx: ctx, conn: conn}

	var target struct {
		TargetID string `json:"targetId"`
	}
	if err := tab.call("", "Target.createTarget", map[string]any{"url": "about:blank"}, &target); err != nil {
		return nil, err
	}
	var attached struct {
		SessionID string `json:"sessionId"`
	}
	if err := tab.call("", "Target.attachToTarget", map[string]any{"targetId": target.TargetID, "flatten": true}, &attached); err != nil {
		return nil, err
	}
	session := attached.SessionID
	if err := tab.call(session, "Page.enable", nil, nil); err != nil {
		return nil, err
	}
	if size != nil {
		if err := tab.call(session, "Emulation.setDeviceMetricsOverride", size, nil); err != nil {
			return nil, err
		}
	}
	var navigated struct {
		ErrorText string `json:"errorText"`
	}
	if err := tab.call(session, "Page.navigate", map[string]any{"url": page}, &navigated); err != nil {
		return nil, err
	}
	if navigated.ErrorText != "" {
		return nil, errors.New(navigated.ErrorText)
	}
	if err := tab.wait(session, "Page.loadEventFired"); err != nil {
		return nil, err
	}
	data, err := take(tab, session)
	if err != nil {
		return nil, err
	}
	_ = tab.call("", "Browser.close", nil, nil)
	return base64.StdEncoding.DecodeString(data)
}

// devToolsAddress waits for the browser to write the port it listens on.
func devToolsAddress(ctx context.Context, profile string, exited <-chan struct{}, ended func() error) (string, error) {
	file := filepath.Join(profile, "DevToolsActivePort")
	tick := time.NewTicker(50 * time.Millisecond)
	defer tick.Stop()
	for {
		if f, err := os.Open(file); err == nil {
			lines := bufio.NewScanner(f)
			var got []string
			for lines.Scan() {
				got = append(got, strings.TrimSpace(lines.Text()))
			}
			f.Close()
			if len(got) >= 2 && got[0] != "" && strings.HasPrefix(got[1], "/devtools/browser/") {
				return "ws://127.0.0.1:" + got[0] + got[1], nil
			}
		}
		select {
		case <-exited:
			err := ended()
			if err == nil {
				err = errors.New("the browser closed before it opened the page")
			}
			return "", err
		case <-ctx.Done():
			return "", ctx.Err()
		case <-tick.C:
		}
	}
}

// devTools sends one command at a time and keeps the events it sees on the way.
type devTools struct {
	ctx    context.Context
	conn   *websocket.Conn
	next   int
	events []string // "sessionId method"
}

type devToolsMessage struct {
	ID        int             `json:"id"`
	Method    string          `json:"method"`
	SessionID string          `json:"sessionId"`
	Result    json.RawMessage `json:"result"`
	Error     *struct {
		Message string `json:"message"`
	} `json:"error"`
}

func (d *devTools) call(session, method string, params any, result any) error {
	d.next++
	id := d.next
	request := map[string]any{"id": id, "method": method}
	if params != nil {
		request["params"] = params
	}
	if session != "" {
		request["sessionId"] = session
	}
	data, err := json.Marshal(request)
	if err != nil {
		return err
	}
	if err := d.conn.Write(d.ctx, websocket.MessageText, data); err != nil {
		return err
	}
	for {
		message, err := d.read()
		if err != nil {
			return err
		}
		if message.ID != id {
			continue
		}
		if message.Error != nil {
			return fmt.Errorf("%s: %s", method, message.Error.Message)
		}
		if result == nil {
			return nil
		}
		return json.Unmarshal(message.Result, result)
	}
}

func (d *devTools) wait(session, method string) error {
	want := session + " " + method
	for {
		for _, seen := range d.events {
			if seen == want {
				return nil
			}
		}
		if _, err := d.read(); err != nil {
			return err
		}
	}
}

func (d *devTools) read() (devToolsMessage, error) {
	var message devToolsMessage
	_, data, err := d.conn.Read(d.ctx)
	if err != nil {
		return message, err
	}
	if err := json.Unmarshal(data, &message); err != nil {
		return message, err
	}
	if message.Method != "" {
		d.events = append(d.events, message.SessionID+" "+message.Method)
	}
	return message, nil
}
