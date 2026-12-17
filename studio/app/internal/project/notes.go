package project

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// NotesIndex is the note that links to all the others.
const NotesIndex = "project.md"

type note struct{ path, content string }

// notes link to each other with [[wikilinks]], so Obsidian's graph shows how
// the offer, the requirements, the references and the decisions connect.
func notes(name string) []note {
	back := lang.T("[[project|خريطة المشروع]]", "[[project|Project map]]")
	return []note{
		{NotesIndex, "# " + name + "\n\n" + lang.T(
			"خريطة المشروع. افتح الـ Graph في Obsidian وهتشوف كل حاجة مربوطة ببعضها.\n\n"+
				"- [[offer|العرض]]\n- [[requirements|الاحتياجات]]\n- [[references/README|المراجع]]\n"+
				"- [[documents/design|تصميم النظام]]\n- [[decisions|القرارات]]\n",
			"The map of this project. Open the graph in Obsidian to see how it all connects.\n\n"+
				"- [[offer|Offer]]\n- [[requirements|Requirements]]\n- [[references/README|References]]\n"+
				"- [[documents/design|System design]]\n- [[decisions|Decisions]]\n")},
		{"offer.md", lang.T("# العرض: ", "# Offer: ") + name + "\n\n" + back +
			lang.T(" ← بعده [[requirements|الاحتياجات]]\n\n## العميل عايز إيه؟\n\n",
				" → next: [[requirements|Requirements]]\n\n## What does the client want?\n\n")},
		{"requirements.md", lang.T("# الاحتياجات\n\n", "# Requirements\n\n") + back +
			lang.T(" · من [[offer|العرض]] · وليها [[references/README|مراجع]]\n\n",
				" · from the [[offer|Offer]] · see the [[references/README|References]]\n\n")},
		{"references/README.md", lang.T("# المراجع\n\n", "# References\n\n") + back +
			lang.T(" · لـ [[requirements|الاحتياجات]]\n\nكل مرجع في ملف لوحده، ومعاه لينكه وليه اخترناه.\n",
				" · for the [[requirements|Requirements]]\n\nOne file for each reference, with its link and why we chose it.\n")},
		{"decisions.md", lang.T("# القرارات\n\n", "# Decisions\n\n") + back +
			lang.T("\n\nكل قرار مهم، وليه اتاخد.\n", "\n\nEvery decision that matters, and why it was taken.\n")},
	}
}

// EnsureNotes writes whichever notes the project does not have yet. It never
// changes a note that is already there.
func EnsureNotes(dir, name string) error {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return fmt.Errorf(lang.F("مش قادر أفتح الفولدر: %w", "Cannot open the folder: %w"), err)
	}
	defer root.Close()
	for _, n := range notes(name) {
		if parent := filepath.Dir(n.path); parent != "." {
			if err := root.Mkdir(parent, 0o755); err != nil && !errors.Is(err, fs.ErrExist) {
				return fmt.Errorf(lang.F("مش قادر أعمل الفولدر: %w", "Cannot create the folder: %w"), err)
			}
		}
		file, err := root.OpenFile(n.path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
		if errors.Is(err, fs.ErrExist) {
			continue
		}
		if err != nil {
			return fmt.Errorf(lang.F("مش قادر أكتب %s: %w", "Cannot write %s: %w"), n.path, err)
		}
		_, err = file.WriteString(n.content)
		if closeErr := file.Close(); err == nil {
			err = closeErr
		}
		if err != nil {
			return fmt.Errorf(lang.F("مش قادر أكتب %s: %w", "Cannot write %s: %w"), n.path, err)
		}
	}
	return nil
}
