// Package usage counts what each reply from an AI used. The record lives in the
// project's .doyen/studio folder, which git ignores.
package usage

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// keep is how many of the latest runs are listed. The total counts them all.
const keep = 500

// Run is one reply.
type Run struct {
	At         time.Time `json:"at"`
	Connection string    `json:"connection"`
	Model      string    `json:"model,omitempty"`
	Result     string    `json:"result"` // ok, stopped or failed
	Input      int       `json:"input"`
	Cached     int       `json:"cached,omitempty"`
	Output     int       `json:"output"`
	Cost       float64   `json:"cost,omitempty"` // US dollars, when the AI says
}

// Counted is what the run counts against the budget: new input and output.
// Cached input costs a small fraction, so it is left out.
func (r Run) Counted() int { return max(r.Input-r.Cached, 0) + r.Output }

// Record is a project's usage.
type Record struct {
	Tokens int   `json:"tokens"`           // counted so far
	Budget *int  `json:"budget,omitempty"` // only for a folder that is not a Studio project
	Runs   []Run `json:"runs"`
}

// mu keeps two chats that finish together from losing each other's run.
var mu sync.Mutex

// Load reads the record of the project in dir. A project with none has an
// empty one.
func Load(dir string) (Record, error) {
	mu.Lock()
	defer mu.Unlock()
	return load(dir)
}

// Add notes down a run.
func Add(dir string, run Run) (Record, error) {
	return change(dir, func(r *Record) {
		r.Tokens += run.Counted()
		r.Runs = append(r.Runs, run)
		if len(r.Runs) > keep {
			r.Runs = slices.Clone(r.Runs[len(r.Runs)-keep:])
		}
	})
}

// SetBudget limits how many tokens the project may use; nil removes the limit.
func SetBudget(dir string, budget *int) (Record, error) {
	return change(dir, func(r *Record) { r.Budget = budget })
}

func folder(dir string) string { return filepath.Join(dir, ".doyen", "studio") }

func load(dir string) (Record, error) {
	r := Record{Runs: []Run{}}
	if err := jsonfile.Read(filepath.Join(folder(dir), "usage.json"), &r); err != nil {
		return Record{Runs: []Run{}}, fmt.Errorf(lang.F("مش قادر أقرا سجل الاستهلاك: %w", "Cannot read the usage record: %w"), err)
	}
	return r, nil
}

func change(dir string, edit func(*Record)) (Record, error) {
	mu.Lock()
	defer mu.Unlock()
	r, err := load(dir)
	if err != nil {
		return r, err
	}
	edit(&r)
	if err := os.MkdirAll(folder(dir), 0o755); err != nil {
		return r, err
	}
	// The record is this computer's business: keep it out of the project's git.
	ignore := filepath.Join(folder(dir), ".gitignore")
	if _, err := os.Stat(ignore); errors.Is(err, fs.ErrNotExist) {
		if err := os.WriteFile(ignore, []byte("*\n"), 0o644); err != nil {
			return r, err
		}
	}
	return r, jsonfile.Write(filepath.Join(folder(dir), "usage.json"), r)
}
