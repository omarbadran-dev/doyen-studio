package agent

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"os/exec"
	"strings"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
)

// child is a program Studio talks to through its input and output, one JSON
// message per line.
type child struct {
	cmd  *exec.Cmd
	in   io.WriteCloser
	out  io.ReadCloser
	errs execx.Tail // the end of its error output, to explain a failure
	kill func()
	done chan struct{} // closed when it has ended

	writing sync.Mutex
	closing sync.Once

	endMu sync.Mutex
	ended string // how it ended, once it has
}

// startChild runs program in dir. Everything it starts ends with it.
func startChild(program string, args []string, dir string, env []string) (*child, error) {
	cmd := execx.Command(context.Background(), program, args...)
	cmd.Dir = dir
	cmd.Env = env
	cmd.WaitDelay = 2 * time.Second // do not wait on a grandchild that kept a pipe

	c := &child{cmd: cmd, done: make(chan struct{})}
	cmd.Stderr = &c.errs
	in, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	c.in, c.out = in, out
	if c.kill, err = execx.Start(cmd); err != nil {
		return nil, err
	}
	return c, nil
}

// send writes one message.
func (c *child) send(message any) error {
	data, err := json.Marshal(message)
	if err != nil {
		return err
	}
	c.writing.Lock()
	defer c.writing.Unlock()
	_, err = c.in.Write(append(data, '\n'))
	return err
}

// read hands every line the program writes to handle, until it ends. It must
// run in its own goroutine, once.
func (c *child) read(handle func([]byte)) {
	lines := bufio.NewReaderSize(c.out, 64<<10)
	for {
		line, err := lines.ReadBytes('\n')
		if len(bytes.TrimSpace(line)) > 0 {
			handle(line)
		}
		if err != nil {
			break
		}
	}
	_ = c.cmd.Wait()
	c.endMu.Lock()
	if c.cmd.ProcessState != nil {
		c.ended = c.cmd.ProcessState.String()
	}
	c.endMu.Unlock()
	close(c.done)
}

// why explains how the program ended, from the last thing it complained about.
func (c *child) why() string {
	text := strings.TrimSpace(c.errs.String())
	if text == "" {
		c.endMu.Lock()
		defer c.endMu.Unlock()
		return c.ended
	}
	if lines := strings.Split(text, "\n"); len(lines) > 6 {
		text = strings.Join(lines[len(lines)-6:], "\n")
	}
	return text
}

// close ends the program: first by closing its input, which these tools take as
// the end, then by force.
func (c *child) close() {
	c.closing.Do(func() {
		c.in.Close()
		select {
		case <-c.done:
		case <-time.After(3 * time.Second):
		}
		c.kill() // also ends anything it left running
	})
}
