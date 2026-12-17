package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// DesignService keeps the system-design stage: one design document per client
// project, and where the site's code is kept. Keeping it on GitHub is the
// person's choice; only the site/ folder goes there, never the client's papers.
type DesignService struct {
	projects *ProjectService
	lookPath func(string) (string, error)
	run      func(ctx context.Context, dir, program string, args ...string) (string, error)
	reveal   func(path string) error
}

func newDesignService(projects *ProjectService) *DesignService {
	return &DesignService{
		projects: projects,
		lookPath: exec.LookPath,
		run: func(ctx context.Context, dir, program string, args ...string) (string, error) {
			var problems execx.Tail
			cmd := execx.Command(ctx, program, args...)
			cmd.Dir = dir
			cmd.Stderr = &problems
			out, err := cmd.Output()
			if err != nil {
				return "", fmt.Errorf("%w: %s", err, strings.TrimSpace(problems.String()))
			}
			return string(out), nil
		},
		reveal: func(path string) error { return application.Get().Env.OpenFileManager(path, true) },
	}
}

const designFile = "documents/design.md"

// DesignView says where the system-design stage stands.
type DesignView struct {
	File      string       `json:"file"`
	Exists    bool         `json:"exists"`
	Repo      project.Repo `json:"repo"`
	CanGit    bool         `json:"canGit"`    // git is installed
	CanGitHub bool         `json:"canGitHub"` // the GitHub CLI is installed
	Name      string       `json:"name"`      // a name for the GitHub repository
}

var repoName = regexp.MustCompile(`^[A-Za-z0-9._-]{1,100}$`)

// Design reads where the stage stands.
func (s *DesignService) Design() (DesignView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return DesignView{}, errNoProject
	}
	p, err := project.Open(dir)
	if err != nil {
		return DesignView{}, err
	}
	_, gitErr := s.lookPath("git")
	_, ghErr := s.lookPath("gh")
	name := slug(filepath.Base(dir))
	if name == "" {
		name = "site"
	}
	return DesignView{File: designFile, Exists: exists(dir, designFile), Repo: p.Repo, CanGit: gitErr == nil, CanGitHub: ghErr == nil, Name: name}, nil
}

// StartDesign writes the document's headings, for a session to fill in. An
// existing document is never replaced.
func (s *DesignService) StartDesign() (DesignView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return DesignView{}, errNoProject
	}
	if exists(dir, designFile) {
		return s.Design()
	}
	p, err := project.Open(dir)
	if err != nil {
		return DesignView{}, err
	}
	headings := lang.T(
		"# تصميم النظام: %s\n\n> من requirements.md وdirection.md. كل قرار هنا بيتبني عليه، فاكتب السبب جنبه.\n\n## الهدف\n\n## الصفحات\n\n## البيانات\n\n## الحاجات اللي بيتوصل بيها (حجز، دفع، خرايط...)\n\n## الاستضافة والدومين\n\n## الأمان والخصوصية\n\n## اللي مش هنعمله\n\n## أسئلة للعميل\n",
		"# System design: %s\n\n> From requirements.md and direction.md. Everything is built on these decisions, so give the reason beside each.\n\n## Goal\n\n## Pages\n\n## Data\n\n## What it connects to (booking, payment, maps...)\n\n## Hosting and domain\n\n## Security and privacy\n\n## Not in scope\n\n## Questions for the client\n")
	if err := putFile(filepath.Join(dir, filepath.FromSlash(designFile)), fmt.Appendf(nil, headings, p.Name)); err != nil {
		return DesignView{}, err
	}
	return s.Design()
}

// Prompt asks the AI in a session to write the design.
func (s *DesignService) Prompt() string {
	return lang.T(
		"اقرا requirements.md وdirection.md وdocuments/quotation.json واملا documents/design.md تحت العناوين اللي فيه: الصفحات، البيانات، اللي بيتوصل بيه، الاستضافة، الأمان، واللي مش هنعمله. "+
			"جنب كل قرار اكتب سببه في سطر. متضيفش حاجة برّه اللي العميل طلبه واتسعّر، وأي حاجة مش واضحة حطها في «أسئلة للعميل». متبنيش الموقع لسه.",
		"Read requirements.md, direction.md and documents/quotation.json and fill documents/design.md under its headings: pages, data, what it connects to, hosting, security, and what is not in scope. "+
			"Give each decision its reason in one line. Add nothing beyond what the client asked for and was quoted, and put anything unclear under Questions for the client. Do not build the site yet.")
}

// KeepCode records where the site's code is kept. local starts a git
// repository in site/ on this computer; github also makes a private
// repository on the person's GitHub account with the GitHub CLI, signed in as
// them, and links it. Nothing is pushed: that waits for the first part built.
func (s *DesignService) KeepCode(choice, name string) (DesignView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return DesignView{}, errNoProject
	}
	if choice != "local" && choice != "github" {
		return DesignView{}, errors.New(lang.T("اختار: على الجهاز ده، أو GitHub", "Choose this computer or GitHub"))
	}
	p, err := project.Open(dir)
	if err != nil {
		return DesignView{}, err
	}
	if p.Repo.Choice == "github" {
		return DesignView{}, errors.New(lang.T("الكود متوصّل بـ GitHub خلاص", "The code is already linked to GitHub"))
	}
	git, err := s.lookPath("git")
	if err != nil {
		return DesignView{}, errors.New(lang.T("نزّل git الأول", "Install git first"))
	}
	site := filepath.Join(dir, "site")
	if err := os.MkdirAll(site, 0o755); err != nil {
		return DesignView{}, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	if !exists(site, ".git") {
		if _, err := s.run(ctx, site, git, "init", "-q"); err != nil {
			return DesignView{}, fmt.Errorf(lang.F("مقدرتش أعمل الريبو: %w", "Could not start the repository: %w"), err)
		}
	}
	repo := project.Repo{Choice: "local"}
	if choice == "github" {
		if !repoName.MatchString(name) || strings.HasPrefix(name, ".") {
			return DesignView{}, errors.New(lang.T("اسم الريبو: حروف إنجليزي وأرقام و - و _ بس", "A repository name has only English letters, numbers, - and _"))
		}
		gh, err := s.lookPath("gh")
		if err != nil {
			return DesignView{}, errors.New(lang.T("نزّل GitHub CLI واعمل gh auth login الأول", "Install the GitHub CLI and run gh auth login first"))
		}
		if out, err := s.run(ctx, site, git, "remote"); err == nil && strings.Contains(" "+strings.Join(strings.Fields(out), " ")+" ", " origin ") {
			return DesignView{}, errors.New(lang.T("الريبو ده متوصّل بمكان تاني خلاص (origin)", "This repository already has a remote called origin"))
		}
		out, err := s.run(ctx, site, gh, "repo", "create", name, "--private", "--source=.", "--remote=origin")
		if err != nil {
			return DesignView{}, fmt.Errorf(lang.F("GitHub مقبلش يعمل الريبو: %w", "GitHub did not create the repository: %w"), err)
		}
		for _, field := range strings.Fields(out) {
			if strings.HasPrefix(field, "https://github.com/") {
				repo.URL = field
			}
		}
		repo.Choice = "github"
	}
	if _, err := s.projects.setRepo(repo); err != nil {
		return DesignView{}, err
	}
	return s.Design()
}

// Show opens the file manager at the design document.
func (s *DesignService) Show() error {
	dir := s.projects.openDir()
	if dir == "" {
		return errNoProject
	}
	if !exists(dir, designFile) {
		return errors.New(lang.T("لسه مفيش ملف تصميم", "There is no design document yet"))
	}
	return s.reveal(filepath.Join(dir, filepath.FromSlash(designFile)))
}
