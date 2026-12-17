package settings

import "regexp"

// Actions are the things a keyboard shortcut can do. The page owns the
// default keys; settings.json keeps only the ones a person changed.
var Actions = []string{"newSession", "settings", "panel", "work", "journey", "files", "history", "map"}

// A combo is written the way the page writes it: modifiers in a fixed order,
// then one key, like "Mod+Shift+K" or "Alt+3" or "F2". "Mod" is Ctrl, or Cmd on a Mac.
// "off" turns an action's shortcut off.
var combo = regexp.MustCompile(`^((Mod\+)?(Alt\+)?(Shift\+)?([A-Z0-9]|[,./;'\[\]\\=-]|Backquote|F([1-9]|1[0-2]))|off)$`)

// FixKeys keeps only known actions with a well-formed combo, and never two
// actions on the same keys.
func FixKeys(keys map[string]string) map[string]string {
	fixed := map[string]string{}
	used := map[string]bool{}
	for _, action := range Actions { // a fixed order, so the same file always gives the same result
		k, ok := keys[action]
		if !ok || !combo.MatchString(k) {
			continue
		}
		if k != "off" && used[k] {
			continue
		}
		used[k] = true
		fixed[action] = k
	}
	if len(fixed) == 0 {
		return nil
	}
	return fixed
}
