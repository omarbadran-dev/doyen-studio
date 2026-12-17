package main

import (
	"os"
	"slices"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/dashboard"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/stats"
)

func TestRecentProjectsAreNewestFirstAndOnlyThoseCanBeOpened(t *testing.T) {
	service := &ProjectService{home: t.TempDir()}
	parent := t.TempDir()
	first, err := service.keep(project.Create(parent, "first"))
	must(t, err)
	second, err := service.keep(project.Create(parent, "second"))
	must(t, err)

	recent := service.Recent()
	if len(recent) != 2 || recent[0].Dir != second.Dir || recent[1].Name != "first" {
		t.Fatalf("got %+v", recent)
	}
	if _, err := service.OpenRecent(parent); err == nil {
		t.Error("opened a folder that is not in the list")
	}
	opened, err := service.OpenRecent(first.Dir)
	must(t, err)
	if opened.Name != "first" || service.Recent()[0].Dir != first.Dir {
		t.Errorf("opening moves a project to the top, got %+v", service.Recent())
	}

	must(t, os.RemoveAll(second.Dir))
	if got := service.Recent(); len(got) != 1 {
		t.Errorf("a deleted project is still listed: %+v", got)
	}
	service.Close()
	if current, err := service.Current(); current != nil || err != nil {
		t.Errorf("after Close: %+v, %v", current, err)
	}
}

func TestTheDesktopAppNeverTakesATypedPath(t *testing.T) {
	if serverMode {
		t.Skip("the browser version takes typed paths")
	}
	service := &ProjectService{}
	if _, err := service.OpenPath(t.TempDir()); err == nil {
		t.Error("OpenPath worked")
	}
	if _, err := service.CreateIn(t.TempDir(), "client"); err == nil {
		t.Error("CreateIn worked")
	}
}

func TestAnApprovalCountsAsAFinishedTask(t *testing.T) {
	work := stats.Open(t.TempDir())
	service := &ProjectService{stats: work}
	_, err := service.keep(project.Create(t.TempDir(), "client"))
	must(t, err)

	_, err = service.Approve(1)
	must(t, err)

	today, err := work.Today(time.Now())
	must(t, err)
	if today.Done != 1 {
		t.Errorf("got %+v", today)
	}
	report, err := service.Progress()
	must(t, err)
	if report.Source != "journey" || report.Percent != 10 {
		t.Errorf("a project with no task list shows its journey, got %+v", report)
	}
}

func TestTheDashboardKeepsItsArrangement(t *testing.T) {
	projects := &ProjectService{}
	if _, err := projects.Dashboard(); err == nil {
		t.Error("a dashboard with no project open")
	}
	_, err := projects.keep(project.Create(t.TempDir(), "client"))
	must(t, err)
	must(t, projects.SetDashboard(dashboard.Layout{Order: []string{"tasks", "progress"}, Hidden: []string{"today"}}))
	layout, err := projects.Dashboard()
	must(t, err)
	if !slices.Equal(layout.Order, []string{"tasks", "progress"}) || !slices.Equal(layout.Hidden, []string{"today"}) {
		t.Errorf("layout = %+v", layout)
	}
}
