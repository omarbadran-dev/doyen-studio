package execx

import (
	"os/exec"
	"sync"
)

// Start starts cmd so that kill ends it and every program it started. npm tools
// are scripts that start Node, and ending only the script would leave Node
// running. kill may be called more than once.
func Start(cmd *exec.Cmd) (kill func(), err error) {
	prepare(cmd)
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	return sync.OnceFunc(tree(cmd)), nil
}

// Tail keeps the end of what is written to it: enough to explain a failure.
type Tail struct {
	Limit int // bytes kept; 4 KB if zero

	mu   sync.Mutex
	data []byte
}

func (t *Tail) Write(p []byte) (int, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	limit := t.Limit
	if limit == 0 {
		limit = 4 << 10
	}
	t.data = append(t.data, p...)
	if extra := len(t.data) - limit; extra > 0 {
		t.data = append(t.data[:0], t.data[extra:]...)
	}
	return len(p), nil
}

func (t *Tail) String() string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return string(t.data)
}
