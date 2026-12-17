package main

import (
	"context"
	"errors"
	"io/fs"
	"log"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/dashboard"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/gitgraph"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/progress"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/stats"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// ProjectService is what the interface can ask Go to do with projects. It
// remembers which project is open, so the interface never sends a folder path,
// except in a web browser, which has no folder picker.
type ProjectService struct {
	home  string     // Studio's own folder; empty keeps no list of recent projects
	stats *stats.Log // nil counts nothing

	mu  sync.Mutex
	dir string // folder of the open project; empty when none is open

	// assign marks whose each task is, on a team project; nil leaves them.
	assign func(dir string, items []progress.Item)
}

// Recent is a project that was opened before.
type Recent struct {
	Dir    string `json:"dir"`
	Name   string `json:"name"`
	Opened string `json:"opened"` // RFC 3339
}

const keptRecent = 8

// Create asks where the new project folder should go, then creates and opens it.
// It returns null if the user closes the folder picker.
func (s *ProjectService) Create(name string) (*project.Project, error) {
	parent, err := pickFolder(lang.T("اختار المكان اللي هيتعمل فيه فولدر المشروع", "Choose where to make the project folder"), s.pickerStart())
	if parent == "" || err != nil {
		return nil, err
	}
	return s.keep(project.Create(parent, name))
}

// Open asks for a project folder and opens it. It returns null if the user
// closes the folder picker.
func (s *ProjectService) Open() (*project.Project, error) {
	dir, err := pickFolder(lang.T("اختار فولدر المشروع", "Choose the project folder"), s.pickerStart())
	if dir == "" || err != nil {
		return nil, err
	}
	return s.keep(project.Open(dir))
}

// CreateIn creates a project inside the folder typed in a web browser.
func (s *ProjectService) CreateIn(parent, name string) (*project.Project, error) {
	parent, err := typedFolder(parent)
	if err != nil {
		return nil, err
	}
	return s.keep(project.Create(parent, name))
}

// OpenPath opens the project folder typed in a web browser.
func (s *ProjectService) OpenPath(path string) (*project.Project, error) {
	dir, err := typedFolder(path)
	if err != nil {
		return nil, err
	}
	return s.keep(project.Open(dir))
}

// typedFolder checks a folder path typed by the user, which only the browser
// version accepts.
func typedFolder(path string) (string, error) {
	if !serverMode {
		return "", errors.New(lang.T("اختار الفولدر من الشباك بتاعه", "Choose the folder with the folder picker"))
	}
	path = strings.Trim(strings.TrimSpace(path), `"`)
	if path == "" || !filepath.IsAbs(path) {
		return "", errors.New(lang.T("اكتب مسار الفولدر كامل", "Type the full path of the folder"))
	}
	if info, err := os.Stat(path); err != nil || !info.IsDir() {
		return "", errors.New(lang.T("مفيش فولدر في المسار ده", "There is no folder at that path"))
	}
	return filepath.Clean(path), nil
}

// Recent lists the projects opened before that are still there, newest first.
func (s *ProjectService) Recent() []Recent {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.DeleteFunc(s.readRecent(), func(r Recent) bool {
		info, err := os.Stat(r.Dir)
		return err != nil || !info.IsDir()
	})
}

// OpenRecent opens a project from the Recent list.
func (s *ProjectService) OpenRecent(dir string) (*project.Project, error) {
	if !slices.ContainsFunc(s.Recent(), func(r Recent) bool { return r.Dir == dir }) {
		return nil, errors.New(lang.T("المشروع ده مش في القايمة", "That project is not in the list"))
	}
	return s.keep(project.Open(dir))
}

// Close goes back to the start screen.
func (s *ProjectService) Close() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.dir = ""
}

// Approve passes the gate of the given stage in the open project.
func (s *ProjectService) Approve(stage int) (*project.Project, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.dir == "" {
		return nil, errNoProject
	}
	p, err := project.Approve(s.dir, stage)
	if err != nil {
		return nil, err
	}
	if s.stats != nil {
		if _, err := s.stats.Finished(time.Now()); err != nil {
			log.Printf("stats: %v", err)
		}
	}
	return &p, nil
}

// SetDeal records where the quotation stands with the client: sent, accepted
// or paid, one step at a time. Nothing is sent to anyone.
func (s *ProjectService) SetDeal(status string) (*project.Project, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.dir == "" {
		return nil, errNoProject
	}
	p, err := project.SetDeal(s.dir, status)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// setRepo records where the site's code is kept; DesignService does the work.
func (s *ProjectService) setRepo(repo project.Repo) (project.Project, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.dir == "" {
		return project.Project{}, errNoProject
	}
	return project.SetRepo(s.dir, repo)
}

// setLaunch records the site's domain and its last check, with the lock held.
func (s *ProjectService) setLaunch(launch project.Launch) (project.Project, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.dir == "" {
		return project.Project{}, errNoProject
	}
	return project.SetLaunch(s.dir, launch)
}

// Progress is what the ring shows: the project's tasks.json if it has one,
// else the issues of its GitHub repository, else the stages of the journey.
func (s *ProjectService) Progress() (progress.Report, error) {
	dir := s.openDir()
	if dir == "" {
		return progress.Report{}, errNoProject
	}
	report, err := s.progress(dir)
	if err == nil && s.assign != nil {
		s.assign(dir, report.Items)
	}
	return report, err
}

func (s *ProjectService) progress(dir string) (progress.Report, error) {
	report, err := progress.FromFile(filepath.Join(dir, "tasks.json"))
	if err == nil || !errors.Is(err, fs.ErrNotExist) {
		return report, err
	}
	if repo, ok := gitgraph.Repository(dir); ok {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		report, err := progress.FromGitHub(ctx, repo)
		if err == nil && report.Tasks.Total+report.Checks.Total > 0 {
			return report, nil
		}
	}
	p, err := project.Open(dir)
	if err != nil {
		return progress.Report{}, err
	}
	if p.Plain {
		return progress.Report{Source: "none"}, nil
	}
	return progress.Journey(p.Stage, project.Stages), nil
}

// Dashboard is how the person arranged the open project's dashboard.
func (s *ProjectService) Dashboard() (dashboard.Layout, error) {
	dir := s.openDir()
	if dir == "" {
		return dashboard.Layout{}, errNoProject
	}
	return dashboard.Load(dir)
}

// SetDashboard keeps a new arrangement of the open project's dashboard.
func (s *ProjectService) SetDashboard(layout dashboard.Layout) error {
	dir := s.openDir()
	if dir == "" {
		return errNoProject
	}
	return dashboard.Save(dir, layout)
}

// ShowFolder opens the folder of the open project in the system's file manager.
func (s *ProjectService) ShowFolder() error {
	dir := s.openDir()
	if dir == "" {
		return errNoProject
	}
	return application.Get().Env.OpenFileManager(dir, false)
}

// OpenInObsidian opens the project's notes map in Obsidian, writing any note
// that is missing first. Obsidian only opens folders it knows as vaults, so the
// first time the user adds the folder there with "Open folder as vault".
func (s *ProjectService) OpenInObsidian() error {
	dir := s.openDir()
	if dir == "" {
		return errNoProject
	}
	p, err := project.Open(dir)
	if err != nil {
		return err
	}
	if p.Plain {
		return errors.New(lang.T("خريطة الملاحظات لمشاريع العملاء بس", "The notes map is for client projects only"))
	}
	if err := project.EnsureNotes(dir, p.Name); err != nil {
		return err
	}
	// Obsidian reads "+" as a plus sign, so spaces are written as %20.
	index := strings.ReplaceAll(url.QueryEscape(filepath.Join(dir, project.NotesIndex)), "+", "%20")
	return application.Get().Browser.OpenURL("obsidian://open?path=" + index)
}

// Current returns the open project, or null when none is open. A window asks
// for it when it loads.
func (s *ProjectService) Current() (*project.Project, error) {
	dir := s.openDir()
	if dir == "" {
		return nil, nil
	}
	return s.keep(project.Open(dir))
}

// openDir is the folder of the open project, or "" when none is open.
func (s *ProjectService) openDir() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.dir
}

// errNoProject is returned when something needs an open project.
var errNoProject = noProject{}

type noProject struct{}

func (noProject) Error() string {
	return lang.T("مفيش مشروع مفتوح", "No project is open")
}

// keep makes p the open project and puts it at the top of the recent list.
func (s *ProjectService) keep(p project.Project, err error) (*project.Project, error) {
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.dir = p.Dir
	if s.home != "" {
		list := slices.DeleteFunc(s.readRecent(), func(r Recent) bool { return r.Dir == p.Dir })
		list = slices.Insert(list, 0, Recent{Dir: p.Dir, Name: p.Name, Opened: time.Now().UTC().Format(time.RFC3339)})
		if err := jsonfile.Write(s.recentFile(), list[:min(len(list), keptRecent)]); err != nil {
			log.Printf("recent projects: %v", err)
		}
	}
	return &p, nil
}

func (s *ProjectService) recentFile() string { return filepath.Join(s.home, "recent.json") }

// readRecent reads the saved list. The caller holds the lock.
func (s *ProjectService) readRecent() []Recent {
	list := []Recent{}
	if s.home == "" {
		return list
	}
	if err := jsonfile.Read(s.recentFile(), &list); err != nil {
		log.Printf("recent projects: %v", err)
	}
	return list
}

// pickerStart is where the folder picker opens: beside the open project, or in
// the user's home folder.
func (s *ProjectService) pickerStart() string {
	if dir := s.openDir(); dir != "" {
		return filepath.Dir(dir)
	}
	home, _ := os.UserHomeDir() // empty on failure: the system chooses
	return home
}

// pickFolder shows the system's folder picker. An empty path means the user
// closed it.
func pickFolder(title, start string) (string, error) {
	if serverMode {
		return "", errors.New(lang.T("اكتب مسار الفولدر بدل ما تختاره", "Type the folder's path instead"))
	}
	app := application.Get()
	dir, err := app.Dialog.OpenFile().
		SetTitle(title).
		SetDirectory(start).
		CanChooseDirectories(true).
		CanChooseFiles(false).
		CanCreateDirectories(true).
		AttachToWindow(app.Window.Current()).
		PromptForSingleSelection()
	// Windows reports a closed picker as an error, and Wails does not export it.
	if err != nil && strings.Contains(err.Error(), "cancelled by user") {
		return "", nil
	}
	return dir, err
}
