package checks

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"testing"
	"time"
)

// The tests run this test program as the command being checked:
// "exit N" prints and exits with N, "sleep" never ends on its own.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 {
		switch os.Args[1] {
		case "exit":
			fmt.Println("\x1b[31mred\x1b[0m CI=" + os.Getenv("CI"))
			code, _ := strconv.Atoi(os.Args[2])
			os.Exit(code)
		case "sleep":
			time.Sleep(time.Minute)
			os.Exit(0)
		}
	}
	os.Exit(m.Run())
}

func tools(found ...string) func(string) (string, error) {
	return func(name string) (string, error) {
		if slices.Contains(found, name) {
			return name, nil
		}
		return "", errors.New("not found")
	}
}

func commands(p Plan) []string {
	list := []string{}
	for _, s := range p.Steps {
		list = append(list, s.Command)
	}
	return list
}

func write(t *testing.T, path, content string) {
	t.Helper()
	os.MkdirAll(filepath.Dir(path), 0o755)
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestFind(t *testing.T) {
	cases := []struct {
		name, packageJSON, folder string
		tools                     []string
		want                      []string
	}{
		{"doyen check first", `{"scripts":{"build":"vite build"}}`, "", []string{"doyen-check", "npm"}, []string{"doyen-check"}},
		{"npm scripts", `{"scripts":{"build":"vite build","lint":"eslint .","test":"echo \"Error: no test specified\" && exit 1","dev":"vite"}}`, "", []string{"npm"}, []string{"npm run lint", "npm run build"}},
		{"a check script covers the rest", `{"scripts":{"check":"x","build":"y"}}`, "", []string{"npm"}, []string{"npm run check"}},
		{"a site folder", `{"scripts":{"build":"y"}}`, "site", []string{"npm"}, []string{"npm run build"}},
		{"nothing installed", `{"scripts":{"build":"y"}}`, "", nil, []string{}},
		{"no scripts", `{}`, "", []string{"npm"}, []string{}},
	}
	for _, c := range cases {
		dir := t.TempDir()
		write(t, filepath.Join(dir, c.folder, "package.json"), c.packageJSON)
		plan := Find(dir, tools(c.tools...))
		if got := commands(plan); !slices.Equal(got, c.want) || plan.Folder != c.folder {
			t.Errorf("%s: %q in %q, want %q in %q", c.name, got, plan.Folder, c.want, c.folder)
		}
	}
	if got := commands(Find(t.TempDir(), tools("doyen-check", "npm"))); len(got) != 0 {
		t.Errorf("an empty folder: %q", got)
	}
}

func step(command string, args ...string) Step {
	return Step{Command: command, program: os.Args[0], args: args}
}

func TestRun(t *testing.T) {
	cases := []struct {
		name  string
		steps []Step
		want  string
	}{
		{"all pass", []Step{step("a", "exit", "0"), step("b", "exit", "0")}, Passed},
		{"one fails", []Step{step("a", "exit", "1"), step("b", "exit", "0")}, Failed},
		{"doyen check cannot measure", []Step{step("doyen-check", "exit", "2")}, Unmeasured},
		{"2 from anything else is a failure", []Step{step("npm run lint", "exit", "2")}, Failed},
		{"nothing to run", nil, Unmeasured},
	}
	for _, c := range cases {
		report := Run(context.Background(), t.TempDir(), Plan{Steps: c.steps}, os.Environ())
		if report.Result != c.want || len(report.Steps) != len(c.steps) {
			t.Errorf("%s: %+v", c.name, report)
		}
	}
	report := Run(context.Background(), t.TempDir(), Plan{Steps: []Step{step("a", "exit", "0")}}, os.Environ())
	if out := report.Steps[0].Output; out != "red CI=true" {
		t.Errorf("output = %q: no colour codes, and CI set", out)
	}
}

func TestRunStopsAStepThatNeverEnds(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
	defer cancel()
	started := time.Now()
	report := Run(ctx, t.TempDir(), Plan{Steps: []Step{step("sleep", "sleep")}}, os.Environ())
	if report.Result != Unmeasured || time.Since(started) > 20*time.Second {
		t.Errorf("%+v after %v", report, time.Since(started))
	}
	if report.Steps[0].Output == "" {
		t.Error("it does not say why it stopped")
	}
}
