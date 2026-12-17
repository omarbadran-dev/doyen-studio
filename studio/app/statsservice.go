package main

import (
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/stats"
)

// StatsService counts the time worked and the tasks finished today, on this
// computer only.
type StatsService struct {
	log *stats.Log
}

// Beat counts a minute of work. The interface calls it while someone is working.
func (s *StatsService) Beat() (stats.Today, error) { return s.log.Beat(time.Now()) }

// Today returns today's count.
func (s *StatsService) Today() (stats.Today, error) { return s.log.Today(time.Now()) }
