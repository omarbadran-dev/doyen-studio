package main

import (
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// BranchService shows the branches that chats kept. A second chat on a project
// works in a worktree on a doyen/ branch; when it closes with work in it, the
// branch stays. From here the person sees what each one changed, brings it
// into the project whole or file by file, and clears away what is left over.
type BranchService struct {
	projects *ProjectService
	chats    *ChatService
}

// KeptBranch is one chat's branch and what was done on it.
type KeptBranch struct {
	Branch  string       `json:"branch"`
	Folder  string       `json:"folder,omitempty"` // its worktree, if it still has one
	Ahead   int          `json:"ahead"`            // commits the project does not have yet
	Loose   int          `json:"loose"`            // changed files not committed in the worktree
	Open    bool         `json:"open"`             // a chat still works on it
	When    time.Time    `json:"when"`             // its newest commit
	Changes []KeptChange `json:"changes"`
}

// KeptChange is one file a branch changed, against the project.
type KeptChange struct {
	File   string `json:"file"`
	Status string `json:"status"` // added, changed, deleted
}

// Kept lists the open project's doyen/ branches, newest first.
func (s *BranchService) Kept() ([]KeptBranch, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return nil, errNoProject
	}
	kept := []KeptBranch{}
	if !canBranch(dir) {
		return kept, nil
	}
	_, _ = git(dir, "worktree", "prune")
	refs, err := git(dir, "for-each-ref", "--sort=-committerdate", "--format=%(refname:short)\t%(committerdate:unix)", "refs/heads/"+worktreeBranchPrefix)
	if err != nil {
		return nil, err
	}
	folders := worktreeFolders(dir)
	for _, line := range strings.Split(refs, "\n") {
		name, unix, ok := strings.Cut(line, "\t")
		if !ok {
			continue
		}
		b := KeptBranch{Branch: name, Folder: folders[name], Open: s.inUse(name), Changes: []KeptChange{}}
		if n, err := strconv.ParseInt(unix, 10, 64); err == nil {
			b.When = time.Unix(n, 0).UTC()
		}
		if ahead, err := git(dir, "rev-list", "--count", "HEAD.."+name); err == nil {
			b.Ahead, _ = strconv.Atoi(ahead)
		}
		b.Changes = changes(dir, "HEAD..."+name)
		if b.Folder != "" {
			loose := looseChanges(b.Folder)
			b.Loose = len(loose)
			for _, c := range loose {
				if !slices.ContainsFunc(b.Changes, func(k KeptChange) bool { return k.File == c.File }) {
					b.Changes = append(b.Changes, c)
				}
			}
		}
		kept = append(kept, b)
	}
	return kept, nil
}

// Diff is what a branch changed against the project, its loose work included,
// as a patch to read.
func (s *BranchService) Diff(branch string) (string, error) {
	dir, err := s.branch(branch)
	if err != nil {
		return "", err
	}
	patch, err := git(dir, "diff", "--no-color", "--no-ext-diff", "HEAD..."+branch)
	if err != nil {
		return "", err
	}
	if folder := worktreeFolders(dir)[branch]; folder != "" {
		if loose, err := git(folder, "diff", "--no-color", "--no-ext-diff", "HEAD"); err == nil && loose != "" {
			patch = strings.TrimSpace(patch + "\n" + loose)
		}
	}
	return patch, nil
}

// Bring merges a branch into the project. Work its chat left uncommitted is
// committed on the branch first. When the two touch the same lines, nothing is
// changed and the error names the files, so the person can pick files instead.
func (s *BranchService) Bring(branch string) error {
	dir, err := s.branch(branch)
	if err != nil {
		return err
	}
	if err := s.settle(dir, branch); err != nil {
		return err
	}
	if _, err := git(dir, append(identity(dir), "merge", "--no-ff", "--no-edit", branch)...); err != nil {
		conflicts, _ := git(dir, "diff", "--name-only", "--diff-filter=U")
		_, _ = git(dir, "merge", "--abort")
		if conflicts != "" {
			return fmt.Errorf("%s %s", lang.T(
				"الفرع ده والمشروع غيّروا نفس السطور، فمدمجتش حاجة. اختار الملفات اللي عايزها بدل الدمج:",
				"This branch and the project changed the same lines, so nothing was merged. Pick the files you want instead:"),
				strings.Join(strings.Split(conflicts, "\n"), ", "))
		}
		return err
	}
	return nil
}

// Take copies the named files from a branch into the project's folder, as the
// branch has them, without committing. A file the branch deleted is deleted.
func (s *BranchService) Take(branch string, files []string) error {
	dir, err := s.branch(branch)
	if err != nil {
		return err
	}
	if len(files) == 0 {
		return errors.New(lang.T("اختار ملف واحد على الأقل", "Pick at least one file"))
	}
	if err := s.settle(dir, branch); err != nil {
		return err
	}
	known := map[string]string{}
	for _, c := range changes(dir, "HEAD..."+branch) {
		known[c.File] = c.Status
	}
	for _, file := range files {
		status, ok := known[file]
		if !ok {
			return fmt.Errorf("%s %s", lang.T("الفرع ده مغيّرش", "This branch did not change"), file)
		}
		if status == "deleted" {
			_, err = git(dir, "rm", "-q", "--ignore-unmatch", "--", file)
		} else {
			_, err = git(dir, "checkout", branch, "--", file)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

// Drop removes a branch and its worktree, work and all. The page asks first.
func (s *BranchService) Drop(branch string) error {
	dir, err := s.branch(branch)
	if err != nil {
		return err
	}
	if folder := worktreeFolders(dir)[branch]; folder != "" {
		if _, err := git(dir, "worktree", "remove", "--force", folder); err != nil {
			return err
		}
	}
	_, err = git(dir, "branch", "-D", branch)
	return err
}

// Tidy clears what is left over: worktrees whose folder is gone, and branches
// no chat uses that hold nothing the project lacks. It reports how many went.
func (s *BranchService) Tidy() (int, error) {
	kept, err := s.Kept()
	if err != nil {
		return 0, err
	}
	dir := s.projects.openDir()
	gone := 0
	for _, b := range kept {
		if b.Open || b.Ahead > 0 || b.Loose > 0 {
			continue
		}
		if b.Folder != "" {
			if _, err := git(dir, "worktree", "remove", b.Folder); err != nil {
				continue
			}
		}
		if _, err := git(dir, "branch", "-D", b.Branch); err == nil {
			gone++
		}
	}
	return gone, nil
}

// branch checks that name is one of Studio's branches in the open project, and
// that no chat works on it now.
func (s *BranchService) branch(name string) (string, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return "", errNoProject
	}
	if !strings.HasPrefix(name, worktreeBranchPrefix) || strings.ContainsAny(name, " ~^:?*[\\") || strings.Contains(name, "..") {
		return "", fmt.Errorf("%s %s", lang.T("مش فرع من فروع Studio:", "Not one of Studio's branches:"), name)
	}
	if _, err := git(dir, "rev-parse", "--verify", "--quiet", "refs/heads/"+name); err != nil {
		return "", fmt.Errorf("%s %s", lang.T("الفرع ده مش موجود:", "This branch is not there:"), name)
	}
	if s.inUse(name) {
		return "", errors.New(lang.T("فيه محادثة لسه شغالة على الفرع ده. اقفلها الأول.", "A chat still works on this branch. Close it first."))
	}
	return dir, nil
}

// settle commits work the branch's chat left in its worktree, so it comes along.
func (s *BranchService) settle(dir, branch string) error {
	folder := worktreeFolders(dir)[branch]
	if folder == "" {
		return nil
	}
	if status, err := git(folder, "status", "--porcelain"); err != nil || status == "" {
		return err
	}
	if _, err := git(folder, "add", "-A"); err != nil {
		return err
	}
	_, err := git(folder, append(identity(folder), "commit", "-q", "-m", "Work left by a Studio chat on "+branch)...)
	return err
}

func (s *BranchService) inUse(branch string) bool {
	if s.chats == nil {
		return false
	}
	s.chats.mu.Lock()
	defer s.chats.mu.Unlock()
	return slices.ContainsFunc(s.chats.chats, func(c *conversation) bool { return c.Branch == branch && !c.closed })
}

// identity lets Studio commit where Git does not know who the person is yet.
func identity(dir string) []string {
	if name, err := git(dir, "config", "user.email"); err == nil && name != "" {
		return nil
	}
	return []string{"-c", "user.name=Doyen Studio", "-c", "user.email=studio@doyen.invalid"}
}

// worktreeFolders maps each branch to its worktree's folder.
func worktreeFolders(dir string) map[string]string {
	folders := map[string]string{}
	list, err := git(dir, "worktree", "list", "--porcelain")
	if err != nil {
		return folders
	}
	folder := ""
	for _, line := range strings.Split(list, "\n") {
		if rest, ok := strings.CutPrefix(line, "worktree "); ok {
			folder = rest
		} else if rest, ok := strings.CutPrefix(line, "branch refs/heads/"); ok && folder != "" && filepath.Clean(folder) != filepath.Clean(dir) {
			folders[rest] = folder
		}
	}
	return folders
}

// looseChanges lists the files changed in a worktree and not committed.
func looseChanges(folder string) []KeptChange {
	list := []KeptChange{}
	out, err := git(folder, "status", "--porcelain", "--untracked-files=all", "--no-renames")
	if err != nil || out == "" {
		return list
	}
	for _, line := range strings.Split(out, "\n") {
		if len(line) < 4 {
			continue
		}
		code, file := line[:2], strings.Trim(line[3:], `"`)
		word := "changed"
		if code == "??" || strings.Contains(code, "A") {
			word = "added"
		} else if strings.Contains(code, "D") {
			word = "deleted"
		}
		list = append(list, KeptChange{File: file, Status: word})
	}
	return list
}

// changes lists the files a range of commits changed.
func changes(dir, between string) []KeptChange {
	out, err := git(dir, "diff", "--name-status", "--no-renames", between)
	list := []KeptChange{}
	if err != nil || out == "" {
		return list
	}
	words := map[string]string{"A": "added", "D": "deleted"}
	for _, line := range strings.Split(out, "\n") {
		status, file, ok := strings.Cut(line, "\t")
		if !ok {
			continue
		}
		word := words[status[:1]]
		if word == "" {
			word = "changed"
		}
		list = append(list, KeptChange{File: file, Status: word})
	}
	return list
}
