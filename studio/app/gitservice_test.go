package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/team"
)

func gitIn(t *testing.T, dir string, args ...string) string {
	t.Helper()
	out, err := exec.Command("git", append([]string{"-C", dir, "-c", "user.name=Omar", "-c", "user.email=o@x"}, args...)...).CombinedOutput()
	if err != nil {
		t.Fatalf("git %v: %s", args, out)
	}
	return strings.TrimSpace(string(out))
}

// TestOneWithGitHubOneWithout: Omar's copy is on GitHub, Sara's is not. Sara
// works and syncs; her work is recorded in Omar's Git under her name and goes
// up when he presses the button. Sara never sees Git, and can put her copy on
// GitHub too.
func TestOneWithGitHubOneWithout(t *testing.T) {
	remote := filepath.Join(t.TempDir(), "nour.git")
	gitIn(t, t.TempDir(), "init", "--quiet", "--bare", "-b", "main", remote)

	ownerProjects := &ProjectService{}
	p, err := ownerProjects.keep(project.Create(t.TempDir(), "Nour"))
	must(t, err)
	site := filepath.Join(p.Dir, "site")
	must(t, os.WriteFile(filepath.Join(site, "index.html"), []byte("<h1>Nour</h1>\n"), 0o644))
	gitIn(t, site, "init", "--quiet", "-b", "main")
	gitIn(t, site, "remote", "add", "origin", remote)
	gitIn(t, site, "add", ".")
	gitIn(t, site, "commit", "--quiet", "-m", "First")
	gitIn(t, site, "push", "--quiet", "-u", "origin", "main")
	_, err = project.SetRepo(p.Dir, project.Repo{Choice: "github", URL: remote})
	must(t, err)
	owner := newTeamService(ownerProjects, t.TempDir())
	owner.listen, owner.addrs = "127.0.0.1:0", func(port int) []string { return []string{"127.0.0.1:" + strconv.Itoa(port)} }
	t.Cleanup(owner.Stop)
	ownerGit := &GitService{projects: ownerProjects}
	if view, err := ownerGit.Saved(); err != nil || !view.On || view.Changes != 0 || view.Ahead != 0 {
		t.Fatalf("owner: %+v %v", view, err)
	}

	invite, err := owner.Invite()
	must(t, err)
	parsed, err := team.ParseLink(invite.Link)
	must(t, err)
	sara := newTeamService(&ProjectService{}, t.TempDir())
	go func() { // Omar lets Sara in
		for deadline := time.Now().Add(10 * time.Second); time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
			if asking := owner.Asking(); len(asking) > 0 {
				_ = owner.Answer(asking[0].ID, true)
				return
			}
		}
	}()
	joined, err := sara.join(parsed, t.TempDir())
	must(t, err)
	saraGit := &GitService{projects: sara.projects}
	if _, err := os.Stat(filepath.Join(joined.Dir, "site", ".git")); err == nil {
		t.Fatal("Sara's copy came with Git")
	}
	view, err := saraGit.Saved()
	if err != nil || view.On || !view.CanAdopt || view.URL != remote {
		t.Fatalf("Sara: %+v %v", view, err)
	}

	// Sara changes the site and her notes, and syncs.
	must(t, os.WriteFile(filepath.Join(joined.Dir, "site", "index.html"), []byte("<h1>Nour salon</h1>\n"), 0o644))
	must(t, os.WriteFile(filepath.Join(joined.Dir, "notes.md"), []byte("Sara's notes"), 0o644))
	_, err = sara.Sync()
	must(t, err)
	me, err := sara.device()
	must(t, err)
	// Omar's Studio records it once the sync is done on its side.
	last := ""
	for deadline := time.Now().Add(5 * time.Second); time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
		if last = gitIn(t, site, "log", "-1", "--format=%an|%s"); last != "Omar|First" {
			break
		}
	}
	if !strings.HasPrefix(last, me.Name+"|") {
		t.Errorf("Omar's last commit: %q", last)
	}
	view, err = ownerGit.Saved()
	if err != nil || view.Ahead != 1 || view.Changes != 0 {
		t.Fatalf("after Sara's sync: %+v %v", view, err)
	}
	// Omar's own work, then his OK.
	must(t, os.WriteFile(filepath.Join(site, "about.html"), []byte("About\n"), 0o644))
	view, err = ownerGit.Save()
	if err != nil || view.Ahead != 0 || view.Changes != 0 {
		t.Fatalf("after Save: %+v %v", view, err)
	}
	if authors := strings.Split(gitIn(t, remote, "log", "--format=%an", "main"), "\n"); len(authors) != 3 || authors[1] != me.Name {
		t.Errorf("remote authors: %q", authors)
	}

	// Sara can put her copy on GitHub too, without a file changing.
	view, err = saraGit.Adopt()
	if err != nil || !view.On {
		t.Fatalf("adopt: %+v %v", view, err)
	}
	if got, _ := os.ReadFile(filepath.Join(joined.Dir, "site", "index.html")); string(got) != "<h1>Nour salon</h1>\n" {
		t.Errorf("adopting changed Sara's file: %q", got)
	}
}

func TestTheMergeTreeSwitchesBetweenTheSiteAndTheProject(t *testing.T) {
	dir := t.TempDir()
	must(t, os.WriteFile(filepath.Join(dir, "offer.md"), []byte("offer\n"), 0o644))
	gitRepo(t, dir)
	site := filepath.Join(dir, "site")
	must(t, os.MkdirAll(site, 0o755))
	must(t, os.WriteFile(filepath.Join(site, "index.html"), []byte("<h1>x</h1>\n"), 0o644))
	gitRepo(t, site)
	_, err := git(dir, "commit", "-q", "--allow-empty", "-m", "project only")
	must(t, err)

	git := &GitService{projects: &ProjectService{dir: dir}}
	first, err := git.Graph("")
	must(t, err)
	if first.Folder != "site" || len(first.Folders) != 2 || first.Folders[0] != "site" || first.Folders[1] != "." {
		t.Fatalf("default graph = %q of %v", first.Folder, first.Folders)
	}
	project, err := git.Graph(".")
	must(t, err)
	if project.Folder != "." || len(project.Commits) != 2 || project.Commits[0].Subject != "project only" {
		t.Fatalf("project graph = %+v", project)
	}
	other, err := git.Graph("../elsewhere")
	must(t, err)
	if other.Found || len(other.Commits) != 0 {
		t.Fatalf("read outside the project: %+v", other)
	}
}
