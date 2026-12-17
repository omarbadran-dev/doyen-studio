// Package stats counts the time worked and the tasks finished each day. It is
// kept on this computer only, and is what the encouragement notes are built from.
package stats

import (
	"maps"
	"path/filepath"
	"slices"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
)

type day struct {
	Minutes int `json:"minutes"`
	Done    int `json:"done"`
}

type saved struct {
	Days map[string]day `json:"days"`
}

// Today is the count for the current day.
type Today struct {
	Date    string `json:"date"`
	Minutes int    `json:"minutes"`
	Done    int    `json:"done"`
}

// keptDays is how many days are remembered.
const keptDays = 60

// Log is the file the counts live in.
type Log struct {
	path string
	mu   sync.Mutex
	last time.Time // the last minute counted
}

// Open uses stats.json inside Studio's own folder.
func Open(home string) *Log {
	return &Log{path: filepath.Join(home, "stats.json")}
}

// Beat counts a minute of work. The interface calls it while someone is
// working; calls closer than 55 seconds count once.
func (l *Log) Beat(now time.Time) (Today, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if !l.last.IsZero() && now.Sub(l.last) < 55*time.Second {
		return l.today(now)
	}
	l.last = now
	return l.change(now, func(d *day) { d.Minutes++ })
}

// Finished counts a finished task.
func (l *Log) Finished(now time.Time) (Today, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.change(now, func(d *day) { d.Done++ })
}

// Today returns today's count.
func (l *Log) Today(now time.Time) (Today, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.today(now)
}

func (l *Log) today(now time.Time) (Today, error) {
	s, err := l.read()
	date := now.Format(time.DateOnly)
	return Today{Date: date, Minutes: s.Days[date].Minutes, Done: s.Days[date].Done}, err
}

func (l *Log) change(now time.Time, edit func(*day)) (Today, error) {
	s, err := l.read()
	if err != nil {
		return Today{}, err
	}
	date := now.Format(time.DateOnly)
	d := s.Days[date]
	edit(&d)
	s.Days[date] = d
	dates := slices.Sorted(maps.Keys(s.Days))
	for _, old := range dates[:max(len(dates)-keptDays, 0)] {
		delete(s.Days, old)
	}
	if err := jsonfile.Write(l.path, s); err != nil {
		return Today{}, err
	}
	return Today{Date: date, Minutes: d.Minutes, Done: d.Done}, nil
}

func (l *Log) read() (saved, error) {
	s := saved{}
	err := jsonfile.Read(l.path, &s)
	if s.Days == nil {
		s.Days = map[string]day{}
	}
	return s, err
}
