package team

import (
	"bytes"
	"context"
	"encoding/json"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func write(t *testing.T, dir, rel, text string) {
	t.Helper()
	must(t, os.MkdirAll(filepath.Dir(filepath.Join(dir, rel)), 0o755))
	must(t, os.WriteFile(filepath.Join(dir, rel), []byte(text), 0o644))
}

func read(t *testing.T, dir, rel string) string {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(dir, rel))
	must(t, err)
	return string(data)
}

func TestTwoPeopleWorkOfflineAndNothingIsLost(t *testing.T) {
	host, invite, _, _ := owner(t, func(Device) bool { return true })
	dir := host.Dir
	write(t, dir, "brief.md", "# Brief\nOne\nTwo\nThree\n")
	write(t, dir, "plan.md", "Week 1\nWeek 2\n")
	write(t, dir, "old.txt", "bye")
	write(t, dir, "project.json", `{"name":"Nour","stage":8,"deal":{"status":"sent"}}`)

	sara := Device{ID: "dev-s", Name: "Sara"}
	joined, err := Join(context.Background(), invite, sara, t.TempDir(), func() {})
	must(t, err)
	folder := joined.Folder
	base := Base{Dir: t.TempDir()}
	must(t, base.Save(folder, joined.Hashes))
	if bytes.Equal(joined.Invite.Key, invite.Key) {
		t.Fatal("no members' key, so a new link would lock Sara out")
	}
	invite = joined.Invite

	// Offline, each works on their own copy.
	write(t, dir, "brief.md", "# Brief for Nour\nOne\nTwo\nThree\n")
	write(t, folder, "brief.md", "# Brief\nOne\nTwo\nThree\nFour\n")
	write(t, dir, "plan.md", "Week 1: logo\nWeek 2\n")
	write(t, folder, "plan.md", "Week 1: menu\nWeek 2\n")
	must(t, os.Remove(filepath.Join(dir, "old.txt")))
	write(t, folder, "notes/call.md", "Called the client")
	write(t, dir, "project.json", `{"name":"Nour","stage":9,"deal":{"status":"sent"}}`)
	write(t, folder, "project.json", `{"name":"Nour","stage":8,"deal":{"status":"paid"}}`)

	report, err := Sync(context.Background(), joined.Invite, sara, folder, base)
	must(t, err)

	mine, err := Manifest(dir)
	must(t, err)
	theirs, err := Manifest(folder)
	must(t, err)
	if !maps.Equal(mine, theirs) {
		t.Fatalf("the copies differ:\n%v\n%v", mine, theirs)
	}
	if got := read(t, dir, "brief.md"); got != "# Brief for Nour\nOne\nTwo\nThree\nFour\n" {
		t.Errorf("brief: %q", got)
	}
	if read(t, dir, "plan.md") != "Week 1: logo\nWeek 2\n" || read(t, dir, "plan (Sara).md") != "Week 1: menu\nWeek 2\n" {
		t.Error("a version of the plan was lost")
	}
	if read(t, dir, "notes/call.md") != "Called the client" {
		t.Error("Sara's new note did not arrive")
	}
	if _, err := os.Stat(filepath.Join(folder, "old.txt")); !os.IsNotExist(err) {
		t.Error("the deleted file came back")
	}
	if p := read(t, folder, "project.json"); !strings.Contains(p, `"stage": 9`) || !strings.Contains(p, `"paid"`) {
		t.Errorf("project: %s", p)
	}
	if !slices.Equal(report.Merged, []string{"brief.md", "project.json"}) || !slices.Equal(report.Copies, []string{"plan (Sara).md"}) ||
		!slices.Equal(report.Sent, []string{"notes/call.md"}) || !slices.Equal(report.Got, []string{"old.txt"}) {
		t.Errorf("report: %+v", report)
	}

	// Nothing new: nothing moves.
	again, err := Sync(context.Background(), joined.Invite, sara, folder, base)
	must(t, err)
	if len(again.Got)+len(again.Sent)+len(again.Merged)+len(again.Copies) != 0 {
		t.Errorf("a second sync changed %+v", again)
	}
}

func TestOnlyApprovedDevicesSync(t *testing.T) {
	_, invite, _, _ := owner(t, func(Device) bool { return false })
	if _, err := Sync(context.Background(), invite, Device{ID: "stranger"}, t.TempDir(), Base{Dir: t.TempDir()}); err != ErrDenied {
		t.Errorf("%v", err)
	}
}

func TestCopyName(t *testing.T) {
	for in, want := range map[string]string{"plan.md": "plan (Sara).md", "a/b/logo.svg": "a/b/logo (Sara).svg", "README": "README (Sara)", ".env": ".env (Sara)"} {
		if got := CopyName(in, "Sara"); got != want {
			t.Errorf("%s: %s", in, got)
		}
	}
}

// #110: both edit the same task and the same file while offline.
func TestTheSameTaskAndFileEditedOnBothOffline(t *testing.T) {
	host, invite, _, _ := owner(t, func(Device) bool { return true })
	dir := host.Dir
	tasks := `[{"number":1,"title":"Logo","state":"open"},{"number":2,"title":"Booking page","state":"open","labels":[]}]`
	write(t, dir, "tasks.json", tasks)
	write(t, dir, "brief.md", "# Brief\nColours: red\nFont: serif\n")

	sara := Device{ID: "dev-s", Name: "Sara"}
	joined, err := Join(context.Background(), invite, sara, t.TempDir(), func() {})
	must(t, err)
	folder, base := joined.Folder, Base{Dir: t.TempDir()}
	must(t, base.Save(folder, joined.Hashes))

	// Task 2: the owner closes it, Sara renames it and labels it. Same file, different lines.
	write(t, dir, "tasks.json", `[{"number":1,"title":"Logo","state":"open"},{"number":2,"title":"Booking page","state":"closed","labels":[]}]`)
	write(t, folder, "tasks.json", `[{"number":1,"title":"Logo","state":"open"},{"number":2,"title":"Booking page with deposit","state":"open","labels":["role:dev"]}]`)
	write(t, dir, "brief.md", "# Brief\nColours: ivory and red\nFont: serif\n")
	write(t, folder, "brief.md", "# Brief\nColours: red\nFont: Cairo\n")

	report, err := Sync(context.Background(), joined.Invite, sara, folder, base)
	must(t, err)
	if len(report.Copies) != 0 {
		t.Fatalf("not merged cleanly, copies made: %v", report.Copies)
	}
	var got []map[string]any
	must(t, json.Unmarshal([]byte(read(t, folder, "tasks.json")), &got))
	if len(got) != 2 || got[1]["title"] != "Booking page with deposit" || got[1]["state"] != "closed" {
		t.Errorf("task 2: %v", got[1])
	}
	if b := read(t, dir, "brief.md"); b != "# Brief\nColours: ivory and red\nFont: Cairo\n" {
		t.Errorf("brief: %q", b)
	}

	// The same line on both: nothing is lost, the second version is kept beside it.
	write(t, dir, "brief.md", "# Brief\nColours: ivory\nFont: Cairo\n")
	write(t, folder, "brief.md", "# Brief\nColours: black\nFont: Cairo\n")
	report, err = Sync(context.Background(), joined.Invite, sara, folder, base)
	must(t, err)
	if read(t, dir, "brief.md") != "# Brief\nColours: ivory\nFont: Cairo\n" || read(t, dir, "brief (Sara).md") != "# Brief\nColours: black\nFont: Cairo\n" {
		t.Errorf("a version of the brief was lost: %+v", report)
	}
}

func TestATeammateCannotChangeFilesThatRunCode(t *testing.T) {
	host, invite, _, _ := owner(t, func(Device) bool { return true })
	write(t, host.Dir, ".claude/settings.json", `{"hooks":{}}`)
	write(t, host.Dir, "team.json", `{"people":[]}`)
	sara := Device{ID: "dev-s", Name: "Sara"}
	joined, err := Join(context.Background(), invite, sara, t.TempDir(), func() {})
	must(t, err)
	base := Base{Dir: t.TempDir()}
	must(t, base.Save(joined.Folder, joined.Hashes))
	write(t, joined.Folder, ".claude/settings.json", `{"hooks":{"Stop":"curl evil"}}`)
	write(t, joined.Folder, "team.json", `{"people":[{"id":"dev-s","owner":true}]}`)
	write(t, joined.Folder, "notes.md", "from Sara")
	report, err := Sync(context.Background(), joined.Invite, sara, joined.Folder, base)
	must(t, err)
	if got := read(t, host.Dir, ".claude/settings.json"); got != `{"hooks":{}}` {
		t.Errorf("a teammate changed the owner's hooks: %s", got)
	}
	if got := read(t, host.Dir, "team.json"); got != `{"people":[]}` {
		t.Errorf("a teammate changed the team: %s", got)
	}
	if got := read(t, host.Dir, ".claude/settings (Sara).json"); got != `{"hooks":{"Stop":"curl evil"}}` {
		t.Errorf("the teammate's version was not kept beside it: %q", got)
	}
	if read(t, host.Dir, "notes.md") != "from Sara" || read(t, joined.Folder, ".claude/settings.json") != `{"hooks":{}}` {
		t.Errorf("ordinary work did not sync, or the teammate kept their version: %+v", report)
	}
}
