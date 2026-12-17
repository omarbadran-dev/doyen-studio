package documents

import (
	"bytes"
	"html"
	"html/template"
	"regexp"
	"strings"
)

// words are the fixed texts of the pages, in the document's own language,
// which may differ from the app's.
var words = map[string]map[string]string{
	"ar": {
		"quotation": "عرض سعر", "report": "تقرير", "to": "إلى", "from": "من", "number": "رقم العرض", "date": "التاريخ",
		"valid": "العرض ساري لحد", "item": "البند", "quantity": "الكمية", "price": "سعر الوحدة", "line": "الإجمالي",
		"subtotal": "المجموع", "tax": "الضريبة", "total": "الإجمالي النهائي", "free": "الشغل ده مجاني، من غير أي مقابل.",
		"note": "ملاحظات",
	},
	"en": {
		"quotation": "Quotation", "report": "Report", "to": "To", "from": "From", "number": "Quotation number", "date": "Date",
		"valid": "Valid until", "item": "Item", "quantity": "Quantity", "price": "Unit price", "line": "Amount",
		"subtotal": "Subtotal", "tax": "Tax", "total": "Total", "free": "This work is free of charge.",
		"note": "Notes",
	},
}

// style is the same for both papers: A4, the reading direction of the language,
// and fonts the computer already has for Arabic and English.
const style = `
@page { size: A4; margin: 18mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #1d1a17; font: 11pt/1.6 "Segoe UI", "Noto Sans Arabic", "Noto Naskh Arabic", "IBM Plex Sans Arabic", Tahoma, Arial, sans-serif; }
header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 14px; border-bottom: 3px solid #c8391a; }
h1 { margin: 0; font-size: 24pt; line-height: 1.2; }
.from { font-size: 13pt; font-weight: 600; }
.facts { margin: 0; display: grid; grid-template-columns: auto auto; gap: 2px 14px; font-size: 10pt; }
.facts dt { color: #6e6359; }
.facts dd { margin: 0; }
.to { margin: 18px 0; }
.to span { color: #6e6359; }
table { width: 100%; border-collapse: collapse; margin-top: 8px; }
th { text-align: start; font-size: 9.5pt; color: #6e6359; font-weight: 600; border-bottom: 1px solid #d3c4ad; padding: 6px 8px; }
td { padding: 8px; border-bottom: 1px solid #e8ddcb; vertical-align: top; }
.n { text-align: end; white-space: nowrap; }
.sums { margin-top: 12px; margin-inline-start: auto; width: 55%; }
.sums div { display: flex; justify-content: space-between; padding: 4px 8px; }
.sums .total { font-size: 13pt; font-weight: 700; border-top: 2px solid #1d1a17; margin-top: 4px; padding-top: 8px; }
.free { margin-top: 16px; padding: 12px 14px; background: #fbe3d9; border-radius: 8px; font-weight: 600; }
.note { margin-top: 22px; white-space: pre-wrap; }
.note p { margin: 0; }
.note h2, article h2 { font-size: 13pt; margin: 18px 0 6px; }
article h3 { font-size: 11.5pt; margin: 14px 0 4px; }
article h4 { font-size: 11pt; margin: 12px 0 4px; }
article p, article li { margin: 0 0 8px; }
article code { font-family: Consolas, "Cascadia Mono", monospace; font-size: 10pt; }
bdi { unicode-bidi: isolate; }
`

var quotationPage = template.Must(template.New("quotation").Parse(`<!doctype html>
<html lang="{{.Language}}" dir="{{.Dir}}">
<head><meta charset="utf-8"><title>{{.W.quotation}} {{.Q.Number}}</title><style>{{.Style}}</style></head>
<body>
<header>
  <div>
    <h1>{{.W.quotation}}</h1>
    {{with .Q.From}}<div class="from">{{.}}</div>{{end}}
  </div>
  <dl class="facts">
    <dt>{{.W.number}}</dt><dd><bdi>{{.Q.Number}}</bdi></dd>
    <dt>{{.W.date}}</dt><dd><bdi>{{.Q.Date}}</bdi></dd>
    {{with .ValidUntil}}<dt>{{$.W.valid}}</dt><dd><bdi>{{.}}</bdi></dd>{{end}}
  </dl>
</header>
<p class="to"><span>{{.W.to}}:</span> <strong>{{.Q.Client}}</strong></p>
<table>
  <thead><tr><th>#</th><th>{{.W.item}}</th><th class="n">{{.W.quantity}}</th>{{if not .Q.Free}}<th class="n">{{.W.price}}</th><th class="n">{{.W.line}}</th>{{end}}</tr></thead>
  <tbody>
  {{range .Rows}}<tr><td>{{.N}}</td><td><bdi>{{.Name}}</bdi></td><td class="n"><bdi>{{.Quantity}}</bdi></td>{{if not $.Q.Free}}<td class="n"><bdi>{{.Price}}</bdi></td><td class="n"><bdi>{{.Line}}</bdi></td>{{end}}</tr>
  {{end}}
  </tbody>
</table>
{{if .Q.Free}}<p class="free">{{.W.free}}</p>{{else}}
<div class="sums">
  {{if .Tax}}<div><span>{{.W.subtotal}}</span><bdi>{{.Subtotal}}</bdi></div>
  <div><span>{{.W.tax}} (<bdi>{{.TaxPercent}}%</bdi>)</span><bdi>{{.Tax}}</bdi></div>{{end}}
  <div class="total"><span>{{.W.total}}</span><bdi>{{.Total}}</bdi></div>
</div>{{end}}
{{with .Q.Note}}<section class="note"><h2>{{$.W.note}}</h2><p dir="auto">{{.}}</p></section>{{end}}
</body>
</html>
`))

type row struct {
	N                           int
	Name, Quantity, Price, Line string
}

// QuotationPage is the quotation as a page, ready to print. Call Check first.
func QuotationPage(q Quotation) (string, error) {
	totals := q.Totals()
	rows := make([]row, len(q.Items))
	for i, item := range q.Items {
		rows[i] = row{i + 1, item.Name, Quantity(item.Quantity), Money(hundredths(item.Price), q.Currency, q.Language), Money(totals.Lines[i], q.Currency, q.Language)}
	}
	money := func(n int64) string { return Money(n, q.Currency, q.Language) }
	tax := ""
	if totals.Tax != 0 || q.TaxPercent != 0 {
		tax = money(totals.Tax)
	}
	var out bytes.Buffer
	err := quotationPage.Execute(&out, map[string]any{
		"Language": q.Language, "Dir": dir(q.Language), "W": words[q.Language], "Style": template.CSS(style),
		"Q": q, "Rows": rows, "ValidUntil": q.ValidUntil(),
		"Subtotal": money(totals.Subtotal), "Tax": tax, "TaxPercent": Quantity(q.TaxPercent), "Total": money(totals.Total),
	})
	return out.String(), err
}

// Report is what the report page says on top of its text.
type Report struct {
	Language string `json:"language"`
	From     string `json:"from"`
	Client   string `json:"client"`
	Date     string `json:"date"`
}

var reportPage = template.Must(template.New("report").Parse(`<!doctype html>
<html lang="{{.Language}}" dir="{{.Dir}}">
<head><meta charset="utf-8"><title>{{.W.report}}: {{.R.Client}}</title><style>{{.Style}}</style></head>
<body>
<header>
  <div>
    <h1>{{.W.report}}</h1>
    {{with .R.From}}<div class="from">{{.}}</div>{{end}}
  </div>
  <dl class="facts">
    <dt>{{.W.to}}</dt><dd>{{.R.Client}}</dd>
    <dt>{{.W.date}}</dt><dd><bdi>{{.R.Date}}</bdi></dd>
  </dl>
</header>
<article>
{{.Body}}
</article>
</body>
</html>
`))

// ReportPage is the report's Markdown as a page, ready to print.
func ReportPage(r Report, markdown string) (string, error) {
	language := r.Language
	if language != "en" {
		language = "ar"
	}
	var out bytes.Buffer
	err := reportPage.Execute(&out, map[string]any{
		"Language": language, "Dir": dir(language), "W": words[language], "Style": template.CSS(style),
		"R": r, "Body": template.HTML(markdownHTML(markdown)),
	})
	return out.String(), err
}

func dir(language string) string {
	if language == "ar" {
		return "rtl"
	}
	return "ltr"
}

var (
	heading  = regexp.MustCompile(`^(#{1,4})\s+(.*)$`)
	bullet   = regexp.MustCompile(`^\s*[-*+]\s+(.*)$`)
	numbered = regexp.MustCompile(`^\s*\d+[.)]\s+(.*)$`)
	strong   = regexp.MustCompile(`\*\*(.+?)\*\*`)
	code     = regexp.MustCompile("`([^`]+)`")
	link     = regexp.MustCompile(`\[([^\]]+)\]\(([^)\s]+)\)`)
	wiki     = regexp.MustCompile(`\[\[(?:[^\]|]*\|)?([^\]]+)\]\]`)
)

// markdownHTML turns the Markdown a report is written in into HTML: headings,
// paragraphs, lists, bold and code. Everything is escaped first, so the text
// cannot add tags; a link keeps its words and shows its address after them, since
// paper cannot be clicked. Obsidian's [[links]] keep only their words. The
// report's own title line is left out, since the page has its own.
func markdownHTML(markdown string) string {
	var out strings.Builder
	var paragraph []string
	list := ""
	flush := func() {
		if len(paragraph) > 0 {
			out.WriteString("<p>" + strings.Join(paragraph, " ") + "</p>\n")
			paragraph = nil
		}
	}
	closeList := func() {
		if list != "" {
			out.WriteString("</" + list + ">\n")
			list = ""
		}
	}
	first := true
	for _, line := range strings.Split(strings.ReplaceAll(markdown, "\r\n", "\n"), "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			flush()
			closeList()
			continue
		}
		if m := heading.FindStringSubmatch(trimmed); m != nil {
			flush()
			closeList()
			if first && len(m[1]) == 1 {
				first = false
				continue
			}
			// The page's title is the only first-level heading: # and ## are both sections.
			level := max(len(m[1]), 2)
			tag := "h" + string(rune('0'+level))
			out.WriteString("<" + tag + ">" + inline(m[2]) + "</" + tag + ">\n")
			first = false
			continue
		}
		first = false
		kind, text := "", ""
		if m := bullet.FindStringSubmatch(line); m != nil {
			kind, text = "ul", m[1]
		} else if m := numbered.FindStringSubmatch(line); m != nil {
			kind, text = "ol", m[1]
		}
		if kind != "" {
			flush()
			if list != kind {
				closeList()
				out.WriteString("<" + kind + ">\n")
				list = kind
			}
			out.WriteString("<li>" + inline(text) + "</li>\n")
			continue
		}
		closeList()
		paragraph = append(paragraph, inline(trimmed))
	}
	flush()
	closeList()
	return out.String()
}

func inline(text string) string {
	text = wiki.ReplaceAllString(text, "$1")
	text = html.EscapeString(text)
	text = code.ReplaceAllString(text, "<code>$1</code>")
	text = strong.ReplaceAllString(text, "<strong>$1</strong>")
	return link.ReplaceAllStringFunc(text, func(found string) string {
		m := link.FindStringSubmatch(found)
		return m[1] + ` (<bdi>` + m[2] + `</bdi>)`
	})
}
