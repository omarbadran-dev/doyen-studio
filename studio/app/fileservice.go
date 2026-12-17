package main

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// FileService shows what is inside the open project folder. Paths are relative
// to that folder and cannot leave it: os.Root refuses "..", full paths and
// links that point outside.
type FileService struct {
	projects *ProjectService
}

// Entry is one file or folder in the project.
type Entry struct {
	Path string `json:"path"` // relative to the project, with forward slashes
	Dir  bool   `json:"dir"`
}

// Preview is a file, ready to be shown.
type Preview struct {
	Path string `json:"path"`
	// markdown, page, image, pdf, docx, sheet, slides, model, table, text or none
	Kind string `json:"kind"`
	Mime string `json:"mime"`
	Text string `json:"text"` // for markdown, page, table and text
	Data string `json:"data"` // base64, for the kinds that are not text
}

// binary lists the kinds whose files reach the app as bytes, not text.
var binary = map[string]bool{"image": true, "pdf": true, "docx": true, "sheet": true, "slides": true, "model": true}

const (
	maxEntries = 500
	maxPreview = 8 << 20
)

// List returns the project's files and folders, leaving out hidden ones and
// installed packages.
func (s *FileService) List() ([]Entry, error) {
	root, err := s.root()
	if err != nil {
		return nil, err
	}
	defer root.Close()
	entries := []Entry{}
	err = fs.WalkDir(root.FS(), ".", func(name string, item fs.DirEntry, err error) error {
		if name == "." {
			return err
		}
		if err != nil {
			return nil // what cannot be read is left out
		}
		if strings.HasPrefix(item.Name(), ".") || item.Name() == "node_modules" {
			if item.IsDir() {
				return fs.SkipDir
			}
			return nil
		}
		if len(entries) == maxEntries {
			return fs.SkipAll
		}
		entries = append(entries, Entry{Path: name, Dir: item.IsDir()})
		return nil
	})
	return entries, err
}

// Read returns one file of the project.
func (s *FileService) Read(path string) (Preview, error) {
	root, err := s.root()
	if err != nil {
		return Preview{}, err
	}
	defer root.Close()
	info, err := root.Stat(path)
	if err != nil {
		return Preview{}, fmt.Errorf(lang.F("مش قادر أفتح الملف: %w", "Cannot open the file: %w"), err)
	}
	if info.IsDir() {
		return Preview{}, errors.New(lang.T("ده فولدر مش ملف", "That is a folder, not a file"))
	}
	preview := Preview{Path: path}
	preview.Kind, preview.Mime = kindOf(path)
	if info.Size() > maxPreview {
		preview.Kind = "none"
		return preview, nil
	}
	data, err := root.ReadFile(path)
	if err != nil {
		return Preview{}, fmt.Errorf(lang.F("مش قادر أقرا الملف: %w", "Cannot read the file: %w"), err)
	}
	switch {
	case strings.HasSuffix(strings.ToLower(path), ".gltf"):
		// A .gltf file names its other parts; they come along inside it, so
		// the viewer never has to fetch anything.
		preview.Data = base64.StdEncoding.EncodeToString(inlineParts(root, path, data))
	case binary[preview.Kind]:
		preview.Data = base64.StdEncoding.EncodeToString(data)
	case utf8.Valid(data):
		preview.Text = string(data)
	default:
		preview.Kind = "none"
	}
	return preview, nil
}

func (s *FileService) root() (*os.Root, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return nil, errNoProject
	}
	return os.OpenRoot(dir)
}

// kindOf says how to show a file, going by its extension.
func kindOf(path string) (kind, mime string) {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".md":
		return "markdown", "text/markdown"
	case ".html", ".htm":
		return "page", "text/html"
	case ".png":
		return "image", "image/png"
	case ".jpg", ".jpeg":
		return "image", "image/jpeg"
	case ".gif":
		return "image", "image/gif"
	case ".webp":
		return "image", "image/webp"
	case ".svg":
		return "image", "image/svg+xml"
	case ".pdf":
		return "pdf", "application/pdf"
	case ".docx":
		return "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	case ".xlsx":
		return "sheet", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	case ".pptx":
		return "slides", "application/vnd.openxmlformats-officedocument.presentationml.presentation"
	case ".csv":
		return "table", "text/csv"
	case ".tsv":
		return "table", "text/tab-separated-values"
	case ".glb":
		return "model", "model/gltf-binary"
	case ".gltf":
		return "model", "model/gltf+json"
	case ".stl":
		return "model", "model/stl"
	case ".obj":
		return "model", "model/obj"
	}
	return "text", "text/plain"
}

// inlineParts puts the buffers and pictures that a .gltf file names beside it
// into the file itself, as data addresses. A part that lies outside the
// project, or on the internet, is taken out, so that opening a model never
// reaches another computer.
func inlineParts(root *os.Root, file string, data []byte) []byte {
	var model map[string]any
	if json.Unmarshal(data, &model) != nil {
		return data
	}
	for _, list := range []string{"buffers", "images"} {
		parts, _ := model[list].([]any)
		for _, item := range parts {
			part, ok := item.(map[string]any)
			if !ok {
				continue
			}
			uri, _ := part["uri"].(string)
			if uri == "" || strings.HasPrefix(uri, "data:") {
				continue
			}
			delete(part, "uri")
			name, err := url.PathUnescape(uri)
			if err != nil || strings.Contains(name, ":") {
				continue // a web address, or a drive letter
			}
			bytes, err := root.ReadFile(path.Join(path.Dir(filepath.ToSlash(file)), name))
			if err != nil {
				continue
			}
			mime := "application/octet-stream"
			if list == "images" {
				_, mime = kindOf(name)
			}
			part["uri"] = "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(bytes)
		}
	}
	out, err := json.Marshal(model)
	if err != nil {
		return data
	}
	return out
}
