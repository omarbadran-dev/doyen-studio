package main

import (
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/documents"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// DocumentService writes the client's papers, the report and the quotation, into
// the project's documents folder: the page, then its PDF.
type DocumentService struct {
	projects *ProjectService
	printer  documents.Printer
	now      func() time.Time
	reveal   func(path string) error // shows a file in the system's file manager
	open     func(page string) error // opens a page in the person's own browser
}

func newDocumentService(projects *ProjectService) *DocumentService {
	return &DocumentService{projects: projects, printer: documents.NewPrinter(), now: time.Now, reveal: func(path string) error {
		return application.Get().Env.OpenFileManager(path, true)
	}, open: func(page string) error {
		return application.Get().Browser.OpenURL(page)
	}}
}

const (
	quotationData = "documents/quotation.json"
	reportText    = "documents/report.md"
)

// QuotationView is the quotation with its sums, as the screen shows it.
type QuotationView struct {
	Quotation  documents.Quotation `json:"quotation"`
	Totals     documents.Totals    `json:"totals"`
	Saved      bool                `json:"saved"` // documents/quotation.json exists
	PDF        bool                `json:"pdf"`   // documents/quotation.pdf exists
	Currencies []string            `json:"currencies"`
}

// Made says what making a paper wrote. When no browser could print, the page
// is still written and Problem says how to get the PDF.
type Made struct {
	Page    string `json:"page"` // relative to the project
	PDF     string `json:"pdf"`  // relative to the project; empty when not printed
	Problem string `json:"problem"`
}

func (s *DocumentService) dir() (string, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return "", errNoProject
	}
	return dir, nil
}

func exists(dir, name string) bool {
	_, err := os.Stat(filepath.Join(dir, filepath.FromSlash(name)))
	return err == nil
}

// Quotation is the saved quotation, or a first one for this client.
func (s *DocumentService) Quotation() (QuotationView, error) {
	dir, err := s.dir()
	if err != nil {
		return QuotationView{}, err
	}
	p, err := project.Open(dir)
	if err != nil {
		return QuotationView{}, err
	}
	q := documents.NewQuotation(p.Name, s.now())
	if err := jsonfile.Read(filepath.Join(dir, quotationData), &q); err != nil {
		return QuotationView{}, fmt.Errorf(lang.F("ملف %s فيه غلطة: %w", "%s has an error: %w"), quotationData, err)
	}
	saved := exists(dir, quotationData)
	if q.Items == nil {
		q.Items = []documents.Item{}
	}
	return s.view(dir, q, saved), nil
}

func (s *DocumentService) view(dir string, q documents.Quotation, saved bool) QuotationView {
	return QuotationView{Quotation: q, Totals: q.Totals(), Saved: saved, PDF: exists(dir, "documents/quotation.pdf"), Currencies: documents.Currencies}
}

// SaveQuotation checks the quotation and keeps it in documents/quotation.json.
func (s *DocumentService) SaveQuotation(q documents.Quotation) (QuotationView, error) {
	dir, err := s.dir()
	if err != nil {
		return QuotationView{}, err
	}
	if err := q.Check(); err != nil {
		return QuotationView{}, err
	}
	if err := jsonfile.Write(filepath.Join(dir, quotationData), q); err != nil {
		return QuotationView{}, fmt.Errorf(lang.F("مش قادر أحفظ العرض: %w", "Cannot save the quotation: %w"), err)
	}
	return s.view(dir, q, true), nil
}

// MakeQuotation writes the saved quotation as a page and prints it to PDF.
func (s *DocumentService) MakeQuotation() (Made, error) {
	view, err := s.Quotation()
	if err != nil {
		return Made{}, err
	}
	if !view.Saved {
		return Made{}, errors.New(lang.T("احفظ العرض الأول", "Save the quotation first"))
	}
	if err := view.Quotation.Check(); err != nil {
		return Made{}, err
	}
	page, err := documents.QuotationPage(view.Quotation)
	if err != nil {
		return Made{}, err
	}
	return s.make(page, "quotation")
}

// ReportView says whether the report's text is there yet.
type ReportView struct {
	Text   string `json:"text"`   // where the report is written, relative to the project
	Exists bool   `json:"exists"` // the text is there
	PDF    bool   `json:"pdf"`
}

// Report says where the report's text is and whether it was printed.
func (s *DocumentService) Report() (ReportView, error) {
	dir, err := s.dir()
	if err != nil {
		return ReportView{}, err
	}
	return ReportView{Text: reportText, Exists: exists(dir, reportText), PDF: exists(dir, "documents/report.pdf")}, nil
}

// StartReport writes the report's first headings, in the given language, if
// the report has no text yet. A report that is there is never changed.
func (s *DocumentService) StartReport(language string) (ReportView, error) {
	dir, err := s.dir()
	if err != nil {
		return ReportView{}, err
	}
	p, err := project.Open(dir)
	if err != nil {
		return ReportView{}, err
	}
	text := "# Report: " + p.Name + "\n\n## What we found\n\n\n## Where we would start\n\n\n## What it would take\n\n"
	if language != "en" {
		text = "# تقرير: " + p.Name + "\n\n## لقينا إيه\n\n\n## هنبدأ منين\n\n\n## محتاجين إيه\n\n"
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return ReportView{}, err
	}
	defer root.Close()
	if err := root.MkdirAll("documents", 0o755); err != nil {
		return ReportView{}, err
	}
	file, err := root.OpenFile(reportText, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err == nil {
		_, err = file.WriteString(text)
		if closeErr := file.Close(); err == nil {
			err = closeErr
		}
	}
	if err != nil && !errors.Is(err, fs.ErrExist) {
		return ReportView{}, fmt.Errorf(lang.F("مش قادر أكتب %s: %w", "Cannot write %s: %w"), reportText, err)
	}
	return s.Report()
}

// MakeReport writes the report's text as a page and prints it to PDF.
func (s *DocumentService) MakeReport(language, from string) (Made, error) {
	dir, err := s.dir()
	if err != nil {
		return Made{}, err
	}
	p, err := project.Open(dir)
	if err != nil {
		return Made{}, err
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return Made{}, err
	}
	text, err := root.ReadFile(reportText)
	root.Close()
	if errors.Is(err, fs.ErrNotExist) {
		return Made{}, fmt.Errorf(lang.F("التقرير لسه مش مكتوب: اكتبه في %s", "The report is not written yet: write it in %s"), reportText)
	}
	if err != nil {
		return Made{}, err
	}
	page, err := documents.ReportPage(documents.Report{Language: language, From: from, Client: p.Name, Date: s.now().Format(time.DateOnly)}, string(text))
	if err != nil {
		return Made{}, err
	}
	return s.make(page, "report")
}

// make writes documents/<name>.html, then prints documents/<name>.pdf.
func (s *DocumentService) make(page, name string) (Made, error) {
	dir, err := s.dir()
	if err != nil {
		return Made{}, err
	}
	made := Made{Page: "documents/" + name + ".html"}
	folder := filepath.Join(dir, "documents")
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return Made{}, err
	}
	pagePath := filepath.Join(folder, name+".html")
	if err := os.WriteFile(pagePath, []byte(page), 0o644); err != nil {
		return Made{}, fmt.Errorf(lang.F("مش قادر أكتب الصفحة: %w", "Cannot write the page: %w"), err)
	}
	switch err := s.printer.Print(pagePath, filepath.Join(folder, name+".pdf")); {
	case err == nil:
		made.PDF = "documents/" + name + ".pdf"
	case errors.Is(err, documents.ErrNoBrowser):
		made.Problem = documents.NoBrowserHint(runtime.GOOS)
	default:
		made.Problem = err.Error()
	}
	return made, nil
}

// Show opens the file manager at a paper in the documents folder.
func (s *DocumentService) Show(name string) error {
	dir, err := s.dir()
	if err != nil {
		return err
	}
	if name != "report.pdf" && name != "quotation.pdf" && name != "report.html" && name != "quotation.html" {
		return errors.New(lang.T("الملف ده مش من أوراق العميل", "That is not one of the client's papers"))
	}
	return s.reveal(filepath.Join(dir, "documents", name))
}

// Open opens one of the client's pages in the person's own browser, to print
// it there when Studio found no browser that prints by itself.
func (s *DocumentService) Open(name string) error {
	dir, err := s.dir()
	if err != nil {
		return err
	}
	if name != "report.html" && name != "quotation.html" {
		return errors.New(lang.T("الملف ده مش من أوراق العميل", "That is not one of the client's papers"))
	}
	path, err := filepath.Abs(filepath.Join(dir, "documents", name))
	if err != nil {
		return err
	}
	page := url.URL{Scheme: "file", Path: filepath.ToSlash(path)}
	if runtime.GOOS == "windows" {
		page.Path = "/" + page.Path // file:///C:/...
	}
	return s.open(page.String())
}
