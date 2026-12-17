package main

import (
	"encoding/base64"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// LogoService is the logo's part of stage 6. Claude makes the logo in a
// terminal session with logo-design-skill (github.com/kaankiziltug/
// logo-design-skill, MIT), which shows concepts, waits for the client's pick and
// writes SVG files, guidelines and a favicon set. Studio shows what is in logo/
// and keeps the person's note that they searched the trademark register,
// because no tool can do that search for them.
type LogoService struct {
	projects  *ProjectService
	installed func() bool
	now       func() time.Time
}

func newLogoService(projects *ProjectService) *LogoService {
	return &LogoService{
		projects:  projects,
		installed: func() bool { return claudePlugin(logoPlugin, func(folder string) string { return folder }) != "" },
		now:       time.Now,
	}
}

const (
	logoDir    = "logo"
	logoPlugin = "logo-design@logo-design-skill"
)

// LogoView is what the card shows.
type LogoView struct {
	Installed  bool       `json:"installed"`  // Claude Code has logo-design-skill
	Files      []LogoFile `json:"files"`      // pictures in logo/, the favicons last
	Guidelines string     `json:"guidelines"` // the brand guidelines file, "" before
	Trademark  Trademark  `json:"trademark"`
}

// LogoFile is one picture of the logo.
type LogoFile struct {
	File    string `json:"file"`
	Image   string `json:"image,omitempty"` // data URL, for the card
	Favicon bool   `json:"favicon"`
}

// Trademark is the person's own note that they searched a register.
type Trademark struct {
	Searched string `json:"searched"` // the day, "" before
	Where    string `json:"where"`
	Result   string `json:"result"`
}

// Logo reads logo/.
func (s *LogoService) Logo() (LogoView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return LogoView{}, errNoProject
	}
	view := LogoView{Installed: s.installed(), Files: []LogoFile{}}
	folder := filepath.Join(dir, logoDir)
	_ = filepath.WalkDir(folder, func(path string, entry os.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return nil
		}
		rel, _ := filepath.Rel(dir, path)
		rel = filepath.ToSlash(rel)
		lower := strings.ToLower(entry.Name())
		switch ext := filepath.Ext(lower); {
		case ext == ".md" && view.Guidelines == "":
			view.Guidelines = rel
		case ext == ".svg" || ext == ".png" || ext == ".ico":
			file := LogoFile{File: rel, Favicon: strings.Contains(lower, "favicon") || strings.Contains(rel, "/favicon") || ext == ".ico"}
			if info, err := entry.Info(); err == nil && info.Size() <= 2<<20 && ext != ".ico" {
				if data, err := os.ReadFile(path); err == nil {
					file.Image = logoDataURL(ext, data)
				}
			}
			view.Files = append(view.Files, file)
		}
		return nil
	})
	slices.SortStableFunc(view.Files, func(a, b LogoFile) int {
		if a.Favicon != b.Favicon {
			if a.Favicon {
				return 1
			}
			return -1
		}
		return strings.Compare(a.File, b.File)
	})
	if err := jsonfile.Read(filepath.Join(folder, "trademark.json"), &view.Trademark); err != nil {
		return view, err
	}
	return view, nil
}

// logoDataURL shows an SVG as a picture, where its scripts never run.
func logoDataURL(ext string, data []byte) string {
	if ext == ".svg" {
		return "data:image/svg+xml;base64," + base64.StdEncoding.EncodeToString(data)
	}
	if imageExt(data) == "" {
		return ""
	}
	return dataURL(data)
}

// Prompt is what to ask Claude in a terminal session, where Claude Code loads
// the person's plugins.
func (s *LogoService) Prompt() string {
	return lang.T(
		"استخدم skill الـ logo-design عشان تعمل لوجو للمشروع ده من requirements.md وdirection.md. اعرض الأفكار واستنى العميل يختار قبل ما تكمّل. "+
			"حط كل الملفات في فولدر logo/: ملفات SVG، وbrand guidelines في ملف .md، والـ favicons في logo/favicon/. متكتبش في اللوجو أي اسم أو علامة لشركة تانية.",
		"Use the logo-design skill to make this project's logo from requirements.md and direction.md. Show the concepts and wait for the client's pick before going on. "+
			"Put every file in logo/: the SVG files, the brand guidelines as a .md file, and the favicons in logo/favicon/. Put no other company's name or mark in the logo.")
}

// SaveTrademark keeps the person's note on the trademark search: where they
// searched and what they found. Studio never searches for them.
func (s *LogoService) SaveTrademark(where, result string) (LogoView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return LogoView{}, errNoProject
	}
	where, result = strings.TrimSpace(where), strings.TrimSpace(result)
	if where == "" || utf8.RuneCountInString(where) > 80 {
		return LogoView{}, errors.New(lang.T("اكتب اسم السجل اللي دورت فيه (لحد 80 حرف)", "Write which register you searched (up to 80 characters)"))
	}
	if utf8.RuneCountInString(result) > 280 {
		return LogoView{}, errors.New(lang.T("النتيجة أطول من 280 حرف", "The result is over 280 characters"))
	}
	if err := os.MkdirAll(filepath.Join(dir, logoDir), 0o755); err != nil {
		return LogoView{}, err
	}
	note := Trademark{Searched: s.now().Format("2006-01-02"), Where: where, Result: result}
	if err := jsonfile.Write(filepath.Join(dir, logoDir, "trademark.json"), note); err != nil {
		return LogoView{}, err
	}
	return s.Logo()
}
