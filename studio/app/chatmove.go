package main

import (
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// ChatMove is a chat that carries on the work of another, with another AI.
type ChatMove struct {
	Chat Chat   `json:"chat"`
	Note string `json:"note"` // where the work stands, put in the new chat's message box
}

// MoveTo carries the work of chat id over to another AI: a new chat that works in the same folder
// (and on the same branch), so every file the first one changed is there. Its message box holds a
// note of what was asked and done so far. The person reads it, changes it if they like, and sends
// it: Studio never sends a message of its own. The first chat stays open until the person closes it.
func (s *ChatService) MoveTo(id, ai string) (ChatMove, error) {
	s.mu.Lock()
	from := s.find(id)
	if from == nil {
		s.mu.Unlock()
		return ChatMove{}, errNoChat()
	}
	entries := slices.Clone(from.entries)
	place := workPlace{work: from.work, folder: from.Folder, branch: from.Branch}
	name := from.Name
	s.mu.Unlock()

	chat, err := s.start(ai, "", &place)
	if err != nil {
		return ChatMove{}, err
	}
	return ChatMove{Chat: chat, Note: handoffNote(name, place.branch, entries)}, nil
}

// workPlace is where a chat works: a folder, and its own branch when it has one.
type workPlace struct {
	work, folder, branch string
}

// handoffNote tells the next AI where the work stands, from what the person asked, the last answer,
// and what was changed and run. It is short: the files themselves are in the folder.
func handoffNote(from, branch string, entries []ChatEntry) string {
	var asked, edited, ran []string
	last := ""
	for _, e := range entries {
		switch e.Event.Kind {
		case agent.You:
			if t := strings.TrimSpace(e.Event.Text); t != "" {
				asked = append(asked, t)
			}
		case agent.Text:
			if t := strings.TrimSpace(e.Event.Text); t != "" {
				last = t
			}
		case agent.Action:
			act := e.Event.Act
			if act == nil || act.Status == agent.Failed || act.Status == "declined" || act.Title == "" {
				continue
			}
			switch act.Kind {
			case "edit":
				if !slices.Contains(edited, act.Title) {
					edited = append(edited, act.Title)
				}
			case "run":
				ran = append(ran, act.Title)
			}
		}
	}

	var b strings.Builder
	b.WriteString(fmt.Sprintf(lang.F(
		"هكمّل معاك شغل بدأته مع %s. ده الشغل وصل لحد فين:",
		"I am carrying on work I started with %s. Here is where it stands:"), from))
	b.WriteString("\n\n")
	if len(asked) > 0 {
		b.WriteString(lang.T("اللي طلبته:", "What I asked for:") + "\n")
		for i, t := range lastOf(asked, 8) {
			b.WriteString(fmt.Sprintf("%d. %s\n", i+1, clip(oneLine(t), 400)))
		}
		b.WriteString("\n")
	}
	if last != "" {
		b.WriteString(fmt.Sprintf(lang.F("آخر رد من %s:", "%s's last answer:"), from) + "\n")
		for _, line := range strings.Split(clip(last, 1500), "\n") {
			b.WriteString("> " + line + "\n")
		}
		b.WriteString("\n")
	}
	if len(edited) > 0 {
		b.WriteString(lang.T("الملفات اللي اتغيرت:", "Files it changed:") + "\n")
		for _, f := range lastOf(edited, 20) {
			b.WriteString("- " + f + "\n")
		}
		b.WriteString("\n")
	}
	if len(ran) > 0 {
		b.WriteString(lang.T("آخر أوامر اتشغلت:", "The last commands it ran:") + "\n")
		for _, r := range lastOf(ran, 5) {
			b.WriteString("- " + clip(oneLine(r), 200) + "\n")
		}
		b.WriteString("\n")
	}
	if branch != "" {
		b.WriteString(fmt.Sprintf(lang.F("الشغل في نفس الفولدر، على الفرع %s. ", "The work is in this same folder, on the branch %s. "), branch))
	} else {
		b.WriteString(lang.T("الشغل في نفس الفولدر. ", "The work is in this same folder. "))
	}
	b.WriteString(lang.T("بص على اللي اتغير الأول، وبعدين كمّل من هنا.", "Look at what changed first, then carry on from here."))
	return b.String()
}

func lastOf(list []string, n int) []string {
	if len(list) > n {
		return list[len(list)-n:]
	}
	return list
}

func oneLine(s string) string { return strings.Join(strings.Fields(s), " ") }

// clip cuts text to n characters, at a character's edge, and says so.
func clip(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)
	return strings.TrimSpace(string(r[:n])) + " …"
}
