package main

import "testing"

func TestAnInviteLinkOpensTheJoinScreen(t *testing.T) {
	for _, c := range []struct {
		args []string
		want string
	}{
		{[]string{"doyen://join#abc"}, "doyen://join#abc"},
		{[]string{"/usr/bin/doyen-studio", "DOYEN://join#abc"}, "doyen://join#abc"},
		{[]string{"--", " doyen://join#x "}, "doyen://join#x"},
		{[]string{"/home/me/client"}, ""},
		{[]string{"https://example.com"}, ""},
		{[]string{"doyen://"}, ""},
		{nil, ""},
	} {
		if got := inviteLink(c.args); got != c.want {
			t.Errorf("inviteLink(%q) = %q, want %q", c.args, got, c.want)
		}
	}

	var heard []any
	s := &InviteService{emit: func(event string, data any) {
		if event == inviteEvent {
			heard = append(heard, data)
		}
	}}
	s.deliver("https://example.com/not-an-invite")
	if s.Pending() != "" || len(heard) != 0 {
		t.Fatal("a web address was taken as an invite")
	}
	s.deliver("doyen://join#abc")
	if len(heard) != 1 || heard[0] != "doyen://join#abc" {
		t.Fatalf("the open screen heard %v", heard)
	}
	if got := s.Pending(); got != "doyen://join#abc" {
		t.Fatalf("Pending() = %q", got)
	}
	if got := s.Pending(); got != "" {
		t.Fatalf("the invite was given twice: %q", got)
	}
}
