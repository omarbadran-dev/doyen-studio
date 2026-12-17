// Package progress turns a list of tasks into the progress ring, with the same
// formula as studio/progress.mjs.
package progress

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
)

// Issue is one task: from a tasks.json file or from GitHub.
type Issue struct {
	Number int      `json:"number"`
	Title  string   `json:"title"`
	State  string   `json:"state"` // "open" or "closed"
	Labels []string `json:"labels"`
	Role   string   `json:"role,omitempty"` // the kind of work, such as design; also a role:… label
	For    string   `json:"for,omitempty"`  // the id of the person it is for, if one is named
}

// Count is how many of something are done.
type Count struct {
	Done  int `json:"done"`
	Total int `json:"total"`
}

// Report is what the ring shows.
type Report struct {
	Percent int    `json:"percent"`
	Tasks   Count  `json:"tasks"`
	Checks  Count  `json:"checks"`
	Source  string `json:"source"`          // "tasks", "github", "journey", or "none" when there is nothing to count
	Items   []Item `json:"items,omitempty"` // the tasks themselves, when they come from a list
}

// Item is one task, as the dashboard lists it.
type Item struct {
	Number   int    `json:"number,omitempty"`
	Title    string `json:"title"`
	Done     bool   `json:"done"`
	InReview bool   `json:"inReview,omitempty"` // an open pull request finishes it
	Check    bool   `json:"check,omitempty"`    // a check a person makes
	Role     string `json:"role,omitempty"`     // the kind of work
	For      string `json:"for,omitempty"`      // the person named for it
	// On a team: whose it is, and whether it is this computer's to run.
	Person string `json:"person,omitempty"`
	Mine   bool   `json:"mine,omitempty"`
}

// Weight says how much a task counts: a big piece of work three times, a human
// check twice, anything else once.
func Weight(labels []string) int {
	switch {
	case slices.Contains(labels, "major"):
		return 3
	case slices.Contains(labels, "check"):
		return 2
	}
	return 1
}

// Of computes the ring. inReview holds the numbers of open issues that an open
// pull request closes; they count half.
func Of(issues []Issue, inReview map[int]bool) Report {
	var r Report
	done, total := 0, 0 // in halves, so nothing is rounded before the end
	for _, issue := range issues {
		weight := Weight(issue.Labels)
		closed := issue.State == "closed"
		total += 2 * weight
		switch {
		case closed:
			done += 2 * weight
		case inReview[issue.Number]:
			done += weight
		}
		check := slices.Contains(issue.Labels, "check")
		role := issue.Role
		for _, label := range issue.Labels {
			if name, ok := strings.CutPrefix(label, "role:"); ok && role == "" {
				role = name
			}
		}
		r.Items = append(r.Items, Item{Number: issue.Number, Title: issue.Title, Done: closed, InReview: !closed && inReview[issue.Number], Check: check, Role: role, For: issue.For})
		group := &r.Tasks
		if check {
			group = &r.Checks
		}
		group.Total++
		if closed {
			group.Done++
		}
	}
	if total > 0 {
		// Rounded down, so 100 appears only when every issue, checks included, is closed.
		r.Percent = 100 * done / total
	}
	return r
}

// Journey is the ring of a project that has no task list yet: the stages passed.
func Journey(stage, stages int) Report {
	done := min(max(stage-1, 0), stages)
	return Report{Percent: 100 * done / stages, Tasks: Count{Done: done, Total: stages}, Source: "journey"}
}

// FromFile reads a tasks.json file in the format of studio/issues.json.
func FromFile(path string) (Report, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return Report{}, err
	}
	var issues []Issue
	if err := json.Unmarshal(data, &issues); err != nil {
		return Report{}, fmt.Errorf("%s: %w", path, err)
	}
	r := Of(issues, nil)
	r.Source = "tasks"
	return r, nil
}

// ErrNoGitHub means the issues cannot be read: GitHub's gh tool is missing, not
// signed in, or the repository is not on GitHub.
var ErrNoGitHub = errors.New("no GitHub issues available")

// FromGitHub reads the issues of the repository in dir with GitHub's own tool,
// gh, signed in by the user, through GitHub's REST API. Studio never sees
// their token.
func FromGitHub(ctx context.Context, dir string) (Report, error) {
	if _, err := exec.LookPath("gh"); err != nil {
		return Report{}, ErrNoGitHub
	}
	slug, ok := gitHubRepo(ctx, dir)
	if !ok {
		return Report{}, ErrNoGitHub
	}
	issues, err := pages(ctx, dir, "repos/"+slug+"/issues?state=all")
	if err != nil {
		return Report{}, err
	}
	pulls, err := pages(ctx, dir, "repos/"+slug+"/pulls?state=open")
	if err != nil {
		return Report{}, err
	}
	return parseGitHub(issues, pulls)
}

// gitHubRepo is owner/name of the repository's origin on github.com.
func gitHubRepo(ctx context.Context, dir string) (string, bool) {
	cmd := execx.Command(ctx, "git", "-C", dir, "remote", "get-url", "origin")
	out, err := cmd.Output()
	if err != nil {
		return "", false
	}
	return repoSlug(strings.TrimSpace(string(out)))
}

var gitHubURL = regexp.MustCompile(`github\.com[/:]([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?/?$`)

// repoSlug reads owner/name from an https or SSH address on github.com.
func repoSlug(url string) (string, bool) {
	m := gitHubURL.FindStringSubmatch(url)
	if m == nil {
		return "", false
	}
	return m[1] + "/" + m[2], true
}

// pages reads every page of a list from GitHub's REST API, as one JSON list.
func pages(ctx context.Context, dir, path string) ([]byte, error) {
	all := []json.RawMessage{}
	for page := 1; page <= 30; page++ {
		out, err := gh(ctx, dir, "api", "-X", "GET", fmt.Sprintf("%s&per_page=100&page=%d", path, page))
		if err != nil {
			return nil, err
		}
		var items []json.RawMessage
		if err := json.Unmarshal(out, &items); err != nil {
			return nil, err
		}
		all = append(all, items...)
		if len(items) < 100 {
			break
		}
	}
	return json.Marshal(all)
}

func gh(ctx context.Context, dir string, args ...string) ([]byte, error) {
	cmd := execx.Command(ctx, "gh", args...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), "GH_PROMPT_DISABLED=1")
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("%w: %s", ErrNoGitHub, strings.TrimSpace(stderr.String()))
	}
	return stdout.Bytes(), nil
}

// closes finds the issues a pull request says it closes, as GitHub does.
var closes = regexp.MustCompile(`(?i)\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)`)

// parseGitHub reads the REST API's issues and open pull requests. Pull
// requests in the issue list, and issues closed as not planned, are left out.
func parseGitHub(issueList, pullList []byte) (Report, error) {
	var raw []struct {
		Number      int             `json:"number"`
		Title       string          `json:"title"`
		State       string          `json:"state"`
		StateReason string          `json:"state_reason"`
		PullRequest json.RawMessage `json:"pull_request"`
		Labels      []struct {
			Name string `json:"name"`
		} `json:"labels"`
	}
	if err := json.Unmarshal(issueList, &raw); err != nil {
		return Report{}, err
	}
	var pulls []struct {
		Title string `json:"title"`
		Body  string `json:"body"`
	}
	if err := json.Unmarshal(pullList, &pulls); err != nil {
		return Report{}, err
	}
	issues := []Issue{}
	for _, i := range raw {
		if len(i.PullRequest) > 0 || i.StateReason == "not_planned" {
			continue
		}
		issue := Issue{Number: i.Number, Title: i.Title, State: strings.ToLower(i.State)}
		for _, label := range i.Labels {
			issue.Labels = append(issue.Labels, label.Name)
		}
		issues = append(issues, issue)
	}
	inReview := map[int]bool{}
	for _, pull := range pulls {
		for _, m := range closes.FindAllStringSubmatch(pull.Title+"\n"+pull.Body, -1) {
			if n, err := strconv.Atoi(m[1]); err == nil {
				inReview[n] = true
			}
		}
	}
	r := Of(issues, inReview)
	r.Source = "github"
	return r, nil
}
