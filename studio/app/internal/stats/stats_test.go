package stats

import (
	"testing"
	"time"
)

func TestMinutesAndTasksOfToday(t *testing.T) {
	log := Open(t.TempDir())
	at := time.Date(2026, 12, 11, 10, 0, 0, 0, time.Local)

	for _, after := range []time.Duration{0, 10 * time.Second, time.Minute, 2 * time.Minute} {
		if _, err := log.Beat(at.Add(after)); err != nil {
			t.Fatal(err)
		}
	}
	got, err := log.Finished(at.Add(3 * time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	// The call ten seconds after the first one does not count.
	if got.Minutes != 3 || got.Done != 1 || got.Date != "2026-12-11" {
		t.Errorf("got %+v", got)
	}
	tomorrow, err := log.Today(at.AddDate(0, 0, 1))
	if err != nil {
		t.Fatal(err)
	}
	if tomorrow.Minutes != 0 || tomorrow.Done != 0 {
		t.Errorf("a new day starts at zero, got %+v", tomorrow)
	}
}

func TestOldDaysAreForgotten(t *testing.T) {
	log := Open(t.TempDir())
	start := time.Date(2026, 1, 1, 12, 0, 0, 0, time.Local)
	for i := range keptDays + 5 {
		if _, err := log.Finished(start.AddDate(0, 0, i)); err != nil {
			t.Fatal(err)
		}
	}
	s, err := log.read()
	if err != nil {
		t.Fatal(err)
	}
	if len(s.Days) != keptDays {
		t.Errorf("got %d days, want %d", len(s.Days), keptDays)
	}
	if _, ok := s.Days["2026-01-01"]; ok {
		t.Error("the oldest day was kept")
	}
}
