// Package project reads and writes a client project folder. The files are the
// truth: plain Markdown and JSON that stays readable without the app.
// The layout is in docs/design/studio-system-design.md, section "Project folder".
//
// Error messages are in the language the user chose, because the interface
// shows them as they are.
package project

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// stageKeys names the ten stages of the journey, in order.
var stageKeys = []string{
	"offer", "meeting", "research", "report", "quotation",
	"direction", "design", "build", "launch", "marketing",
}

// Stages is how many stages the journey has. A project at stage Stages+1 has
// passed the last gate.
const Stages = 10

const settingsFile = "project.json"

// Project is what the interface needs to know about an open project.
type Project struct {
	Dir   string `json:"dir"`
	Name  string `json:"name"`
	Stage int    `json:"stage"` // 0 for a plain folder
	// Plain is any other folder of code, opened without the client journey.
	Plain bool `json:"plain"`
	Deal  Deal `json:"deal"`
	Repo  Repo `json:"repo"`
	// Launch is the site's own domain and the last check of it.
	Launch Launch `json:"launch"`
}

// Launch is the site's own domain and whether it last answered there, on stage 9.
type Launch struct {
	Domain    string `json:"domain"`
	Live      bool   `json:"live"`
	CheckedAt string `json:"checkedAt"`
	Problem   string `json:"problem"` // why the last check failed
	Host      string `json:"host"`    // where the site is hosted, as picked on the Launch card
}

// Repo is where the site's code is kept, as the person chose on stage 7.
type Repo struct {
	Choice string `json:"choice"` // "", local or github
	URL    string `json:"url"`    // the GitHub repository, for github
}

// Deal is where the quotation stands with the client. Studio only records it:
// it never sends, asks for or moves money.
type Deal struct {
	Status     string     `json:"status"` // "", sent, accepted or paid, in that order
	SentAt     *time.Time `json:"sentAt"`
	AcceptedAt *time.Time `json:"acceptedAt"`
	PaidAt     *time.Time `json:"paidAt"`
}

// dealSteps is the order a deal moves in. The empty status is "not sent yet".
var dealSteps = []string{"", "sent", "accepted", "paid"}

// quotationStage is the stage whose gate needs the client's yes.
const quotationStage = 5

// directionStage is where the client picks one design direction.
const directionStage = 6

// designStage is the system design, and where the code is kept.
const designStage = 7

// launchStage is the check and launch: the site live on its own domain, handed over.
const launchStage = 9

// settings is the content of project.json: stage, gate settings and budget.
type settings struct {
	Name      string            `json:"name"`
	Stage     int               `json:"stage"`
	Gates     map[string]string `json:"gates"`
	Budget    budget            `json:"budget"`
	Approvals []approval        `json:"approvals"`
	Deal      Deal              `json:"deal"`
	Repo      Repo              `json:"repo"`
	Launch    Launch            `json:"launch"`
}

type budget struct {
	Tokens *int `json:"tokens"` // null: no limit
}

type approval struct {
	Stage int       `json:"stage"`
	At    time.Time `json:"at"`
}

// Create makes a new project folder for the client inside parent. It refuses to
// write into a folder that already has something in it.
func Create(parent, name string) (Project, error) {
	name = strings.TrimSpace(name)
	folder := folderName(name)
	if folder == "" {
		return Project{}, errors.New(lang.T("اكتب اسم العميل", "Write the client's name"))
	}
	dir := filepath.Join(parent, folder)
	switch entries, err := os.ReadDir(dir); {
	case err == nil && len(entries) > 0:
		return Project{}, fmt.Errorf(lang.F("فيه فولدر اسمه %q هنا وفيه ملفات. اختار اسم أو مكان تاني", "There is already a folder called %q here with files in it. Pick another name or place"), folder)
	case err != nil && !errors.Is(err, fs.ErrNotExist):
		return Project{}, fmt.Errorf(lang.F("مش قادر أقرا الفولدر: %w", "Cannot read the folder: %w"), err)
	}

	for _, sub := range []string{"meeting", "references", "documents", "site", "runs"} {
		if err := os.MkdirAll(filepath.Join(dir, sub), 0o755); err != nil {
			return Project{}, fmt.Errorf(lang.F("مش قادر أعمل الفولدر: %w", "Cannot create the folder: %w"), err)
		}
	}
	gates := map[string]string{}
	for _, key := range stageKeys {
		gates[key] = "ask"
	}
	data, err := encode(settings{Name: name, Stage: 1, Gates: gates, Approvals: []approval{}})
	if err != nil {
		return Project{}, err
	}
	if err := EnsureNotes(dir, name); err != nil {
		return Project{}, err
	}
	// project.json goes last: a folder that has it is complete.
	if err := os.WriteFile(filepath.Join(dir, settingsFile), data, 0o644); err != nil {
		return Project{}, fmt.Errorf(lang.F("مش قادر أكتب %s: %w", "Cannot write %s: %w"), settingsFile, err)
	}
	return Open(dir)
}

// Open reads the project in dir. A folder without project.json opens as a plain
// one, so any web project can be worked on without the journey.
func Open(dir string) (Project, error) {
	if _, err := os.Stat(filepath.Join(dir, settingsFile)); errors.Is(err, fs.ErrNotExist) {
		if info, err := os.Stat(dir); err != nil || !info.IsDir() {
			return Project{}, errors.New(lang.T("مفيش فولدر في المسار ده", "There is no folder at that path"))
		}
		return Project{Dir: dir, Name: filepath.Base(dir), Plain: true}, nil
	}
	s, _, err := read(dir)
	if err != nil {
		return Project{}, err
	}
	name := s.Name
	if name == "" {
		name = filepath.Base(dir)
	}
	return Project{Dir: dir, Name: name, Stage: s.Stage, Deal: s.Deal, Repo: s.Repo, Launch: s.Launch}, nil
}

// SetDeal moves the deal one step forward, or takes back the last step. The time
// of each step is kept; a step taken back loses its time.
func SetDeal(dir, status string) (Project, error) {
	s, fields, err := read(dir)
	if err != nil {
		return Project{}, err
	}
	from, to := slices.Index(dealSteps, s.Deal.Status), slices.Index(dealSteps, status)
	if from < 0 {
		from = 0
	}
	if to < 0 {
		return Project{}, fmt.Errorf(lang.F("حالة العرض %q مش معروفة", "Unknown quotation status %q"), status)
	}
	if to != from+1 && to != from-1 {
		return Project{}, errors.New(lang.T("العرض بيتنقل خطوة واحدة بس: اتبعت، اتقبل، اتدفع", "The quotation moves one step at a time: sent, accepted, paid"))
	}
	now := time.Now().UTC().Truncate(time.Second)
	deal := s.Deal
	deal.Status = status
	times := []*time.Time{nil, deal.SentAt, deal.AcceptedAt, deal.PaidAt}
	if to > from {
		times[to] = &now
	} else {
		times[from] = nil
	}
	deal.SentAt, deal.AcceptedAt, deal.PaidAt = times[1], times[2], times[3]
	// Keep anything else written under "deal" by hand.
	inside := map[string]any{}
	if raw := fields["deal"]; raw != nil {
		if err := json.Unmarshal(raw, &inside); err != nil || inside == nil {
			inside = map[string]any{}
		}
	}
	inside["status"], inside["sentAt"], inside["acceptedAt"], inside["paidAt"] = deal.Status, deal.SentAt, deal.AcceptedAt, deal.PaidAt
	if fields["deal"], err = json.Marshal(inside); err != nil {
		return Project{}, err
	}
	if err := save(dir, fields); err != nil {
		return Project{}, fmt.Errorf(lang.F("مش قادر أحفظ حالة العرض: %w", "Cannot save the quotation status: %w"), err)
	}
	return Open(dir)
}

// freeQuotation says whether documents/quotation.json marks the work as free,
// so no payment is waited for.
func freeQuotation(dir string) bool {
	data, err := os.ReadFile(filepath.Join(dir, "documents", "quotation.json"))
	if err != nil {
		return false
	}
	var q struct {
		Free bool `json:"free"`
	}
	return json.Unmarshal(data, &q) == nil && q.Free
}

// Approve passes the gate of the given stage and moves the project to the next
// one. Only the stage the project is in can be approved.
func Approve(dir string, stage int) (Project, error) {
	s, fields, err := read(dir)
	if err != nil {
		return Project{}, err
	}
	if s.Stage > Stages {
		return Project{}, errors.New(lang.T("المشروع عدّى كل المراحل", "This project has passed every stage"))
	}
	if stage != s.Stage {
		return Project{}, fmt.Errorf(lang.F("المشروع في المرحلة %d، فمينفعش تعتمد المرحلة %d", "The project is at stage %d, so stage %d cannot be approved"), s.Stage, stage)
	}
	// The design starts only after the client said yes, and paid unless the work is free.
	if stage == quotationStage {
		switch {
		case s.Deal.Status != "accepted" && s.Deal.Status != "paid":
			return Project{}, errors.New(lang.T("علّم عرض السعر إنه اتقبل الأول", "Mark the quotation accepted first"))
		case s.Deal.Status != "paid" && !freeQuotation(dir):
			return Project{}, errors.New(lang.T("علّم إن العميل دفع الأول، أو خلّي العرض مجاني", "Mark the quotation paid first, or make it free"))
		}
	}

	// The build starts from the direction the client chose.
	if stage == directionStage {
		if !fileExists(filepath.Join(dir, "direction.md")) {
			return Project{}, errors.New(lang.T("علّم الاتجاه اللي العميل اختاره الأول", "Mark the direction the client chose first"))
		}
	}

	if stage == designStage {
		switch {
		case !fileExists(filepath.Join(dir, "documents", "design.md")):
			return Project{}, errors.New(lang.T("اكتب ملف تصميم النظام الأول", "Write the system design first"))
		case s.Repo.Choice == "":
			return Project{}, errors.New(lang.T("اختار هتحفظ الكود فين الأول", "Choose where the code is kept first"))
		}
	}

	if stage == launchStage {
		switch {
		case s.Launch.Domain == "" || !s.Launch.Live:
			return Project{}, errors.New(lang.T("الموقع لازم يفتح على الدومين بتاعه الأول", "The site has to open on its own domain first"))
		case !fileExists(filepath.Join(dir, "documents", "handover.md")):
			return Project{}, errors.New(lang.T("اكتب ورقة التسليم للعميل الأول", "Write the client's handover document first"))
		}
	}

	// Rewrite only what changed, so fields added by hand survive.
	for key, value := range map[string]any{
		"stage":     s.Stage + 1,
		"approvals": append(slices.Clip(s.Approvals), approval{Stage: stage, At: time.Now().UTC().Truncate(time.Second)}),
	} {
		raw, err := json.Marshal(value)
		if err != nil {
			return Project{}, err
		}
		fields[key] = raw
	}
	if err := save(dir, fields); err != nil {
		return Project{}, fmt.Errorf(lang.F("مش قادر أحفظ الموافقة: %w", "Cannot save the approval: %w"), err)
	}
	return Open(dir)
}

// Budget is how many tokens the project may use; nil means no limit.
func Budget(dir string) (*int, error) {
	s, _, err := read(dir)
	return s.Budget.Tokens, err
}

// SetBudget changes the token limit; nil removes it.
func SetBudget(dir string, tokens *int) error {
	_, fields, err := read(dir)
	if err != nil {
		return err
	}
	// Keep anything else written under "budget" by hand.
	inside := map[string]any{}
	if raw := fields["budget"]; raw != nil {
		if err := json.Unmarshal(raw, &inside); err != nil || inside == nil {
			inside = map[string]any{}
		}
	}
	inside["tokens"] = tokens
	if fields["budget"], err = json.Marshal(inside); err != nil {
		return err
	}
	if err := save(dir, fields); err != nil {
		return fmt.Errorf(lang.F("مش قادر أحفظ الميزانية: %w", "Cannot save the budget: %w"), err)
	}
	return nil
}

// save writes project.json back. It writes beside the file first, then renames,
// so a crash cannot leave half a file.
func save(dir string, fields map[string]json.RawMessage) error {
	data, err := encode(fields)
	if err != nil {
		return err
	}
	temp := filepath.Join(dir, settingsFile+".tmp")
	if err := os.WriteFile(temp, data, 0o644); err != nil {
		return err
	}
	return os.Rename(temp, filepath.Join(dir, settingsFile))
}

// read returns project.json both as settings and as its raw fields.
func read(dir string) (settings, map[string]json.RawMessage, error) {
	var s settings
	var fields map[string]json.RawMessage
	data, err := os.ReadFile(filepath.Join(dir, settingsFile))
	if errors.Is(err, fs.ErrNotExist) {
		return s, nil, errors.New(lang.T("الفولدر ده مش مشروع: مفيهوش ملف project.json", "This folder is not a project: it has no project.json"))
	}
	if err != nil {
		return s, nil, fmt.Errorf(lang.F("مش قادر أقرا project.json: %w", "Cannot read project.json: %w"), err)
	}
	if err := json.Unmarshal(data, &s); err != nil {
		return s, nil, fmt.Errorf(lang.F("ملف project.json فيه غلطة: %w", "project.json has an error: %w"), err)
	}
	if err := json.Unmarshal(data, &fields); err != nil {
		return s, nil, fmt.Errorf(lang.F("ملف project.json فيه غلطة: %w", "project.json has an error: %w"), err)
	}
	if s.Stage < 1 || s.Stage > Stages+1 {
		return s, nil, fmt.Errorf(lang.F("رقم المرحلة في project.json لازم يبقى من 1 لـ %d", "The stage in project.json must be between 1 and %d"), Stages+1)
	}
	return s, fields, nil
}

func encode(value any) ([]byte, error) {
	data, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return nil, err
	}
	return append(data, '\n'), nil
}

// folderName turns a client name into a folder name that is valid on Windows,
// macOS and Linux. Arabic and other letters are kept.
func folderName(name string) string {
	cleaned := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || strings.ContainsRune(`<>:"/\|?*`, r) {
			return ' '
		}
		return r
	}, name)
	folder := strings.Trim(strings.Join(strings.Fields(cleaned), "-"), ".-")
	if letters := []rune(folder); len(letters) > 60 {
		folder = strings.Trim(string(letters[:60]), ".-")
	}
	if windowsDevice.MatchString(folder) {
		folder = "project-" + folder
	}
	return folder
}

// windowsDevice matches the names Windows keeps for devices, with or without an
// extension. A folder cannot have one of them.
var windowsDevice = regexp.MustCompile(`(?i)^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)`)

func fileExists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

// SetRepo records where the site's code is kept. Only the record is changed here.
func SetRepo(dir string, repo Repo) (Project, error) {
	if repo.Choice != "local" && repo.Choice != "github" {
		return Project{}, fmt.Errorf(lang.F("مكان الكود %q مش معروف", "Unknown place for the code %q"), repo.Choice)
	}
	_, fields, err := read(dir)
	if err != nil {
		return Project{}, err
	}
	if fields["repo"], err = json.Marshal(repo); err != nil {
		return Project{}, err
	}
	if err := save(dir, fields); err != nil {
		return Project{}, fmt.Errorf(lang.F("مش قادر أحفظ مكان الكود: %w", "Cannot save where the code is kept: %w"), err)
	}
	return Open(dir)
}

// SetLaunch records the site's domain and the last check of it.
func SetLaunch(dir string, launch Launch) (Project, error) {
	_, fields, err := read(dir)
	if err != nil {
		return Project{}, err
	}
	if fields["launch"], err = json.Marshal(launch); err != nil {
		return Project{}, err
	}
	if err := save(dir, fields); err != nil {
		return Project{}, fmt.Errorf(lang.F("مش قادر أحفظ الدومين: %w", "Cannot save the domain: %w"), err)
	}
	return Open(dir)
}
