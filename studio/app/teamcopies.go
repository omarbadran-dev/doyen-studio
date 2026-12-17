package main

import (
	"errors"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/team"
)

// A KeptCopy is the other version of a file that a sync kept beside it,
// because both computers changed the same part.
type KeptCopy struct {
	Copy     string `json:"copy"`     // the kept version, beside the file
	Original string `json:"original"` // the file it was kept beside
	From     string `json:"from"`     // the computer whose work is in the copy
}

// CopyCompare is both versions of a kept copy, to read side by side.
type CopyCompare struct {
	Original string `json:"original"`
	Copy     string `json:"copy"`
	Text     bool   `json:"text"` // false for pictures and other files that aren't text
}

// maxCompare keeps a comparison to what reads well on screen.
const maxCompare = 256 << 10

func (s *TeamService) copiesFile(dir string) string {
	return filepath.Join(s.base(dir, "").Dir, "copies.json")
}

// keepCopies notes the copies a sync kept, so the team card can show them.
// device is the computer named in the copies' names.
func (s *TeamService) keepCopies(dir, device string, copies []string) {
	if len(copies) == 0 {
		return
	}
	var list []KeptCopy
	_ = jsonfile.Read(s.copiesFile(dir), &list)
	for _, c := range copies {
		original, ok := originalOf(c, device)
		if !ok || !filepath.IsLocal(filepath.FromSlash(c)) || !filepath.IsLocal(filepath.FromSlash(original)) ||
			slices.ContainsFunc(list, func(k KeptCopy) bool { return k.Copy == c }) {
			continue
		}
		list = append(list, KeptCopy{Copy: c, Original: original, From: device})
	}
	_ = jsonfile.Write(s.copiesFile(dir), list)
	if s.emit != nil {
		s.emit("team:copies", nil)
	}
}

// originalOf is the file a copy named after device was kept beside.
func originalOf(copyRel, device string) (string, bool) {
	suffix := strings.TrimPrefix(team.CopyName("x", device), "x")
	if strings.HasSuffix(copyRel, suffix) {
		return strings.TrimSuffix(copyRel, suffix), true
	}
	ext := path.Ext(copyRel)
	if stem := strings.TrimSuffix(copyRel, ext); strings.HasSuffix(stem, suffix) {
		return strings.TrimSuffix(stem, suffix) + ext, true
	}
	return "", false
}

// Copies lists the kept copies of the open project that are still there.
func (s *TeamService) Copies() []KeptCopy {
	dir := s.projects.openDir()
	if dir == "" {
		return []KeptCopy{}
	}
	var list []KeptCopy
	_ = jsonfile.Read(s.copiesFile(dir), &list)
	there := []KeptCopy{}
	for _, k := range list {
		if _, err := os.Stat(filepath.Join(dir, filepath.FromSlash(k.Copy))); err == nil {
			there = append(there, k)
		}
	}
	if len(there) != len(list) {
		_ = jsonfile.Write(s.copiesFile(dir), there)
	}
	return there
}

// CompareCopy gives both versions of a kept copy.
func (s *TeamService) CompareCopy(copyRel string) (CopyCompare, error) {
	dir, k, err := s.copy(copyRel)
	if err != nil {
		return CopyCompare{}, err
	}
	original, _ := os.ReadFile(filepath.Join(dir, filepath.FromSlash(k.Original)))
	other, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(k.Copy)))
	if err != nil {
		return CopyCompare{}, err
	}
	if len(original) > maxCompare || len(other) > maxCompare || !utf8.Valid(original) || !utf8.Valid(other) {
		return CopyCompare{}, nil
	}
	return CopyCompare{Original: string(original), Copy: string(other), Text: true}, nil
}

// KeepCopy settles a kept copy: with useCopy, its version takes the file's
// place; without, the file stays as it is. Either way the copy goes, and the
// next sync takes that to the team.
func (s *TeamService) KeepCopy(copyRel string, useCopy bool) error {
	dir, k, err := s.copy(copyRel)
	if err != nil {
		return err
	}
	from := filepath.Join(dir, filepath.FromSlash(k.Copy))
	if useCopy {
		to := filepath.Join(dir, filepath.FromSlash(k.Original))
		if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
			return err
		}
		return os.Rename(from, to)
	}
	return os.Remove(from)
}

// copy finds a kept copy of the open project by its path.
func (s *TeamService) copy(copyRel string) (string, KeptCopy, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return "", KeptCopy{}, errNoProject
	}
	for _, k := range s.Copies() {
		if k.Copy == copyRel {
			return dir, k, nil
		}
	}
	return "", KeptCopy{}, errors.New(lang.T("النسخة دي مبقتش موجودة", "That copy is no longer there"))
}
