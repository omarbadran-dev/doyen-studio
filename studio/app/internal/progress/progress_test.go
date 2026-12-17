package progress

import (
	"encoding/json"
	"os"
	"testing"
)

// The same cases as studio/progress.test.mjs, so the two formulas stay one.
func TestWeightsAndHalfCredit(t *testing.T) {
	issues := []Issue{
		{Number: 1, State: "closed", Labels: []string{"major"}},
		{Number: 2, State: "open", Labels: []string{"check"}},
		{Number: 3, State: "open"},
	}
	if got := Of(issues, nil); got.Percent != 50 || got.Tasks != (Count{1, 2}) || got.Checks != (Count{0, 1}) {
		t.Errorf("got %+v", got)
	}
	if got := Of(issues, map[int]bool{2: true}); got.Percent != 66 {
		t.Errorf("an open check in review counts half: got %d%%, want 66%%", got.Percent)
	}
}

func TestOnlyFullyDoneReads100(t *testing.T) {
	issues := make([]Issue, 200)
	for i := range issues {
		issues[i] = Issue{State: "closed"}
	}
	issues[0].State = "open"
	if got := Of(issues, nil).Percent; got != 99 {
		t.Errorf("got %d%%, want 99%%", got)
	}
	if got := Of(nil, nil).Percent; got != 0 {
		t.Errorf("with no tasks: got %d%%", got)
	}
}

// The real backlog of Studio, read both ways, must give the same number as the
// app builds into its ring.
func TestReadsTheBacklogOfStudio(t *testing.T) {
	const backlog = "../../../issues.json"
	data, err := os.ReadFile(backlog)
	if err != nil {
		t.Skip("run inside the repository")
	}
	var issues []Issue
	if err := json.Unmarshal(data, &issues); err != nil {
		t.Fatal(err)
	}
	got, err := FromFile(backlog)
	if err != nil {
		t.Fatal(err)
	}
	if got.Source != "tasks" || got.Tasks.Total+got.Checks.Total != len(issues) {
		t.Errorf("got %+v for %d issues", got, len(issues))
	}
}

func TestJourney(t *testing.T) {
	for stage, want := range map[int]int{1: 0, 2: 10, 8: 70, 11: 100} {
		if got := Journey(stage, 10).Percent; got != want {
			t.Errorf("stage %d: got %d%%, want %d%%", stage, got, want)
		}
	}
}

func TestParseWhatGitHubSends(t *testing.T) {
	issues := `[
		{"number":1,"title":"a","state":"closed","state_reason":"completed","labels":[{"name":"major"}]},
		{"number":2,"title":"b","state":"open","state_reason":null,"labels":[]},
		{"number":3,"title":"c","state":"closed","state_reason":"not_planned","labels":[]},
		{"number":4,"title":"a pull request","state":"open","labels":[],"pull_request":{"url":"x"}},
		{"number":5,"title":"d","state":"open","labels":[]}
	]`
	pulls := `[{"title":"Contact form","body":"Before: …\n\n- Fixes #2\n- see #5, not closed"}]`
	got, err := parseGitHub([]byte(issues), []byte(pulls))
	if err != nil {
		t.Fatal(err)
	}
	// 3 done of 5 (the major one counts three), plus half of the one in review.
	if got.Percent != 70 || got.Tasks != (Count{1, 3}) || got.Source != "github" {
		t.Errorf("got %+v", got)
	}
	for _, c := range []struct {
		url, want string
	}{
		{"https://github.com/omarbadran-dev/doyen", "omarbadran-dev/doyen"},
		{"git@github.com:omarbadran-dev/doyen.git", "omarbadran-dev/doyen"},
		{"https://github.com/a/b.c.git", "a/b.c"},
		{"https://gitlab.com/a/b", ""},
	} {
		if got, _ := repoSlug(c.url); got != c.want {
			t.Errorf("repoSlug(%q) = %q", c.url, got)
		}
	}
}

func TestItemsListTheTasks(t *testing.T) {
	r := Of([]Issue{
		{Number: 1, Title: "Home page", State: "closed"},
		{Number: 2, Title: "Contact form", State: "open"},
		{Number: 3, Title: "Check on a phone", State: "open", Labels: []string{"check"}},
	}, map[int]bool{2: true})
	want := []Item{
		{Number: 1, Title: "Home page", Done: true},
		{Number: 2, Title: "Contact form", InReview: true},
		{Number: 3, Title: "Check on a phone", Check: true},
	}
	if len(r.Items) != len(want) {
		t.Fatalf("items = %+v", r.Items)
	}
	for i := range want {
		if r.Items[i] != want[i] {
			t.Errorf("item %d = %+v, want %+v", i, r.Items[i], want[i])
		}
	}
}

func TestARoleLabelGivesTheTaskItsRole(t *testing.T) {
	r := Of([]Issue{{Number: 1, Title: "Logo", State: "open", Labels: []string{"role:design"}}, {Number: 2, Title: "Site", State: "open", Role: "build", Labels: []string{"role:design"}}}, nil)
	if r.Items[0].Role != "design" || r.Items[1].Role != "build" {
		t.Fatalf("roles = %q, %q", r.Items[0].Role, r.Items[1].Role)
	}
}
