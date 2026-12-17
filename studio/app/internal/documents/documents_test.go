package documents

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

func sample() Quotation {
	q := NewQuotation("صالون نور", time.Date(2026, 12, 12, 9, 0, 0, 0, time.UTC))
	q.From = "Omar"
	q.Items = []Item{
		{Name: "تصميم الموقع", Quantity: 1, Price: 12500},
		{Name: "صفحة حجز", Quantity: 3, Price: 1999.995},
		{Name: "ساعات دعم", Quantity: 1.5, Price: 0.1},
	}
	return q
}

func TestTotalsAreCountedInHundredthsFromTheRoundedPrices(t *testing.T) {
	q := sample()
	q.TaxPercent = 14
	got := q.Totals()
	// 1999.995 shows as 2,000.00, so three of them are 6,000.00; 1.5 × 0.10 is 0.15.
	want := Totals{Lines: []int64{1250000, 600000, 15}, Subtotal: 1850015, Tax: 259002, Total: 2109017}
	if !slices.Equal(got.Lines, want.Lines) || got.Subtotal != want.Subtotal || got.Tax != want.Tax || got.Total != want.Total {
		t.Fatalf("got %+v, want %+v", got, want)
	}
	// 0.1 + 0.2 must not drift the way floating point does.
	q.Items = []Item{{Name: "a", Quantity: 1, Price: 0.1}, {Name: "b", Quantity: 1, Price: 0.2}}
	q.TaxPercent = 0
	if total := q.Totals().Total; total != 30 {
		t.Errorf("0.10 + 0.20 = %d hundredths, want 30", total)
	}
	q.Free = true
	if free := q.Totals(); free.Total != 0 || free.Subtotal != 0 || len(free.Lines) != 2 {
		t.Errorf("free work: %+v", free)
	}
}

func TestMoneyIsWrittenTheWayEachLanguageReadsIt(t *testing.T) {
	for _, c := range []struct {
		amount             int64
		currency, language string
		want               string
	}{
		{1250000, "EGP", "ar", "12,500.00 جنيه"},
		{1250000, "EGP", "en", "EGP 12,500.00"},
		{5, "USD", "en", "USD 0.05"},
		{123456789, "SAR", "ar", "1,234,567.89 ريال"},
		{-100, "EUR", "en", "EUR -1.00"},
		{0, "AED", "ar", "0.00 درهم"},
	} {
		if got := Money(c.amount, c.currency, c.language); got != c.want {
			t.Errorf("Money(%d, %s, %s) = %q, want %q", c.amount, c.currency, c.language, got, c.want)
		}
	}
	if Quantity(1.5) != "1.5" || Quantity(3) != "3" || Quantity(0.333333) != "0.33" {
		t.Error("quantities keep needless decimals")
	}
}

func TestAQuotationIsCheckedBeforeItIsWritten(t *testing.T) {
	if err := sample().Check(); err != nil {
		t.Fatalf("a good quotation: %v", err)
	}
	broken := map[string]func(*Quotation){
		"no items":       func(q *Quotation) { q.Items = nil },
		"no client":      func(q *Quotation) { q.Client = " " },
		"bad date":       func(q *Quotation) { q.Date = "12/12/2026" },
		"bad currency":   func(q *Quotation) { q.Currency = "BTC" },
		"bad language":   func(q *Quotation) { q.Language = "fr" },
		"tax over 100":   func(q *Quotation) { q.TaxPercent = 101 },
		"empty item":     func(q *Quotation) { q.Items[0].Name = "" },
		"zero quantity":  func(q *Quotation) { q.Items[0].Quantity = 0 },
		"negative price": func(q *Quotation) { q.Items[0].Price = -1 },
		"huge price":     func(q *Quotation) { q.Items[0].Price = 1e13 },
		"long validity":  func(q *Quotation) { q.ValidDays = 1000 },
	}
	for name, breakIt := range broken {
		q := sample()
		breakIt(&q)
		if err := q.Check(); err == nil {
			t.Errorf("%s: expected an error", name)
		}
	}
}

func TestTheQuotationPageIsInItsOwnLanguage(t *testing.T) {
	q := sample()
	q.TaxPercent = 14
	q.Note = "<script>alert(1)</script> الدفع على دفعتين"
	page, err := QuotationPage(q)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{`dir="rtl"`, `lang="ar"`, "عرض سعر", "صالون نور", "Omar", "12,500.00 جنيه", "2,000.00 جنيه", "21,090.17 جنيه", "الضريبة", "2026-12-26", "&lt;script&gt;"} {
		if !strings.Contains(page, want) {
			t.Errorf("the Arabic page lacks %q", want)
		}
	}
	if strings.Contains(page, "<script>") {
		t.Error("the note added a script to the page")
	}

	q.Language = "en"
	q.Free = true
	q.TaxPercent = 0
	page, err = QuotationPage(q)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{`dir="ltr"`, "Quotation", "free of charge"} {
		if !strings.Contains(page, want) {
			t.Errorf("the free English page lacks %q", want)
		}
	}
	if strings.Contains(page, "EGP") || strings.Contains(page, "Unit price") {
		t.Error("a free quotation shows prices")
	}
}

func TestTheReportPageKeepsTheTextAndOnlyTheTextsOwnShapes(t *testing.T) {
	markdown := "# Report: Nour Salon\n\n[[project|Project map]] note\n\n## What we found\n\nBookings are **by phone** today.\nMost visits are on `Thursday`.\n\n- a booking page\n- reminders\n\n1. week one\n2. week two\n\nSee [the survey](https://example.com/s?a=1&b=2).\n\n<img src=x onerror=alert(1)>\n"
	page, err := ReportPage(Report{Language: "en", From: "Omar", Client: "Nour Salon", Date: "2026-12-12"}, markdown)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		`dir="ltr"`, "<h2>What we found</h2>", "<strong>by phone</strong>", "<code>Thursday</code>",
		"<ul>\n<li>a booking page</li>\n<li>reminders</li>\n</ul>", "<ol>\n<li>week one</li>", "Project map note",
		"the survey (<bdi>https://example.com/s?a=1&amp;b=2</bdi>)", "&lt;img src=x onerror=alert(1)&gt;",
	} {
		if !strings.Contains(page, want) {
			t.Errorf("the report lacks %q", want)
		}
	}
	if strings.Contains(page, "<h2>Report: Nour Salon") {
		t.Error("the report's own title line was kept; the page has its own")
	}
	if strings.Contains(page, "<img") {
		t.Error("the text added a tag")
	}
	arabic, _ := ReportPage(Report{Language: "ar", Client: "صالون نور"}, "نص")
	if !strings.Contains(arabic, `dir="rtl"`) || !strings.Contains(arabic, "تقرير") {
		t.Error("the Arabic report is not right to left")
	}
}

func TestPrintingRunsAHeadlessBrowserAndKeepsOnlyARealPDF(t *testing.T) {
	dir := t.TempDir()
	page := filepath.Join(dir, "quotation.html")
	pdf := filepath.Join(dir, "quotation.pdf")
	if err := os.WriteFile(page, []byte("<p>hi</p>"), 0o644); err != nil {
		t.Fatal(err)
	}
	var args []string
	var opened, profileUsed string
	printer := Printer{
		Find: func() string { return "/usr/bin/chromium" },
		Render: func(_ context.Context, program, profile string, given []string, page string) ([]byte, error) {
			args, opened, profileUsed = given, page, profile
			return []byte("%PDF-1.7 fake"), nil
		},
	}
	if err := printer.Print(page, pdf); err != nil {
		t.Fatal(err)
	}
	if data, err := os.ReadFile(pdf); err != nil || !strings.HasPrefix(string(data), "%PDF-") {
		t.Fatalf("the PDF: %q, %v", data, err)
	}
	for _, want := range []string{"--headless=new", "--blink-settings=scriptEnabled=false", "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0", "--user-data-dir=" + profileUsed} {
		if !slices.Contains(args, want) {
			t.Errorf("the browser was not given %s: %v", want, args)
		}
	}
	if !strings.HasPrefix(opened, "file://") || !strings.HasSuffix(opened, "quotation.html") {
		t.Errorf("the page given was %q", opened)
	}
	if _, err := os.Stat(profileUsed); !os.IsNotExist(err) {
		t.Errorf("the browser's profile was left behind: %v", err)
	}
	if entries, _ := os.ReadDir(dir); len(entries) != 2 {
		t.Errorf("left behind: %v", entries)
	}

	// A browser that writes nothing, or something else, leaves the old PDF alone.
	printer.Render = func(context.Context, string, string, []string, string) ([]byte, error) { return []byte("<html>"), nil }
	if err := printer.Print(page, pdf); err == nil {
		t.Error("a browser that wrote nothing counted as printed")
	}
	if printer.Find = func() string { return "" }; !errors.Is(printer.Print(page, pdf), ErrNoBrowser) {
		t.Error("no browser should say so")
	}
}

// On a computer with Chrome or Edge (or DOYEN_CHROME), the quotation really prints.
func TestARealBrowserPrintsTheQuotation(t *testing.T) {
	if findBrowser() == "" {
		t.Skip("no Chrome or Edge here")
	}
	page, err := QuotationPage(sample())
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	html, pdf := filepath.Join(dir, "quotation.html"), filepath.Join(dir, "quotation.pdf")
	if err := os.WriteFile(html, []byte(page), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := NewPrinter().Print(html, pdf); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(pdf)
	if err != nil || !strings.HasPrefix(string(data), "%PDF-") || len(data) < 2000 {
		t.Fatalf("the PDF: %d bytes, %v", len(data), err)
	}
}
