package team

import (
	"encoding/json"
	"reflect"
	"testing"
)

func TestMergeLines(t *testing.T) {
	base := "one\ntwo\nthree\nfour\nfive\n"
	for _, c := range []struct {
		name, ours, theirs, want string
		ok                       bool
	}{
		{"apart", "ONE\ntwo\nthree\nfour\nfive\n", "one\ntwo\nthree\nfour\nFIVE\n", "ONE\ntwo\nthree\nfour\nFIVE\n", true},
		{"added both ends", "zero\n" + base, base + "six\n", "zero\n" + base + "six\n", true},
		{"same change", "one\nTWO\nthree\nfour\nfive\n", "one\nTWO\nthree\nfour\nfive\n", "one\nTWO\nthree\nfour\nfive\n", true},
		{"one removed a line", "one\nthree\nfour\nfive\n", "one\ntwo\nthree\nfour\nFIVE\n", "one\nthree\nfour\nFIVE\n", true},
		{"the same line two ways", "one\nTWO\nthree\nfour\nfive\n", "one\nDOS\nthree\nfour\nfive\n", "", false},
		{"both added at one place", "one\ntwo\nA\nthree\nfour\nfive\n", "one\ntwo\nB\nthree\nfour\nfive\n", "", false},
	} {
		got, ok := Merge3("notes.md", []byte(base), []byte(c.ours), []byte(c.theirs))
		if ok != c.ok || (ok && string(got) != c.want) {
			t.Errorf("%s: %v %q", c.name, ok, got)
		}
	}
	if _, ok := Merge3("a.png", []byte("\x00a"), []byte("\x00b"), []byte("\x00c")); ok {
		t.Error("merged a picture")
	}
}

func TestMergeJSON(t *testing.T) {
	base := `{"name":"Nour","stage":8,"approvals":[{"stage":7}],"deal":{"status":"sent"}}`
	ours := `{"name":"Nour","stage":9,"approvals":[{"stage":7},{"stage":8}],"deal":{"status":"sent"}}`
	theirs := `{"name":"Nour","stage":8,"approvals":[{"stage":7}],"deal":{"status":"paid"},"launch":{"domain":"nour.com"}}`
	got, ok := Merge3("project.json", []byte(base), []byte(ours), []byte(theirs))
	if !ok {
		t.Fatal("no merge")
	}
	var value, want any
	must(t, json.Unmarshal(got, &value))
	must(t, json.Unmarshal([]byte(`{"name":"Nour","stage":9,"approvals":[{"stage":7},{"stage":8}],"deal":{"status":"paid"},"launch":{"domain":"nour.com"}}`), &want))
	if !reflect.DeepEqual(value, want) {
		t.Errorf("%s", got)
	}
	tasks := `[{"number":1,"state":"open"}]`
	got, ok = Merge3("tasks.json", []byte(tasks), []byte(`[{"number":1,"state":"open"},{"number":2,"state":"open"}]`), []byte(`[{"number":1,"state":"open"},{"number":3,"state":"open"}]`))
	if !ok || len(got) == 0 {
		t.Fatal("tasks did not merge")
	}
	var list []map[string]any
	must(t, json.Unmarshal(got, &list))
	if len(list) != 3 {
		t.Errorf("%s", got)
	}
	if _, ok := Merge3("p.json", []byte(`{"stage":8}`), []byte(`{"stage":9}`), []byte(`{"stage":10}`)); ok {
		t.Error("one value changed two ways merged")
	}
}

func TestMergeTasksByNumber(t *testing.T) {
	base := `[{"number":1,"title":"Logo","state":"open"},{"number":2,"title":"Menu","state":"open"}]`
	ours := `[{"number":1,"title":"Logo","state":"closed"},{"number":2,"title":"Menu","state":"open"}]`
	theirs := `[{"number":1,"title":"New logo","state":"open"},{"number":3,"title":"Prices","state":"open"}]`
	got, ok := Merge3("tasks.json", []byte(base), []byte(ours), []byte(theirs))
	if !ok {
		t.Fatal("no merge")
	}
	var list, want any
	must(t, json.Unmarshal(got, &list))
	must(t, json.Unmarshal([]byte(`[{"number":1,"title":"New logo","state":"closed"},{"number":3,"title":"Prices","state":"open"}]`), &want))
	if !reflect.DeepEqual(list, want) {
		t.Errorf("%s", got)
	}
}
