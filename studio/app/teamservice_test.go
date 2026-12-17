package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/team"
)

func TestASecondComputerJoinsByInvite(t *testing.T) {
	// The owner's Studio.
	ownerProjects := &ProjectService{}
	p, err := ownerProjects.keep(project.Create(t.TempDir(), "Nour"))
	must(t, err)
	must(t, os.WriteFile(filepath.Join(p.Dir, "brief.md"), []byte("# Brief"), 0o644))
	owner := newTeamService(ownerProjects, t.TempDir())
	owner.listen, owner.addrs = "127.0.0.1:0", func(port int) []string { return []string{"127.0.0.1:" + strconv.Itoa(port)} }
	events := make(chan string, 10)
	owner.emit = func(event string, _ any) { events <- event }
	t.Cleanup(owner.Stop)

	invite, err := owner.Invite()
	must(t, err)
	if !strings.HasPrefix(invite.Link, team.LinkPrefix) || !strings.HasPrefix(invite.QR, "data:image/png;base64,") || !owner.Sharing() {
		t.Fatalf("%+v", invite)
	}
	again, err := owner.Invite()
	must(t, err)
	if again.Link != invite.Link {
		t.Error("the link changed without asking")
	}

	// The teammate's Studio.
	mine := newTeamService(&ProjectService{}, t.TempDir())
	parsed, err := team.ParseLink(invite.Link)
	must(t, err)
	type result struct {
		p   *project.Project
		err error
	}
	done := make(chan result, 1)
	go func() {
		joined, err := mine.join(parsed, t.TempDir())
		done <- result{joined, err}
	}()
	waitEvent(t, events, "team:asking")
	asking := owner.Asking()
	if len(asking) != 1 {
		t.Fatalf("asking: %+v", asking)
	}
	must(t, owner.Answer(asking[0].ID, true))
	got := <-done
	must(t, got.err)
	if got.p.Name != "Nour" || mine.projects.openDir() != got.p.Dir {
		t.Errorf("opened %+v", got.p)
	}
	if brief, err := os.ReadFile(filepath.Join(got.p.Dir, "brief.md")); err != nil || string(brief) != "# Brief" {
		t.Errorf("brief: %q %v", brief, err)
	}
	waitEvent(t, events, "team:joined")
	now, err := owner.Invite()
	must(t, err)
	if len(now.Devices) != 1 || now.Devices[0].ID != asking[0].ID {
		t.Errorf("devices: %+v", now.Devices)
	}

	// The same port after a restart, so the link keeps working.
	owner.Stop()
	restarted, err := owner.Invite()
	must(t, err)
	if restarted.Link != invite.Link {
		t.Error("the link changed after a restart")
	}

	// A new link turns the old one off.
	fresh, err := owner.NewLink()
	must(t, err)
	if fresh.Link == invite.Link {
		t.Error("the same link")
	}
	if _, err := mine.join(parsed, t.TempDir()); err == nil {
		t.Error("the old link still works")
	}

	// Both work on their own copy, then sync. The new link does not lock out
	// a computer that is already in.
	if st := owner.Status(); st.Role != "owner" || !st.On {
		t.Errorf("owner: %+v", st)
	}
	mine.projects.keep(project.Open(got.p.Dir))
	if st := mine.Status(); st.Role != "member" || st.Owner == "" {
		t.Errorf("member: %+v", st)
	}
	must(t, os.WriteFile(filepath.Join(p.Dir, "brief.md"), []byte("# Brief for Nour"), 0o644))
	must(t, os.WriteFile(filepath.Join(got.p.Dir, "notes.md"), []byte("Called the client"), 0o644))
	report, err := mine.Sync()
	must(t, err)
	if !slices.Equal(report.Got, []string{"brief.md", "team.json"}) || len(report.Sent) != 1 {
		t.Errorf("report: %+v", report) // the team list came with the owner's work
	}
	if brief, _ := os.ReadFile(filepath.Join(got.p.Dir, "brief.md")); string(brief) != "# Brief for Nour" {
		t.Errorf("brief: %q", brief)
	}
	if notes, _ := os.ReadFile(filepath.Join(p.Dir, "notes.md")); string(notes) != "Called the client" {
		t.Errorf("notes: %q", notes)
	}
	waitEvent(t, events, "team:synced")
	if _, err := owner.Sync(); err == nil {
		t.Error("the owner synced with itself")
	}

	// On its own: nothing changed here and it just synced, so it waits; work
	// done here goes soon after.
	if r, ok := mine.syncIfDue(time.Now()); ok {
		t.Errorf("synced with nothing changed: %+v", r)
	}
	if r, ok := owner.syncIfDue(time.Now()); ok {
		t.Errorf("the owner synced on its own with itself: %+v", r)
	}
	must(t, os.WriteFile(filepath.Join(got.p.Dir, "palette.md"), []byte("Gold and cream"), 0o644))
	auto, ok := mine.syncIfDue(time.Now())
	if !ok || !slices.Contains(auto.Sent, "palette.md") || !changedAny(auto) {
		t.Errorf("on its own: %+v %v", auto, ok)
	}
	if palette, _ := os.ReadFile(filepath.Join(p.Dir, "palette.md")); string(palette) != "Gold and cream" {
		t.Errorf("palette: %q", palette)
	}
	waitEvent(t, events, "team:synced")
	// Ten minutes on, it syncs to fetch the owner's work.
	must(t, os.WriteFile(filepath.Join(p.Dir, "palette.md"), []byte("Gold, cream and green"), 0o644))
	if _, ok := mine.syncIfDue(time.Now().Add(time.Minute)); ok {
		t.Error("synced again a minute later with nothing changed here")
	}
	if fetched, ok := mine.syncIfDue(time.Now().Add(autoSyncAnyway + time.Minute)); !ok || !slices.Contains(fetched.Got, "palette.md") {
		t.Errorf("fetching the owner's work: %+v %v", fetched, ok)
	}
	waitEvent(t, events, "team:synced")

	// A relay for other networks goes into the link.
	if _, err := owner.SetRelay("relay.example.com:7447"); err == nil {
		t.Error("took a relay with no peer ID")
	}
	withRelay, err := owner.SetRelay(" /dns4/relay.example.com/tcp/7447/p2p/12D3KooWPjceQrSwdWXPyLLeABRXmuqt69Rg3sBYbU1Nft9HyQ6X ")
	must(t, err)
	if parsed, err := team.ParseLink(withRelay.Link); err != nil || parsed.Relay != "/dns4/relay.example.com/tcp/7447/p2p/12D3KooWPjceQrSwdWXPyLLeABRXmuqt69Rg3sBYbU1Nft9HyQ6X" || parsed.Peer == "" || withRelay.Relay != parsed.Relay {
		t.Errorf("relay: %+v %v", parsed, err)
	}
	synced, err := mine.Sync()
	must(t, err)
	if synced.Got != nil {
		t.Errorf("synced again after the relay changed: %+v", synced)
	}
	// The sync brought where the owner is now, relay included, so the
	// teammate finds it from another network without a new link.
	kept, err := mine.read(got.p.Dir)
	must(t, err)
	if kept.Joined == nil || kept.Joined.Relay != withRelay.Relay || kept.Joined.Peer != parsed.Peer || len(kept.Joined.Addrs) == 0 {
		t.Errorf("the teammate kept: %+v", kept.Joined)
	}

	// Both change the same line: the teammate's version is kept beside the
	// file on both computers, shows as a kept copy, and can be settled.
	must(t, os.WriteFile(filepath.Join(p.Dir, "brief.md"), []byte("# Brief for Nour's salon"), 0o644))
	must(t, os.WriteFile(filepath.Join(got.p.Dir, "brief.md"), []byte("# Brief for Nour's shop"), 0o644))
	clash, err := mine.Sync()
	must(t, err)
	if len(clash.Copies) != 1 {
		t.Fatalf("no copy kept: %+v", clash)
	}
	waitEvent(t, events, "team:synced")
	for name, side := range map[string]*TeamService{"owner": owner, "member": mine} {
		copies := side.Copies()
		if len(copies) != 1 || copies[0].Original != "brief.md" || copies[0].Copy != clash.Copies[0] {
			t.Fatalf("%s copies: %+v", name, copies)
		}
	}
	compare, err := mine.CompareCopy(clash.Copies[0])
	must(t, err)
	if !compare.Text || compare.Original != "# Brief for Nour's salon" || compare.Copy != "# Brief for Nour's shop" {
		t.Errorf("compare: %+v", compare)
	}
	must(t, mine.KeepCopy(clash.Copies[0], true))
	if brief, _ := os.ReadFile(filepath.Join(got.p.Dir, "brief.md")); string(brief) != "# Brief for Nour's shop" {
		t.Errorf("kept: %q", brief)
	}
	if left := mine.Copies(); len(left) != 0 {
		t.Errorf("still listed: %+v", left)
	}
	if err := mine.KeepCopy(clash.Copies[0], false); err == nil {
		t.Error("settled a copy twice")
	}
	_, err = mine.Sync()
	must(t, err)
	if left := owner.Copies(); len(left) != 0 {
		t.Errorf("the owner still has the copy after the next sync: %+v", left)
	}
	if brief, _ := os.ReadFile(filepath.Join(p.Dir, "brief.md")); string(brief) != "# Brief for Nour's shop" {
		t.Errorf("owner's brief after settling: %q", brief)
	}
	// With the owner's Studio closed, syncing on its own stays quiet and
	// leaves the owner's computer alone for a while.
	owner.Stop()
	must(t, os.WriteFile(filepath.Join(got.p.Dir, "away.md"), []byte("Written offline"), 0o644))
	if _, ok := mine.syncIfDue(time.Now()); ok || !mine.retryAt.After(time.Now()) || !mine.away {
		t.Errorf("synced with the owner away, or will try again at once: %v %v", mine.retryAt, mine.away)
	}
	// While the owner is away, each minute only asks whether it answers again.
	asked := 0
	mine.nearby = func(team.Invite) bool { asked++; return false }
	if _, ok := mine.syncIfDue(time.Now().Add(time.Minute)); ok || asked != 1 {
		t.Errorf("with the owner still away: synced %v, asked %d times", ok, asked)
	}
	// The owner shares again: the next minute finds it, syncs at once, and
	// tells the teammate quietly that the owner's computer is back.
	mine.nearby = nearbyOwner
	back := make(chan string, 4)
	mine.emit = func(event string, _ any) { back <- event }
	_, err = owner.Invite()
	must(t, err)
	if r, ok := mine.syncIfDue(time.Now().Add(2 * time.Minute)); !ok || !slices.Contains(r.Sent, "away.md") || mine.away {
		t.Errorf("the owner is back: %+v %v, away %v", r, ok, mine.away)
	}
	waitEvent(t, back, "team:back")
	if palette, _ := os.ReadFile(filepath.Join(p.Dir, "away.md")); string(palette) != "Written offline" {
		t.Errorf("the work done offline: %q", palette)
	}
}

func TestACopyIsTracedBackToItsFile(t *testing.T) {
	for _, c := range []struct{ rel, device string }{
		{"brief.md", "Omar's laptop"},
		{"site/src/index.astro", "PC"},
		{"Makefile", "PC"},
		{".env", "PC"},
		{"notes.v2.txt", "a/b:c"},
	} {
		if got, ok := originalOf(team.CopyName(c.rel, c.device), c.device); !ok || got != c.rel {
			t.Errorf("%s from %q: %q %v", c.rel, c.device, got, ok)
		}
	}
	if _, ok := originalOf("logo (1).png", "PC"); ok {
		t.Error("a file that only looks like a copy was taken as one")
	}
}

func waitEvent(t *testing.T, events chan string, want string) {
	t.Helper()
	deadline := time.After(10 * time.Second)
	for {
		select {
		case event := <-events:
			if event == want {
				return
			}
		case <-deadline:
			t.Fatalf("no %s", want)
		}
	}
}

// TestTasksGoToTheirPerson: a task with a role reaches the person who has it,
// and only their computer's AI may run it.
func TestTasksGoToTheirPerson(t *testing.T) {
	ownerProjects := &ProjectService{}
	p, err := ownerProjects.keep(project.Create(t.TempDir(), "Nour"))
	must(t, err)
	owner := newTeamService(ownerProjects, t.TempDir())
	ownerProjects.assign = owner.assign
	me, err := owner.device()
	must(t, err)
	people := team.People{}
	people.Add(me, true)
	sara := team.Device{ID: "sara-laptop", Name: "Sara"}
	people.Add(sara, false)
	must(t, team.WritePeople(p.Dir, people))
	must(t, os.WriteFile(filepath.Join(p.Dir, "tasks.json"), []byte(`[
		{"number":1,"title":"Logo","state":"open","labels":["role:design"]},
		{"number":2,"title":"Invoice PDF","state":"open","role":"pdfs"},
		{"number":3,"title":"Call the client","state":"open","for":"sara-laptop"}]`), 0o644))

	if _, err := owner.SetRoles("sara-laptop", []string{"design", "cooking"}); err != nil {
		t.Fatal(err)
	}
	got, err := owner.People()
	must(t, err)
	if got.Me != me.ID || !slices.Equal(got.People[1].Roles, []string{"design"}) {
		t.Fatalf("people: %+v", got)
	}
	report, err := ownerProjects.Progress()
	must(t, err)
	whose := map[int]string{}
	for _, item := range report.Items {
		whose[item.Number] = fmt.Sprintf("%s %v", item.Person, item.Mine)
	}
	if whose[1] != "Sara false" || whose[2] != me.Name+" true" || whose[3] != "Sara false" {
		t.Errorf("whose: %v", whose)
	}

	// The owner's Studio refuses to run Sara's task on its own AI.
	chats := newChatService(ownerProjects, &pretendAI{}, &TerminalService{projects: ownerProjects})
	chats.lookPath = func(string) (string, error) { return "", errors.New("not installed") }
	if _, err := chats.StartTask("claude", "", 1); err == nil || !strings.Contains(err.Error(), "Sara") {
		t.Errorf("ran Sara's task here: %v", err)
	}
	chat, err := chats.StartTask("claude", "", 2)
	must(t, err)
	t.Cleanup(func() { chats.Close(chat.ID) })
	deadline := time.Now().Add(10 * time.Second)
	for !slices.ContainsFunc(chats.Chats(), func(c Chat) bool { return strings.Contains(c.Title, "#2") }) {
		if time.Now().After(deadline) {
			t.Fatal("the task was never sent to the AI")
		}
		time.Sleep(20 * time.Millisecond)
	}
}
