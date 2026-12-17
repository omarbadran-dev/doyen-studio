package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// PreviewService runs the site's dev server for the build stage, so the person
// sees each part inside Studio. The site kit mounts Agentation in development:
// its notes come back to Studio from the page and are kept in notesFile, for
// the person to send to a session.
type PreviewService struct {
	projects *ProjectService
	lookPath func(string) (string, error)
	command  func(npm, dir string, port int) *exec.Cmd
	wait     time.Duration // how long the dev server may take to answer

	mu      sync.Mutex
	running *devServer
}

type devServer struct {
	dir     string
	url     string
	kill    func()
	done    chan struct{}
	output  *execx.Tail
	problem string // set when it stopped by itself
}

func newPreviewService(projects *ProjectService) *PreviewService {
	return &PreviewService{
		projects: projects,
		lookPath: exec.LookPath,
		command: func(npm, dir string, port int) *exec.Cmd {
			// Vite takes these after "--"; 127.0.0.1 keeps the site off the network.
			cmd := exec.Command(npm, "run", "dev", "--", "--port", fmt.Sprint(port), "--strictPort", "--host", "127.0.0.1")
			cmd.Dir = dir
			return cmd
		},
		wait: 90 * time.Second,
	}
}

const notesFile = "notes/preview-notes.md"

// PreviewView says whether the site can be previewed and where.
type PreviewView struct {
	HasSite   bool   `json:"hasSite"`   // site/package.json exists
	HasDev    bool   `json:"hasDev"`    // it has a dev script
	Installed bool   `json:"installed"` // site/node_modules exists
	CanNpm    bool   `json:"canNpm"`
	Running   bool   `json:"running"`
	URL       string `json:"url"`
	Problem   string `json:"problem"` // why the last preview stopped
	NotesFile string `json:"notesFile"`
	Notes     int    `json:"notes"` // notes sent from the page so far
}

// Preview reads where the preview stands.
func (s *PreviewService) Preview() (PreviewView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return PreviewView{}, errNoProject
	}
	site := filepath.Join(dir, "site")
	view := PreviewView{NotesFile: notesFile, Installed: exists(site, "node_modules")}
	if data, err := os.ReadFile(filepath.Join(site, "package.json")); err == nil {
		view.HasSite = true
		var pkg struct {
			Scripts map[string]string `json:"scripts"`
		}
		view.HasDev = json.Unmarshal(data, &pkg) == nil && strings.TrimSpace(pkg.Scripts["dev"]) != ""
	}
	_, err := s.lookPath("npm")
	view.CanNpm = err == nil
	if data, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(notesFile))); err == nil {
		view.Notes = strings.Count(string(data), "\n## ")
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if r := s.running; r != nil && r.dir == dir {
		select {
		case <-r.done:
			view.Problem = r.problem
		default:
			view.Running, view.URL = true, r.url
		}
	}
	return view, nil
}

// Start runs the site's dev script and waits until the page answers.
func (s *PreviewService) Start() (PreviewView, error) {
	view, err := s.Preview()
	if err != nil {
		return view, err
	}
	switch {
	case view.Running:
		return view, nil
	case !view.HasSite:
		return view, errors.New(lang.T("لسه مفيش موقع في فولدر site", "There is no site in the site folder yet"))
	case !view.HasDev:
		return view, errors.New(lang.T("ملف site/package.json مفيهوش أمر dev", "site/package.json has no dev script"))
	case !view.CanNpm:
		return view, errors.New(lang.T("نزّل Node.js الأول", "Install Node.js first"))
	case !view.Installed:
		return view, errors.New(lang.T("مكتبات الموقع لسه متنزّلتش: شغّل npm install في فولدر site", "The site's libraries are not installed yet: run npm install in the site folder"))
	}
	npm, _ := s.lookPath("npm")
	dir := s.projects.openDir()
	port, err := freePort()
	if err != nil {
		return view, err
	}
	output := &execx.Tail{}
	cmd := s.command(npm, filepath.Join(dir, "site"), port)
	cmd.Stdout, cmd.Stderr = output, output
	kill, err := execx.Start(cmd)
	if err != nil {
		return view, err
	}
	r := &devServer{dir: dir, url: fmt.Sprintf("http://127.0.0.1:%d/", port), kill: kill, done: make(chan struct{}), output: output}
	go func() {
		err := cmd.Wait()
		s.mu.Lock()
		if err != nil {
			r.problem = lastLines(output.String(), 6)
		}
		s.mu.Unlock()
		close(r.done)
	}()

	s.mu.Lock()
	old := s.running
	s.running = r
	s.mu.Unlock()
	if old != nil {
		old.kill()
	}

	deadline := time.Now().Add(s.wait)
	client := http.Client{Timeout: 2 * time.Second}
	for {
		select {
		case <-r.done:
			return s.Preview()
		default:
		}
		if res, err := client.Get(r.url); err == nil {
			res.Body.Close()
			return s.Preview()
		}
		if time.Now().After(deadline) {
			kill()
			<-r.done
			return s.Preview()
		}
		time.Sleep(300 * time.Millisecond)
	}
}

// Stop ends the dev server.
func (s *PreviewService) Stop() error {
	s.mu.Lock()
	r := s.running
	s.running = nil
	s.mu.Unlock()
	if r != nil {
		r.kill()
	}
	return nil
}

// AddNotes keeps the notes the person wrote on the page with Agentation, as the
// markdown it sends, under the time they came.
func (s *PreviewService) AddNotes(markdown string) (PreviewView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return PreviewView{}, errNoProject
	}
	markdown = strings.TrimSpace(markdown)
	if markdown == "" {
		return s.Preview()
	}
	if len(markdown) > 64<<10 {
		return PreviewView{}, errors.New(lang.T("الملاحظات أطول من اللازم", "The notes are too long"))
	}
	path := filepath.Join(dir, filepath.FromSlash(notesFile))
	old, err := os.ReadFile(path)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return PreviewView{}, err
	}
	if len(old) == 0 {
		old = []byte(lang.T("# ملاحظات المعاينة\n\nاللي اتكتب على الصفحة نفسها وقت البناء.\n", "# Preview notes\n\nWhat was written on the page itself during the build.\n"))
	}
	// A "## " inside the notes would count as another batch.
	body := strings.ReplaceAll("\n"+markdown, "\n## ", "\n### ")
	next := fmt.Appendf(old, "\n## %s\n%s\n", time.Now().Format("2006-01-02 15:04"), body)
	if err := putFile(path, next); err != nil {
		return PreviewView{}, err
	}
	return s.Preview()
}

// NotesPrompt asks a session to work through the notes.
func (s *PreviewService) NotesPrompt(markdown string) string {
	return lang.T(
		"دي ملاحظات العميل على المعاينة، كل واحدة على عنصر في الصفحة. اعمل كل واحدة في الكود وقول عملت إيه في كل واحدة، ومتغيّرش حاجة تانية:\n\n",
		"These are notes on the preview, each on an element of the page. Make each change in the code, say what you did for each one, and change nothing else:\n\n") +
		strings.TrimSpace(markdown)
}

// ServiceShutdown ends the dev server when the app closes.
func (s *PreviewService) ServiceShutdown() error { return s.Stop() }

func freePort() (int, error) {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer l.Close()
	return l.Addr().(*net.TCPAddr).Port, nil
}

func lastLines(text string, n int) string {
	lines := strings.Split(strings.TrimSpace(text), "\n")
	if len(lines) > n {
		lines = lines[len(lines)-n:]
	}
	return strings.Join(lines, "\n")
}
