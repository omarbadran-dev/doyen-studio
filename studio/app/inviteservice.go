package main

import (
	"strings"
	"sync"
)

// inviteEvent tells the open screen that a doyen:// team invite arrived while
// Studio was already running.
const inviteEvent = "team:invite"

// InviteService holds a doyen:// team invite that the system handed to Studio,
// from a click on the link in a browser or a chat, until the join screen
// takes it.
type InviteService struct {
	mu      sync.Mutex
	pending string
	emit    func(event string, data any)
}

// Pending gives the invite that is waiting, once, and "" when none is.
func (s *InviteService) Pending() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	link := s.pending
	s.pending = ""
	return link
}

// deliver keeps the invite for the join screen and tells an open screen at
// once. It takes only doyen:// links.
func (s *InviteService) deliver(link string) {
	link = inviteLink([]string{link})
	if link == "" {
		return
	}
	s.mu.Lock()
	s.pending = link
	emit := s.emit
	s.mu.Unlock()
	if emit != nil {
		emit(inviteEvent, link)
	}
}

// inviteLink finds the doyen:// link among a launch's arguments.
func inviteLink(args []string) string {
	for _, arg := range args {
		arg = strings.TrimSpace(arg)
		if len(arg) > len("doyen://") && strings.EqualFold(arg[:len("doyen://")], "doyen://") {
			return "doyen://" + arg[len("doyen://"):]
		}
	}
	return ""
}
