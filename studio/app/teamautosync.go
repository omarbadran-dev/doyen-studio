package main

import (
	"context"
	"errors"
	"log"
	"maps"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/team"
)

const (
	// autoSyncEvery is how often a teammate's Studio looks for work to sync.
	autoSyncEvery = time.Minute
	// autoSyncAnyway is how long it waits, with nothing changed here, before
	// syncing to fetch the owner's work.
	autoSyncAnyway = 10 * time.Minute
	// autoSyncRetry is how long it leaves the owner's computer after it
	// couldn't be reached.
	autoSyncRetry = 5 * time.Minute
)

// autoSync keeps a teammate's copy in step on its own while Studio is open:
// soon after work changes here, and now and then for the owner's work. When
// the owner's computer can't be reached it stays quiet and tries again later.
func (s *TeamService) autoSync(ctx context.Context) {
	tick := time.NewTicker(autoSyncEvery)
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-tick.C:
			// The note that the owner is back already says what came and went.
			if report, ok := s.syncIfDue(now); ok && changedAny(report) && !s.backAt.Equal(now) {
				s.emit("team:autosynced", report)
			}
		}
	}
}

// syncIfDue syncs the open project when it was joined from a team and work
// changed here, or when it hasn't tried for a while. While the owner's
// computer is away it only checks, each minute, whether it answers again,
// and syncs as soon as it does. It tells whether it synced.
func (s *TeamService) syncIfDue(now time.Time) (team.SyncReport, bool) {
	dir := s.projects.openDir()
	if dir == "" {
		return team.SyncReport{}, false
	}
	f, err := s.read(dir)
	if err != nil || f.Joined == nil {
		return team.SyncReport{}, false
	}
	if s.away && now.Before(s.retryAt) && s.nearby(*f.Joined) {
		s.retryAt = time.Time{} // the owner shares again: sync now
	}
	if !s.syncing.TryLock() {
		return team.SyncReport{}, false // a sync by hand is on
	}
	defer s.syncing.Unlock()
	here, err := team.Manifest(dir)
	if err != nil {
		return team.SyncReport{}, false
	}
	changed := !maps.Equal(here, s.base(dir, "owner").Hashes())
	if now.Before(s.retryAt) || (!changed && now.Sub(s.lastSync) < autoSyncAnyway) {
		return team.SyncReport{}, false
	}
	s.lastSync = now
	report, err := s.sync(2 * time.Minute)
	if err != nil {
		s.retryAt = now.Add(autoSyncRetry)
		s.away = s.away || errors.Is(err, errAway)
		log.Printf("team: sync on its own: %v", err)
		return report, false
	}
	if s.away {
		// Tell the teammate, quietly, that the owner's computer is back.
		s.away, s.backAt = false, now
		s.emit("team:back", TeamBack{Owner: f.Joined.Owner, Report: report})
	}
	return report, true
}

// nearbyOwner asks, for a couple of seconds at most, whether the owner's
// computer answers again.
func nearbyOwner(invite team.Invite) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	return team.Nearby(ctx, invite)
}

// TeamBack tells a teammate that the owner's computer answered again, and
// what the sync that followed brought.
type TeamBack struct {
	Owner  string          `json:"owner"`
	Report team.SyncReport `json:"report"`
}

func changedAny(r team.SyncReport) bool {
	return len(r.Got)+len(r.Sent)+len(r.Merged)+len(r.Copies) > 0
}
