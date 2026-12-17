package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/gitgraph"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/team"
)

// GitService reads the history of the open project, for the merge tree, and
// keeps the work in Git on computers whose copy has a remote, such as GitHub.
// A copy without one never sees Git.
type GitService struct {
	projects *ProjectService
}

// graphLength is how many commits the merge tree shows.
const graphLength = 200

// Graph returns the history of one of the project's repositories: folder is
// "site" or "." (the project itself); empty picks the site's, as before. Chat
// branches live in the project's own repository.
func (s *GitService) Graph(folder string) (gitgraph.Graph, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return gitgraph.Graph{}, errNoProject
	}
	folders := gitgraph.Repositories(dir)
	repo, ok := gitgraph.Repository(dir)
	if folder != "" {
		if !slices.Contains(folders, folder) {
			return gitgraph.Graph{Commits: []gitgraph.Commit{}, Folders: folders}, nil
		}
		repo, ok = filepath.Join(dir, folder), true
	}
	if !ok {
		return gitgraph.Graph{Commits: []gitgraph.Commit{}, Folders: folders}, nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	graph, err := gitgraph.Read(ctx, repo, graphLength)
	if rel, relErr := filepath.Rel(dir, repo); relErr == nil {
		graph.Folder = filepath.ToSlash(rel)
	}
	graph.Folders = folders
	return graph, err
}

// GitView is where this computer's copy stands on its remote.
type GitView struct {
	gitgraph.Saved
	// CanAdopt: the copy came without Git, but the project's code is on
	// GitHub and Git is installed, so this computer can put it there too.
	CanAdopt bool   `json:"canAdopt"`
	URL      string `json:"url"` // the project's GitHub repository, for CanAdopt
}

// Saved reads where the open project's work stands on its remote.
func (s *GitService) Saved() (GitView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return GitView{}, errNoProject
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	if repo, ok := gitgraph.Repository(dir); ok {
		saved, err := gitgraph.State(ctx, repo)
		return GitView{Saved: saved}, err
	}
	view := GitView{}
	if p, err := project.Open(dir); err == nil && p.Repo.Choice == "github" && p.Repo.URL != "" {
		_, gitErr := exec.LookPath("git")
		view.CanAdopt, view.URL = gitErr == nil, p.Repo.URL
	}
	return view, nil
}

// Save records this computer's work and pushes it, when the person presses
// the button: their OK.
func (s *GitService) Save() (GitView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return GitView{}, errNoProject
	}
	repo, ok := gitgraph.Repository(dir)
	if !ok {
		return GitView{}, errors.New(lang.T("المشروع ده مش على Git في الجهاز ده", "This project is not in Git on this computer"))
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()
	if _, err := gitgraph.Record(ctx, repo, nil, "", lang.T("شغل من Doyen Studio", "Work from Doyen Studio")); err != nil {
		return GitView{}, err
	}
	err := gitgraph.Push(ctx, repo)
	if errors.Is(err, gitgraph.ErrBehind) {
		err = errors.New(lang.T(
			"حد تاني رفع شغل بيتعارض مع شغلك في نفس الأماكن. شغلك متسجل هنا ومتغيرش، بس محتاج حد يدمجه بإيده",
			"Someone else pushed work that clashes with yours in the same places. Your work is recorded here and unchanged, but someone needs to merge it by hand"))
	}
	view, stateErr := s.Saved()
	if err == nil {
		err = stateErr
	}
	return view, err
}

// Adopt puts a copy that came without Git on the project's GitHub
// repository, changing no file.
func (s *GitService) Adopt() (GitView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return GitView{}, errNoProject
	}
	view, err := s.Saved()
	if err != nil || !view.CanAdopt {
		return view, err
	}
	target := dir
	if info, err := os.Stat(filepath.Join(dir, "site")); err == nil && info.IsDir() {
		target = filepath.Join(dir, "site") // the repository holds the site's code
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()
	if err := gitgraph.Adopt(ctx, target, view.URL); err != nil {
		return GitView{}, err
	}
	return s.Saved()
}

// recordSync records in Git, where the copy has a remote, the files a sync
// brought from another computer, under that computer's name. Nothing is
// pushed: that waits for the person.
func recordSync(dir, from string, r team.SyncReport) {
	repo, ok := gitgraph.Repository(dir)
	if !ok {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	if saved, err := gitgraph.State(ctx, repo); err != nil || !saved.On {
		return
	}
	paths := []string{}
	for _, rel := range append(append(append([]string{}, r.Got...), r.Merged...), r.Copies...) {
		inRepo, err := filepath.Rel(repo, filepath.Join(dir, filepath.FromSlash(rel)))
		if err == nil && !strings.HasPrefix(inRepo, "..") {
			paths = append(paths, inRepo)
		}
	}
	if len(paths) == 0 {
		return
	}
	message := fmt.Sprintf(lang.T("مزامنة من %s: %d ملف", "Synced from %s: %d files"), from, len(paths))
	if _, err := gitgraph.Record(ctx, repo, paths, from, message); err != nil {
		log.Printf("git: %v", err)
	}
}
