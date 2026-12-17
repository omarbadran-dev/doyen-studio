package team

import (
	"bytes"
	"encoding/json"
	"reflect"
	"sort"
	"strings"
)

// Merge3 joins two people's changes to one file since the version they both
// had. JSON files merge key by key, text files line by line. It reports false
// when the changes touch the same place, and then nothing is merged.
func Merge3(name string, base, ours, theirs []byte) ([]byte, bool) {
	if bytes.Equal(ours, theirs) {
		return ours, true
	}
	if strings.HasSuffix(strings.ToLower(name), ".json") {
		return mergeJSON(base, ours, theirs)
	}
	if !isText(base) || !isText(ours) || !isText(theirs) {
		return nil, false
	}
	return mergeLines(base, ours, theirs)
}

func isText(data []byte) bool {
	return !bytes.ContainsRune(data, 0) && len(data) <= maxMerge
}

// maxMerge is the biggest file merged; bigger ones are kept side by side.
const maxMerge = 1 << 20

func mergeJSON(base, ours, theirs []byte) ([]byte, bool) {
	var b, o, t any
	if json.Unmarshal(base, &b) != nil || json.Unmarshal(ours, &o) != nil || json.Unmarshal(theirs, &t) != nil {
		return nil, false
	}
	merged, ok := mergeValue(b, o, t)
	if !ok {
		return nil, false
	}
	out, err := json.MarshalIndent(merged, "", "  ")
	if err != nil {
		return nil, false
	}
	return append(out, '\n'), true
}

// mergeValue merges one JSON value: objects key by key, lists by adding what
// each side added and dropping what each side removed.
func mergeValue(b, o, t any) (any, bool) {
	switch {
	case reflect.DeepEqual(o, t), reflect.DeepEqual(b, t):
		return o, true
	case reflect.DeepEqual(b, o):
		return t, true
	}
	bo, okB := b.(map[string]any)
	oo, okO := o.(map[string]any)
	to, okT := t.(map[string]any)
	if okO && okT {
		if !okB {
			bo = map[string]any{}
		}
		out := map[string]any{}
		keys := map[string]bool{}
		for _, m := range []map[string]any{bo, oo, to} {
			for k := range m {
				keys[k] = true
			}
		}
		for k := range keys {
			bv, inB := bo[k]
			ov, inO := oo[k]
			tv, inT := to[k]
			switch {
			case inO && inT:
				v, ok := mergeValue(bv, ov, tv)
				if !ok {
					return nil, false
				}
				out[k] = v
			case inO && (!inB || !reflect.DeepEqual(bv, ov)):
				out[k] = ov // added or changed here, removed there: keep the change
			case inT && (!inB || !reflect.DeepEqual(bv, tv)):
				out[k] = tv
			}
		}
		return out, true
	}
	bl, _ := b.([]any)
	ol, okO := o.([]any)
	tl, okT := t.([]any)
	if okO && okT {
		if key := listKey(bl, ol, tl); key != "" {
			return mergeKeyed(key, bl, ol, tl)
		}
		has := func(list []any, v any) bool {
			for _, item := range list {
				if reflect.DeepEqual(item, v) {
					return true
				}
			}
			return false
		}
		out := []any{}
		for _, v := range ol {
			if has(bl, v) && !has(tl, v) {
				continue // they removed it
			}
			out = append(out, v)
		}
		for _, v := range tl {
			if !has(bl, v) && !has(out, v) {
				out = append(out, v) // they added it
			}
		}
		return out, true
	}
	return nil, false // the same value changed two ways
}

// listKey is the field that names each item of the three lists, such as a
// task's number, when every item has it.
func listKey(lists ...[]any) string {
	for _, key := range []string{"id", "number", "stage"} {
		all := true
		for _, list := range lists {
			for _, item := range list {
				object, ok := item.(map[string]any)
				if _, has := object[key]; !ok || !has {
					all = false
				}
			}
		}
		if all {
			return key
		}
	}
	return ""
}

// mergeKeyed merges lists of named items item by item, in our order, then
// the items only they added.
func mergeKeyed(key string, b, o, t []any) (any, bool) {
	index := func(list []any) (map[string]any, []string) {
		m, order := map[string]any{}, []string{}
		for _, item := range list {
			id, _ := json.Marshal(item.(map[string]any)[key])
			if _, seen := m[string(id)]; !seen {
				order = append(order, string(id))
			}
			m[string(id)] = item
		}
		return m, order
	}
	bm, _ := index(b)
	om, oOrder := index(o)
	tm, tOrder := index(t)
	merged, ok := mergeValue(anyMap(bm), anyMap(om), anyMap(tm))
	if !ok {
		return nil, false
	}
	result := merged.(map[string]any)
	out := []any{}
	for _, id := range append(oOrder, tOrder...) {
		if item, ok := result[id]; ok {
			out = append(out, item)
			delete(result, id)
		}
	}
	return out, true
}

func anyMap(m map[string]any) any { return m }

// mergeLines is a three-way merge of lines: it applies both sides' changes
// when they touch different lines.
func mergeLines(base, ours, theirs []byte) ([]byte, bool) {
	b, o, t := splitLines(base), splitLines(ours), splitLines(theirs)
	if len(b)*len(o) > 4_000_000 || len(b)*len(t) > 4_000_000 {
		return nil, false
	}
	all := append(hunks(b, o, 0), hunks(b, t, 1)...)
	sort.SliceStable(all, func(x, y int) bool { return all[x].start < all[y].start })
	var out []string
	at := 0
	for k := 0; k < len(all); k++ {
		h := all[k]
		if k+1 < len(all) && all[k+1].side != h.side && touches(h, all[k+1]) {
			if !h.equal(all[k+1]) {
				return nil, false
			}
			k++ // both made the same change
		}
		if h.start < at {
			return nil, false
		}
		out = append(out, b[at:h.start]...)
		out = append(out, h.lines...)
		at = h.end
	}
	out = append(out, b[at:]...)
	return []byte(strings.Join(out, "")), true
}

// hunk replaces base lines start..end with lines.
type hunk struct {
	start, end int
	lines      []string
	side       int
}

func (h hunk) equal(other hunk) bool {
	return h.start == other.start && h.end == other.end && reflect.DeepEqual(h.lines, other.lines)
}

// touches says whether two changes are at the same place: overlapping, or
// both adding at the same line.
func touches(a, b hunk) bool {
	if a.equal(b) {
		return false
	}
	return a.start < b.end && b.start < a.end || a.start == b.start || a.end == b.start && b.start == b.end || b.end == a.start && a.start == a.end
}

func splitLines(data []byte) []string {
	if len(data) == 0 {
		return nil
	}
	return strings.SplitAfter(string(data), "\n")
}

// hunks lists the changes from base to changed, from their longest common
// subsequence.
func hunks(base, changed []string, side int) []hunk {
	n, m := len(base), len(changed)
	lcs := make([][]int32, n+1)
	for i := range lcs {
		lcs[i] = make([]int32, m+1)
	}
	for i := n - 1; i >= 0; i-- {
		for j := m - 1; j >= 0; j-- {
			if base[i] == changed[j] {
				lcs[i][j] = lcs[i+1][j+1] + 1
			} else {
				lcs[i][j] = max(lcs[i+1][j], lcs[i][j+1])
			}
		}
	}
	var list []hunk
	i, j := 0, 0
	for i < n || j < m {
		if i < n && j < m && base[i] == changed[j] {
			i++
			j++
			continue
		}
		h := hunk{start: i, side: side}
		for i < n || j < m {
			if i < n && j < m && base[i] == changed[j] {
				break
			}
			if j < m && (i == n || lcs[i][j+1] >= lcs[i+1][j]) {
				h.lines = append(h.lines, changed[j])
				j++
			} else {
				i++
			}
		}
		h.end = i
		list = append(list, h)
	}
	return list
}
