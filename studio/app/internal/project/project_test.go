package project

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCreateWritesTheFolderLayoutFromTheDesign(t *testing.T) {
	parent := t.TempDir()

	p, err := Create(parent, "صالون نور")
	if err != nil {
		t.Fatal(err)
	}

	want := Project{Dir: filepath.Join(parent, "صالون-نور"), Name: "صالون نور", Stage: 1}
	if p != want {
		t.Fatalf("got %+v, want %+v", p, want)
	}
	for _, name := range []string{"project.json", "offer.md", "requirements.md"} {
		if info, err := os.Stat(filepath.Join(p.Dir, name)); err != nil || info.IsDir() {
			t.Errorf("%s should be a file (%v)", name, err)
		}
	}
	for _, name := range []string{"meeting", "references", "documents", "site", "runs"} {
		if info, err := os.Stat(filepath.Join(p.Dir, name)); err != nil || !info.IsDir() {
			t.Errorf("%s should be a folder (%v)", name, err)
		}
	}
}

func TestNewProjectAsksAtEveryGateAndHasNoBudget(t *testing.T) {
	p := newProject(t)

	var got struct {
		Gates  map[string]string `json:"gates"`
		Budget struct {
			Tokens *int `json:"tokens"`
		} `json:"budget"`
	}
	readJSON(t, filepath.Join(p.Dir, "project.json"), &got)

	if len(got.Gates) != Stages {
		t.Errorf("got %d gates, want %d", len(got.Gates), Stages)
	}
	for stage, rule := range got.Gates {
		if rule != "ask" {
			t.Errorf("gate %q is %q, want ask", stage, rule)
		}
	}
	if got.Budget.Tokens != nil {
		t.Errorf("got a budget of %d tokens, want none", *got.Budget.Tokens)
	}
}

func TestCreateNeverWritesIntoAFolderThatHasFiles(t *testing.T) {
	parent := t.TempDir()
	writeFile(t, filepath.Join(parent, "client", "offer.md"), "already here")

	if _, err := Create(parent, "client"); err == nil {
		t.Fatal("expected an error")
	}
	if got := readFile(t, filepath.Join(parent, "client", "offer.md")); got != "already here" {
		t.Errorf("offer.md was overwritten with %q", got)
	}
	if _, err := os.Stat(filepath.Join(parent, "client", "project.json")); !os.IsNotExist(err) {
		t.Error("project.json was written into a folder that was not empty")
	}
}

func TestCreateNeedsAName(t *testing.T) {
	for _, name := range []string{"", "   ", "..", "///"} {
		if p, err := Create(t.TempDir(), name); err == nil {
			t.Errorf("name %q: expected an error, created %s", name, p.Dir)
		}
	}
}

func TestCreateMakesFolderNamesThatWorkOnEveryOS(t *testing.T) {
	cases := map[string]string{
		"Nour Salon":      "Nour-Salon",
		`a/b\c:d*e?f`:     "a-b-c-d-e-f",
		"  trailing dot.": "trailing-dot",
		"CON":             "project-CON",
		"nul.client":      "project-nul.client",
	}
	for name, folder := range cases {
		p, err := Create(t.TempDir(), name)
		if err != nil {
			t.Errorf("name %q: %v", name, err)
			continue
		}
		if got := filepath.Base(p.Dir); got != folder {
			t.Errorf("name %q: folder %q, want %q", name, got, folder)
		}
	}
}

func TestOpenReadsAProjectBack(t *testing.T) {
	created := newProject(t)

	opened, err := Open(created.Dir)
	if err != nil {
		t.Fatal(err)
	}
	if opened != created {
		t.Errorf("got %+v, want %+v", opened, created)
	}
}

func TestOpenTakesAnyFolderAsAPlainProject(t *testing.T) {
	dir := t.TempDir()
	writeFile(t, filepath.Join(dir, "package.json"), `{"name":"shop"}`)

	p, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	if want := (Project{Dir: dir, Name: filepath.Base(dir), Plain: true}); p != want {
		t.Errorf("got %+v, want %+v", p, want)
	}
	// It has no journey to approve.
	if _, err := Approve(dir, 1); err == nil || !strings.Contains(err.Error(), "project.json") {
		t.Errorf("got %v, want an error that names project.json", err)
	}
	if _, err := Open(filepath.Join(dir, "missing")); err == nil {
		t.Error("opened a folder that is not there")
	}
}

func TestBudgetIsSavedAndOtherFieldsAreKept(t *testing.T) {
	p := newProject(t)
	path := filepath.Join(p.Dir, "project.json")
	writeFile(t, path, `{"name":"x","stage":1,"budget":{"tokens":null,"currency":"EGP"},"note":"mine"}`)

	tokens := 2000
	if err := SetBudget(p.Dir, &tokens); err != nil {
		t.Fatal(err)
	}
	if got, err := Budget(p.Dir); err != nil || got == nil || *got != 2000 {
		t.Errorf("budget = %v, %v", got, err)
	}
	if saved := readFile(t, path); !strings.Contains(saved, "EGP") || !strings.Contains(saved, "mine") {
		t.Errorf("hand-written fields were lost: %s", saved)
	}
	if err := SetBudget(p.Dir, nil); err != nil {
		t.Fatal(err)
	}
	if got, err := Budget(p.Dir); err != nil || got != nil {
		t.Errorf("after removing it: %v, %v", got, err)
	}
}

func TestOpenRefusesABrokenProjectFile(t *testing.T) {
	for _, content := range []string{"not json", `{"stage": 0}`, `{"stage": 12}`} {
		dir := t.TempDir()
		writeFile(t, filepath.Join(dir, "project.json"), content)
		if _, err := Open(dir); err == nil {
			t.Errorf("project.json %q: expected an error", content)
		}
	}
}

func TestApproveMovesToTheNextStageAndSavesIt(t *testing.T) {
	p := newProject(t)

	next, err := Approve(p.Dir, 1)
	if err != nil {
		t.Fatal(err)
	}
	if next.Stage != 2 {
		t.Errorf("got stage %d, want 2", next.Stage)
	}
	if saved, err := Open(p.Dir); err != nil || saved.Stage != 2 {
		t.Errorf("saved stage %d (%v), want 2", saved.Stage, err)
	}
}

func TestApproveRefusesAnyStageButTheCurrentOne(t *testing.T) {
	p := newProject(t)

	for _, stage := range []int{0, 2, Stages} {
		if _, err := Approve(p.Dir, stage); err == nil {
			t.Errorf("approving stage %d of a project in stage 1: expected an error", stage)
		}
	}
	if saved, err := Open(p.Dir); err != nil || saved.Stage != 1 {
		t.Errorf("saved stage %d (%v), want 1", saved.Stage, err)
	}
}

func TestApproveStopsAfterTheLastStage(t *testing.T) {
	p := newProject(t)
	for stage := 1; stage <= Stages; stage++ {
		if stage == quotationStage {
			for _, status := range []string{"sent", "accepted", "paid"} {
				if _, err := SetDeal(p.Dir, status); err != nil {
					t.Fatal(err)
				}
			}
		}
		if stage == directionStage {
			if _, err := Approve(p.Dir, stage); err == nil {
				t.Fatal("the build started before the client chose a direction")
			}
			if err := os.WriteFile(filepath.Join(p.Dir, "direction.md"), []byte("# Direction: Warm\n"), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		if stage == designStage {
			if err := os.WriteFile(filepath.Join(p.Dir, "documents", "design.md"), []byte("# Design\n"), 0o644); err != nil {
				t.Fatal(err)
			}
			if _, err := Approve(p.Dir, stage); err == nil {
				t.Fatal("approved with no choice of where the code is kept")
			}
			if _, err := SetRepo(p.Dir, Repo{Choice: "elsewhere"}); err == nil {
				t.Fatal("an unknown place was saved")
			}
			if saved, err := SetRepo(p.Dir, Repo{Choice: "local"}); err != nil || saved.Repo.Choice != "local" {
				t.Fatalf("%+v %v", saved.Repo, err)
			}
		}
		if stage == launchStage {
			if _, err := SetLaunch(p.Dir, Launch{Domain: "nour.example", Live: false}); err != nil {
				t.Fatal(err)
			}
			if _, err := Approve(p.Dir, stage); err == nil {
				t.Fatal("approved before the site opened on its domain")
			}
			if _, err := SetLaunch(p.Dir, Launch{Domain: "nour.example", Live: true}); err != nil {
				t.Fatal(err)
			}
			if _, err := Approve(p.Dir, stage); err == nil {
				t.Fatal("approved with no handover document")
			}
			if err := os.WriteFile(filepath.Join(p.Dir, "documents", "handover.md"), []byte("# Handover\n"), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		if _, err := Approve(p.Dir, stage); err != nil {
			t.Fatalf("stage %d: %v", stage, err)
		}
	}

	if _, err := Approve(p.Dir, Stages+1); err == nil {
		t.Error("expected an error after the last stage")
	}
	if saved, err := Open(p.Dir); err != nil || saved.Stage != Stages+1 {
		t.Errorf("saved stage %d (%v), want %d", saved.Stage, err, Stages+1)
	}
}

func TestApproveRecordsTheApprovalAndKeepsFieldsAddedByHand(t *testing.T) {
	p := newProject(t)
	path := filepath.Join(p.Dir, "project.json")
	var raw map[string]any
	readJSON(t, path, &raw)
	raw["notes"] = "the client prefers mornings"
	edited, err := json.Marshal(raw)
	if err != nil {
		t.Fatal(err)
	}
	writeFile(t, path, string(edited))

	if _, err := Approve(p.Dir, 1); err != nil {
		t.Fatal(err)
	}

	var got struct {
		Notes     string `json:"notes"`
		Approvals []struct {
			Stage int    `json:"stage"`
			At    string `json:"at"`
		} `json:"approvals"`
	}
	readJSON(t, path, &got)
	if got.Notes != "the client prefers mornings" {
		t.Errorf("notes = %q, the hand-written field was lost", got.Notes)
	}
	if len(got.Approvals) != 1 || got.Approvals[0].Stage != 1 || got.Approvals[0].At == "" {
		t.Errorf("approvals = %+v, want one for stage 1 with a time", got.Approvals)
	}
}

func newProject(t *testing.T) Project {
	t.Helper()
	p, err := Create(t.TempDir(), "client")
	if err != nil {
		t.Fatal(err)
	}
	return p
}

func writeFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}

func readFile(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

func readJSON(t *testing.T, path string, into any) {
	t.Helper()
	if err := json.Unmarshal([]byte(readFile(t, path)), into); err != nil {
		t.Fatal(err)
	}
}

func TestTheDealMovesOneStepAtATimeAndKeepsItsTimes(t *testing.T) {
	p := newProject(t)
	if p.Deal.Status != "" {
		t.Fatalf("a new project's deal is %q, want not sent", p.Deal.Status)
	}
	for _, status := range []string{"accepted", "paid", "", "nonsense"} {
		if _, err := SetDeal(p.Dir, status); err == nil {
			t.Errorf("from not sent to %q: expected an error", status)
		}
	}
	sent, err := SetDeal(p.Dir, "sent")
	if err != nil || sent.Deal.Status != "sent" || sent.Deal.SentAt == nil || sent.Deal.AcceptedAt != nil {
		t.Fatalf("sent: %+v, %v", sent.Deal, err)
	}
	accepted, err := SetDeal(p.Dir, "accepted")
	if err != nil || accepted.Deal.AcceptedAt == nil || !accepted.Deal.SentAt.Equal(*sent.Deal.SentAt) {
		t.Fatalf("accepted: %+v, %v", accepted.Deal, err)
	}
	// Taken back: the acceptance loses its time, the sending keeps its own.
	back, err := SetDeal(p.Dir, "sent")
	if err != nil || back.Deal.Status != "sent" || back.Deal.AcceptedAt != nil || back.Deal.SentAt == nil {
		t.Fatalf("taken back: %+v, %v", back.Deal, err)
	}
	if saved, err := Open(p.Dir); err != nil || saved.Deal.Status != "sent" {
		t.Errorf("saved %+v (%v)", saved.Deal, err)
	}
}

func TestTheQuotationGateWaitsForTheClientsYesAndPayment(t *testing.T) {
	p := newProject(t)
	for stage := 1; stage < quotationStage; stage++ {
		if _, err := Approve(p.Dir, stage); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := Approve(p.Dir, quotationStage); err == nil {
		t.Fatal("approved a quotation nobody accepted")
	}
	for _, status := range []string{"sent", "accepted"} {
		if _, err := SetDeal(p.Dir, status); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := Approve(p.Dir, quotationStage); err == nil {
		t.Fatal("approved a priced quotation that was not paid")
	}
	// Free work waits for the yes only.
	writeFile(t, filepath.Join(p.Dir, "documents", "quotation.json"), `{"free": true}`)
	next, err := Approve(p.Dir, quotationStage)
	if err != nil || next.Stage != quotationStage+1 {
		t.Fatalf("free and accepted: stage %d, %v", next.Stage, err)
	}
}
