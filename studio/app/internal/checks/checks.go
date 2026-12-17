// Package checks runs a project's own checks on the work an AI did: doyen
// check when it is installed, else the project's npm scripts.
//
// Running them runs the project's code, so Studio shows what will run before
// the person says go.
package checks

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// How a step, or a whole run, ended.
const (
	Passed     = "passed"
	Failed     = "failed"
	Unmeasured = "unmeasured" // nothing could be checked
)

// limit is how long one step may take.
const limit = 10 * time.Minute

// Step is one command to run.
type Step struct {
	Command string `json:"command"` // as typed in a terminal

	program string
	args    []string
}

// Plan is what a check would run.
type Plan struct {
	Folder string `json:"folder"` // inside the project; "" is its top
	Steps  []Step `json:"steps"`
}

// Outcome is how one step went.
type Outcome struct {
	Command string `json:"command"`
	Result  string `json:"result"`
	Output  string `json:"output"` // the end of what it printed
}

// Report is how the whole check went.
type Report struct {
	Result string    `json:"result"`
	Steps  []Outcome `json:"steps"`
}

// Find works out what to run for the project in dir. A project with nothing to
// run has no steps.
func Find(dir string, lookPath func(string) (string, error)) Plan {
	// Studio's client projects keep the website in "site".
	folder := ""
	if !isSite(dir) && isSite(filepath.Join(dir, "site")) {
		folder = "site"
	}
	root := filepath.Join(dir, folder)
	plan := Plan{Folder: folder, Steps: []Step{}}
	if !isSite(root) {
		return plan
	}
	if doyen, err := lookPath("doyen-check"); err == nil {
		plan.Steps = append(plan.Steps, Step{Command: "doyen-check", program: doyen})
		return plan
	}
	npm, err := lookPath("npm")
	if err != nil {
		return plan
	}
	var manifest struct {
		Scripts map[string]string `json:"scripts"`
	}
	data, err := os.ReadFile(filepath.Join(root, "package.json"))
	if err != nil || json.Unmarshal(data, &manifest) != nil {
		return plan
	}
	names := []string{"typecheck", "lint", "test", "build"}
	if manifest.Scripts["check"] != "" {
		names = []string{"check"} // the project's own word for "all of them"
	}
	for _, name := range names {
		script := manifest.Scripts[name]
		// npm writes a "test" script that only fails; skip it.
		if script == "" || strings.Contains(script, "no test specified") {
			continue
		}
		plan.Steps = append(plan.Steps, Step{Command: "npm run " + name, program: npm, args: []string{"run", name, "--silent"}})
	}
	return plan
}

func isSite(dir string) bool {
	for _, name := range []string{"package.json", "index.html"} {
		if _, err := os.Stat(filepath.Join(dir, name)); err == nil {
			return true
		}
	}
	return false
}

// Run runs the plan in the project in dir, every step even after one fails.
func Run(ctx context.Context, dir string, plan Plan, env []string) Report {
	report := Report{Result: Unmeasured, Steps: []Outcome{}}
	// CI stops test runners waiting for changes; DOYEN_TRUST_BUILD lets doyen
	// check build, which the person has just asked for.
	env = append(env, "CI=true", "DOYEN_TRUST_BUILD=1", "NO_COLOR=1", "FORCE_COLOR=0")
	for _, step := range plan.Steps {
		outcome := run(ctx, filepath.Join(dir, plan.Folder), step, env)
		report.Steps = append(report.Steps, outcome)
		switch {
		case outcome.Result == Failed:
			report.Result = Failed
		case outcome.Result == Passed && report.Result == Unmeasured:
			report.Result = Passed
		}
	}
	return report
}

var colours = regexp.MustCompile("\x1b\\[[0-9;?]*[ -/]*[@-~]")

func run(ctx context.Context, dir string, step Step, env []string) Outcome {
	ctx, cancel := context.WithTimeout(ctx, limit)
	defer cancel()
	output := &execx.Tail{Limit: 6 << 10}
	cmd := execx.Command(context.Background(), step.program, step.args...)
	cmd.Dir = dir
	cmd.Env = env
	cmd.Stdout, cmd.Stderr = output, output
	cmd.WaitDelay = 2 * time.Second

	finish := func(result, note string) Outcome {
		text := strings.TrimSpace(colours.ReplaceAllString(output.String(), ""))
		if note != "" {
			text = strings.TrimSpace(text + "\n" + note)
		}
		return Outcome{Command: step.Command, Result: result, Output: text}
	}
	kill, err := execx.Start(cmd)
	if err != nil {
		return finish(Unmeasured, err.Error())
	}
	defer kill() // ends anything it left running, such as a server
	ended := make(chan error, 1)
	go func() { ended <- cmd.Wait() }()
	select {
	case err = <-ended:
	case <-ctx.Done():
		kill()
		<-ended
		return finish(Unmeasured, lang.T("خد وقت أطول من اللازم فوقفناه", "It took too long, so it was stopped"))
	}
	var exit *exec.ExitError
	switch {
	case err == nil || errors.Is(err, exec.ErrWaitDelay):
		return finish(Passed, "")
	// doyen-check says 2 when it could not measure.
	case step.Command == "doyen-check" && errors.As(err, &exit) && exit.ExitCode() == 2:
		return finish(Unmeasured, "")
	}
	return finish(Failed, "")
}
