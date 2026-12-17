package main

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/documents"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

func documentProject(t *testing.T, printer documents.Printer) (*DocumentService, string) {
	t.Helper()
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	return &DocumentService{
		projects: &ProjectService{dir: p.Dir},
		printer:  printer,
		now:      func() time.Time { return time.Date(2026, 12, 12, 10, 0, 0, 0, time.UTC) },
	}, p.Dir
}

// fakeBrowser returns a tiny PDF.
var fakeBrowser = documents.Printer{
	Find: func() string { return "chromium" },
	Render: func(context.Context, string, string, []string, string) ([]byte, error) {
		return []byte("%PDF-1.7"), nil
	},
}

func TestAQuotationIsSavedThenPrinted(t *testing.T) {
	service, dir := documentProject(t, fakeBrowser)
	first, err := service.Quotation()
	must(t, err)
	if first.Saved || first.Quotation.Client != "Nour Salon" || first.Quotation.Date != "2026-12-12" || len(first.Quotation.Items) != 0 {
		t.Fatalf("a first quotation: %+v", first)
	}
	if _, err := service.MakeQuotation(); err == nil {
		t.Fatal("printed a quotation that was never saved")
	}
	q := first.Quotation
	if _, err := service.SaveQuotation(q); err == nil {
		t.Fatal("saved a quotation with no items")
	}
	q.Items = []documents.Item{{Name: "Website", Quantity: 1, Price: 9000}, {Name: "Booking page", Quantity: 2, Price: 500.5}}
	saved, err := service.SaveQuotation(q)
	must(t, err)
	if !saved.Saved || saved.Totals.Total != 1000100 {
		t.Fatalf("saved: %+v", saved)
	}
	again, err := service.Quotation()
	must(t, err)
	if !again.Saved || again.Quotation.Items[1].Name != "Booking page" {
		t.Fatalf("read back: %+v", again)
	}

	made, err := service.MakeQuotation()
	must(t, err)
	if made.PDF != "documents/quotation.pdf" || made.Problem != "" || made.Page != "documents/quotation.html" {
		t.Fatalf("made: %+v", made)
	}
	page, err := os.ReadFile(filepath.Join(dir, "documents", "quotation.html"))
	must(t, err)
	if !strings.Contains(string(page), "10,001.00") {
		t.Error("the page lacks the total")
	}
	if view, _ := service.Quotation(); !view.PDF {
		t.Error("the PDF is not seen")
	}
}

func TestWithoutABrowserThePageIsStillWritten(t *testing.T) {
	service, dir := documentProject(t, documents.Printer{Find: func() string { return "" }})
	q, err := service.Quotation()
	must(t, err)
	q.Quotation.Items = []documents.Item{{Name: "Website", Quantity: 1, Price: 100}}
	_, err = service.SaveQuotation(q.Quotation)
	must(t, err)
	made, err := service.MakeQuotation()
	must(t, err)
	if made.PDF != "" || made.Problem != documents.NoBrowserHint(runtime.GOOS) {
		t.Fatalf("made without a browser: %+v", made)
	}
	if _, err := os.Stat(filepath.Join(dir, "documents", "quotation.html")); err != nil {
		t.Error("the page was not written")
	}
	var opened string
	service.open = func(page string) error { opened = page; return nil }
	must(t, service.Open("quotation.html"))
	if !strings.HasPrefix(opened, "file://") || !strings.HasSuffix(opened, "/documents/quotation.html") {
		t.Errorf("opened %q", opened)
	}
	for _, name := range []string{"quotation.pdf", "../project.json", "notes.html"} {
		if service.Open(name) == nil {
			t.Errorf("Open(%q) should be refused", name)
		}
	}
}

func TestEachSystemSaysWhatToInstall(t *testing.T) {
	for goos, want := range map[string]string{"darwin": "Safari", "windows": "Microsoft Print to PDF", "linux": "Chromium"} {
		if hint := documents.NoBrowserHint(goos); !strings.Contains(hint, want) {
			t.Errorf("%s: %q does not name %s", goos, hint, want)
		}
	}
}

func TestTheReportStartsOnceAndIsPrintedFromItsText(t *testing.T) {
	service, dir := documentProject(t, fakeBrowser)
	if _, err := service.MakeReport("en", "Omar"); err == nil {
		t.Fatal("printed a report that was never written")
	}
	view, err := service.StartReport("en")
	must(t, err)
	if !view.Exists || view.Text != "documents/report.md" {
		t.Fatalf("started: %+v", view)
	}
	path := filepath.Join(dir, "documents", "report.md")
	must(t, os.WriteFile(path, []byte("# Report\n\n## What we found\n\nBookings are by phone.\n"), 0o644))
	// Starting again never touches a report that is there.
	_, err = service.StartReport("ar")
	must(t, err)
	if text, _ := os.ReadFile(path); !strings.Contains(string(text), "by phone") {
		t.Fatal("starting again changed the report")
	}
	made, err := service.MakeReport("en", "Omar")
	must(t, err)
	if made.PDF != "documents/report.pdf" {
		t.Fatalf("made: %+v", made)
	}
	page, err := os.ReadFile(filepath.Join(dir, "documents", "report.html"))
	must(t, err)
	for _, want := range []string{"Bookings are by phone.", "Nour Salon", "2026-12-12", "Omar"} {
		if !strings.Contains(string(page), want) {
			t.Errorf("the report page lacks %q", want)
		}
	}
	if err := service.Show("../project.json"); err == nil {
		t.Error("Show opened a file outside the client's papers")
	}
}
