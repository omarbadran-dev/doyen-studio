package main

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// VideoService is the promo video on the marketing stage. Claude makes it in a
// terminal session with the HyperFrames plugin (github.com/heygen-com/
// hyperframes, Apache-2.0), which turns HTML and GSAP into an MP4 on this
// computer. Studio gives it the site's own design tokens, so the video looks
// like the site, and lists what was rendered.
type VideoService struct {
	projects   *ProjectService
	directions *DirectionService
	installed  func() bool
	lookPath   func(string) (string, error)
	reveal     func(path string) error
}

func newVideoService(projects *ProjectService, directions *DirectionService) *VideoService {
	return &VideoService{
		projects:   projects,
		directions: directions,
		installed: func() bool {
			return claudePlugin(videoPlugin, func(folder string) string { return folder }) != ""
		},
		lookPath: exec.LookPath,
		reveal:   func(path string) error { return application.Get().Env.OpenFileManager(path, true) },
	}
}

const (
	videoDir    = "marketing/video"
	videoPlugin = "hyperframes@hyperframes"
	maxTokens   = 200
)

// VideoView is what the card shows.
type VideoView struct {
	Installed bool     `json:"installed"` // Claude Code has the HyperFrames plugin
	Node      bool     `json:"node"`      // npx is there, to run hyperframes
	FFmpeg    bool     `json:"ffmpeg"`    // HyperFrames needs it to write the MP4
	Tokens    int      `json:"tokens"`    // in marketing/video/tokens.css, 0 before
	Renders   []string `json:"renders"`   // MP4 files under marketing/video/
}

// Token is one design value of the site.
type Token struct {
	Name  string `json:"name"`
	Value string `json:"value"`
	From  string `json:"from"`
}

var (
	cssToken  = regexp.MustCompile(`--([a-zA-Z][a-zA-Z0-9-]{0,60})\s*:\s*([^;{}]{1,200});`)
	cssFamily = regexp.MustCompile(`:root\s*\{[^}]*?font-family\s*:\s*([^;{}]{1,200});`)
)

// Video reads marketing/video/.
func (s *VideoService) Video() (VideoView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return VideoView{}, errNoProject
	}
	_, npx := s.lookPath("npx")
	_, ffmpeg := s.lookPath("ffmpeg")
	view := VideoView{Installed: s.installed(), Node: npx == nil, FFmpeg: ffmpeg == nil, Renders: []string{}}
	var kept struct {
		Tokens []Token `json:"tokens"`
	}
	if err := jsonfile.Read(filepath.Join(dir, videoDir, "tokens.json"), &kept); err != nil {
		return view, err
	}
	view.Tokens = len(kept.Tokens)
	_ = filepath.WalkDir(filepath.Join(dir, videoDir), func(path string, entry os.DirEntry, err error) error {
		if err == nil && entry.IsDir() && entry.Name() == "node_modules" {
			return filepath.SkipDir
		}
		if err == nil && !entry.IsDir() && strings.EqualFold(filepath.Ext(path), ".mp4") {
			rel, _ := filepath.Rel(dir, path)
			view.Renders = append(view.Renders, filepath.ToSlash(rel))
		}
		return nil
	})
	slices.Sort(view.Renders)
	return view, nil
}

// WriteTokens gathers the site's design tokens, its CSS custom properties and
// the chosen direction's colours and fonts, into marketing/video/tokens.css and
// marketing/video/tokens.json for the video to use. It is written again each time, from
// the site as it is now.
func (s *VideoService) WriteTokens() (VideoView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return VideoView{}, errNoProject
	}
	tokens := s.tokens(dir)
	if len(tokens) == 0 {
		return VideoView{}, errors.New(lang.T(
			"ملقتش ألوان ولا خطوط للموقع: لا في site/src/index.css ولا في الاتجاه اللي العميل اختاره.",
			"No colours or fonts found for the site: neither in site/src/index.css nor in the direction the client chose."))
	}
	folder := filepath.Join(dir, videoDir)
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return VideoView{}, err
	}
	var css strings.Builder
	css.WriteString("/* Written by Doyen Studio from the site's design tokens. Written again from the card. */\n:root {\n")
	for _, t := range tokens {
		fmt.Fprintf(&css, "  --%s: %s;\n", t.Name, t.Value)
	}
	css.WriteString("}\n")
	if err := putFile(filepath.Join(folder, "tokens.css"), []byte(css.String())); err != nil {
		return VideoView{}, err
	}
	if err := jsonfile.Write(filepath.Join(folder, "tokens.json"), map[string]any{"tokens": tokens}); err != nil {
		return VideoView{}, err
	}
	return s.Video()
}

func (s *VideoService) tokens(dir string) []Token {
	var tokens []Token
	seen := map[string]bool{}
	add := func(name, value, from string) {
		value = strings.TrimSpace(value)
		if seen[name] || len(tokens) == maxTokens || value == "" || strings.ContainsAny(value, "<>\\") {
			return
		}
		seen[name] = true
		tokens = append(tokens, Token{Name: name, Value: value, From: from})
	}
	const sheet = "site/src/index.css"
	if text, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(sheet))); err == nil {
		if m := cssFamily.FindSubmatch(text); m != nil {
			add("site-font", string(m[1]), sheet)
		}
		for _, m := range cssToken.FindAllSubmatch(text, -1) {
			add(string(m[1]), string(m[2]), sheet)
		}
	}
	if s.directions != nil {
		if view, err := s.directions.Directions(); err == nil {
			for _, d := range view.Directions {
				if !d.Chosen {
					continue
				}
				from := directionsDir + "/" + d.ID + "/direction.json"
				for i, colour := range d.Colours {
					add(fmt.Sprintf("direction-colour-%d", i+1), colour, from)
				}
				if fonts := strings.TrimSpace(d.Fonts); fonts != "" && !strings.ContainsAny(fonts, ";{}") {
					add("direction-fonts", fonts, from)
				}
			}
		}
	}
	return tokens
}

// Prompt is what to ask Claude in a terminal session, where Claude Code loads
// the HyperFrames plugin.
func (s *VideoService) Prompt() string {
	return lang.T(
		"استخدم /hyperframes عشان تعمل فيديو ترويجي للموقع ده، 15 لـ 30 ثانية، من requirements.md وdirection.md. اشتغل في فولدر marketing/video/، "+
			"واستخدم الألوان والخطوط من marketing/video/tokens.css بس عشان الفيديو يبقى شبه الموقع، والصور من images/ ولقطات حقيقية من الموقع. الكلام العربي يبقى نص حقيقي في الصفحة. "+
			"اعرض المسودة الأول واستنى العميل يوافق، وبعدين اعمل render لـ marketing/video/renders/promo.mp4.",
		"Use /hyperframes to make a 15 to 30 second promo video for this site from requirements.md and direction.md. Work in the marketing/video/ folder, "+
			"use only the colours and fonts in marketing/video/tokens.css so the video looks like the site, and the pictures in images/ plus real captures of the site. Arabic words stay real text in the page. "+
			"Show the draft first and wait for the client's yes, then render it to marketing/video/renders/promo.mp4.")
}

// Show opens the video folder, or the site's folder before there is one.
func (s *VideoService) Show() error {
	dir := s.projects.openDir()
	if dir == "" {
		return errNoProject
	}
	if exists(dir, videoDir) {
		return s.reveal(filepath.Join(dir, videoDir))
	}
	return s.reveal(dir)
}

// videoRoute is where Studio's window reads a render, so the marketing stage can
// play it without loading a large file into memory.
const videoRoute = "/project-video"

// ServeHTTP serves an MP4 under the open project's marketing/video/, with
// ranges so the player can seek. Nothing else in the project is reachable.
func (s *VideoService) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	file, ok := s.render(r.URL.Path)
	if !ok {
		http.NotFound(w, r)
		return
	}
	f, err := os.Open(file)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "video/mp4")
	w.Header().Set("Cache-Control", "no-store")
	http.ServeContent(w, r, info.Name(), info.ModTime(), f)
}

// render finds the file a request names, only when it is an MP4 inside the
// open project's marketing/video/, links followed.
func (s *VideoService) render(name string) (string, bool) {
	dir := s.projects.openDir()
	if dir == "" || !strings.EqualFold(path.Ext(name), ".mp4") {
		return "", false
	}
	clean := path.Clean("/" + name)
	root, err := filepath.EvalSymlinks(filepath.Join(dir, filepath.FromSlash(videoDir)))
	if err != nil {
		return "", false
	}
	file, err := filepath.EvalSymlinks(filepath.Join(dir, filepath.FromSlash(clean)))
	if err != nil {
		return "", false
	}
	if rel, err := filepath.Rel(root, file); err != nil || rel == "." || strings.HasPrefix(rel, "..") || filepath.IsAbs(rel) {
		return "", false
	}
	return file, true
}
