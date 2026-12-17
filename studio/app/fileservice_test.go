package main

import (
	"encoding/base64"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestFilesStayInsideTheProject(t *testing.T) {
	outside := t.TempDir()
	dir := filepath.Join(outside, "project")
	must(t, os.Mkdir(dir, 0o755))
	must(t, os.WriteFile(filepath.Join(outside, "secret.txt"), []byte("secret"), 0o644))
	must(t, os.WriteFile(filepath.Join(dir, "offer.md"), []byte("# hi"), 0o644))
	must(t, os.WriteFile(filepath.Join(dir, ".env"), []byte("KEY=1"), 0o644))
	files := &FileService{projects: &ProjectService{dir: dir}}

	for _, path := range []string{"../secret.txt", `..\secret.txt`, filepath.Join(outside, "secret.txt")} {
		if preview, err := files.Read(path); err == nil {
			t.Errorf("Read(%q) gave %q, want an error", path, preview.Text)
		}
	}

	preview, err := files.Read("offer.md")
	must(t, err)
	if preview.Kind != "markdown" || preview.Text != "# hi" {
		t.Errorf("Read(offer.md) = %+v", preview)
	}

	entries, err := files.List()
	must(t, err)
	if len(entries) != 1 || entries[0].Path != "offer.md" {
		t.Errorf("List() = %+v, want only offer.md", entries)
	}
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func TestEachKindOfFileHasAViewer(t *testing.T) {
	dir := t.TempDir()
	files := &FileService{projects: &ProjectService{dir: dir}}
	for name, want := range map[string]string{
		"report.docx": "docx", "sales.xlsx": "sheet", "talk.pptx": "slides",
		"list.csv": "table", "list.tsv": "table", "car.glb": "model", "part.stl": "model",
		"pot.obj": "model", "main.go": "text", "notes.md": "markdown", "paper.pdf": "pdf",
	} {
		must(t, os.WriteFile(filepath.Join(dir, name), []byte("a,b\n1,2"), 0o644))
		preview, err := files.Read(name)
		must(t, err)
		if preview.Kind != want {
			t.Errorf("%s opens as %q, want %q", name, preview.Kind, want)
		}
		if binary[want] != (preview.Data != "") || binary[want] == (preview.Text != "") {
			t.Errorf("%s: text %q, data %q", name, preview.Text, preview.Data)
		}
	}
}

func TestAModelBringsItsPartsAlong(t *testing.T) {
	outside := t.TempDir()
	dir := filepath.Join(outside, "project")
	must(t, os.MkdirAll(filepath.Join(dir, "models"), 0o755))
	must(t, os.WriteFile(filepath.Join(outside, "secret.bin"), []byte("secret"), 0o644))
	must(t, os.WriteFile(filepath.Join(dir, "models", "box data.bin"), []byte{1, 2, 3}, 0o644))
	must(t, os.WriteFile(filepath.Join(dir, "models", "skin.png"), []byte{9}, 0o644))
	model := `{"asset":{"version":"2.0"},"buffers":[{"uri":"box%20data.bin","byteLength":3},` +
		`{"uri":"../../secret.bin"},{"uri":"https://example.com/far.bin"},{"uri":"data:,kept"}],` +
		`"images":[{"uri":"skin.png"}]}`
	must(t, os.WriteFile(filepath.Join(dir, "models", "box.gltf"), []byte(model), 0o644))
	files := &FileService{projects: &ProjectService{dir: dir}}

	preview, err := files.Read("models/box.gltf")
	must(t, err)
	raw, err := base64.StdEncoding.DecodeString(preview.Data)
	must(t, err)
	var got struct {
		Buffers []struct{ URI string } `json:"buffers"`
		Images  []struct{ URI string } `json:"images"`
	}
	must(t, json.Unmarshal(raw, &got))
	want := []string{"data:application/octet-stream;base64,AQID", "", "", "data:,kept"}
	for i, buffer := range got.Buffers {
		if buffer.URI != want[i] {
			t.Errorf("buffer %d = %q, want %q", i, buffer.URI, want[i])
		}
	}
	if len(got.Images) != 1 || got.Images[0].URI != "data:image/png;base64,CQ==" {
		t.Errorf("images = %+v", got.Images)
	}
}
