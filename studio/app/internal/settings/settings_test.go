package settings

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestDefaultsWhenNothingIsSaved(t *testing.T) {
	got, err := Load(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, Default()) {
		t.Errorf("got %+v, want the defaults", got)
	}
	if got.Language != "ar" || !got.Palestine {
		t.Errorf("Studio starts in Arabic with the Palestine parts on, got %+v", got)
	}
}

func TestSavedSettingsComeBack(t *testing.T) {
	home := filepath.Join(t.TempDir(), "not-made-yet")
	want := Settings{Language: "en", Theme: "dark", Motion: "calm", Palestine: false, Encouragement: "off", Look: FixLook(Look{Name: "نور", Scarf: "#aa3322", Accessory: "cap"}), Colours: Colours{Palette: "custom", Accent: "#2266aa"}, Type: Type{Font: "noto", Size: "large", Mono: "jetbrains", MonoSize: 18}}
	if err := Save(home, want); err != nil {
		t.Fatal(err)
	}
	got, err := Load(home)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func TestUnknownChoicesFallBackToTheDefaults(t *testing.T) {
	home := t.TempDir()
	content := `{"language":"fr","theme":"neon","motion":"wild","encouragement":"always"}`
	if err := os.WriteFile(filepath.Join(home, "settings.json"), []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	got, err := Load(home)
	if err != nil {
		t.Fatal(err)
	}
	// palestine is not in the file, so it keeps its default: on.
	if !reflect.DeepEqual(got, Default()) {
		t.Errorf("got %+v, want the defaults", got)
	}
}

func TestALookKeepsOnlyWhatIsAllowed(t *testing.T) {
	l := FixLook(Look{Name: "<b>", Body: "red", Scarf: "#AABBCC", Accessory: "sword", Pixels: []string{"xx"}})
	if l.Name != "" || l.Body != Falcon.Body || l.Scarf != "#aabbcc" || l.Accessory != "none" || len(l.Pixels) != 0 {
		t.Fatalf("look = %+v", l)
	}
	if !goodPixels(FalconPixels) {
		t.Fatal("the falcon's own pixels are not allowed")
	}
}

func TestTheDrawingIsReadFromTheReply(t *testing.T) {
	rows := `"..bbbbbbbb..","..bwdbbdwb..","..bbbaabbb..","...ssssss...","..bllllllb..","..bllllllb..","..bllllllb..","..bbbbbbbb..","...b....b...","...a....a...","............","............"`
	reply := "Here it is:\n```json\n{\"name\":\"بومة\",\"body\":\"#445566\",\"belly\":\"#ddeeff\",\"scarf\":\"#aa3322\",\"accent\":\"#ffcc00\",\"pixels\":[" + rows + "]}\n```\nHope you like it."
	l, err := ReadLook(reply)
	if err != nil {
		t.Fatal(err)
	}
	if l.Name != "بومة" || l.Body != "#445566" || len(l.Pixels) != 12 {
		t.Fatalf("look = %+v", l)
	}
	if _, err := ReadLook("```json\n{\"pixels\":[\"bbbb\"]}\n```"); err == nil {
		t.Fatal("a broken drawing was read")
	}
	if _, err := ReadLook("no drawing"); err == nil {
		t.Fatal("a reply with no drawing was read")
	}
	if !strings.Contains(LookPrompt("an owl", true), "in Arabic") {
		t.Fatal("the prompt does not ask for an Arabic name")
	}
}

func TestColumnsStayWideEnoughAndNotTooWide(t *testing.T) {
	got := FixColumns(Columns{Sidebar: 90, Panel: 5000})
	if got.Sidebar != SidebarLeast || got.Panel != PanelMost {
		t.Errorf("got %+v", got)
	}
	if got := FixColumns(Columns{Sidebar: -3, Panel: 300}); got.Sidebar != 0 || got.Panel != 300 {
		t.Errorf("got %+v", got)
	}
	// Moving and hiding the sidebar are kept as they are, whatever the widths.
	if got := FixColumns(Columns{Sidebar: 90, Swap: true, HideSidebar: true}); !got.Swap || !got.HideSidebar {
		t.Errorf("lost where the sidebar sits: %+v", got)
	}
}

func TestKeysKeepOnlyKnownActionsAndOneActionPerCombo(t *testing.T) {
	got := FixKeys(map[string]string{
		"newSession": "Mod+Shift+N",
		"settings":   "Mod+Shift+N", // already taken
		"panel":      "off",
		"work":       "Ctrl+1",       // not how the page writes it
		"history":    "Mod+<script>", // nonsense
		"launch":     "Mod+L",        // no such action
		"map":        "F2",
	})
	want := map[string]string{"newSession": "Mod+Shift+N", "panel": "off", "map": "F2"}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for k, v := range want {
		if got[k] != v {
			t.Errorf("%s: got %q, want %q", k, got[k], v)
		}
	}
	if FixKeys(map[string]string{"launch": "F3"}) != nil {
		t.Error("nothing known should give no map")
	}
}

func TestColoursKeepOnlyKnownPalettesAndPlainColours(t *testing.T) {
	cases := []struct{ in, want Colours }{
		{Colours{Palette: "nile"}, Colours{Palette: "nile"}},
		{Colours{Palette: "custom", Accent: "#AA3322"}, Colours{Palette: "custom", Accent: "#aa3322"}},
		{Colours{Palette: "custom", Accent: "red; background: url(x)"}, Colours{Palette: "cairo"}},
		{Colours{Palette: "neon", Accent: "#123456"}, Colours{Palette: "cairo", Accent: "#123456"}},
	}
	for _, c := range cases {
		if got := FixColours(c.in); got != c.want {
			t.Errorf("%+v: got %+v, want %+v", c.in, got, c.want)
		}
	}
}

func TestTypeKeepsOnlyKnownFontsAndSizes(t *testing.T) {
	got := FixType(Type{Font: "Comic Sans; } body { display: none", Size: "huge", Mono: "fira", MonoSize: 99})
	want := Type{Font: "plex", Size: "normal", Mono: "fira", MonoSize: 14}
	if got != want {
		t.Errorf("got %+v, want %+v", got, want)
	}
	if kept := FixType(Type{Font: "georgia", Size: "small", Mono: "dejavu", MonoSize: 10}); kept.Font != "georgia" || kept.Size != "small" || kept.MonoSize != 10 {
		t.Errorf("a good choice was changed: %+v", kept)
	}
}
