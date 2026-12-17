// Package documents writes the papers a client receives, the report and the
// quotation, as pages in Arabic or English, then prints them to PDF with a
// browser already on the computer. Money is counted here, in whole piasters
// or cents, never left to a page.
package documents

import (
	"errors"
	"fmt"
	"math"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// Item is one line of a quotation.
type Item struct {
	Name     string  `json:"name"`
	Quantity float64 `json:"quantity"`
	Price    float64 `json:"price"` // for one, in the quotation's currency
}

// Quotation is what documents/quotation.json holds.
type Quotation struct {
	Language   string  `json:"language"` // "ar" or "en"
	From       string  `json:"from"`     // who sends it: a person or a studio
	Client     string  `json:"client"`
	Number     string  `json:"number"`
	Date       string  `json:"date"` // YYYY-MM-DD
	ValidDays  int     `json:"validDays"`
	Currency   string  `json:"currency"`
	Items      []Item  `json:"items"`
	TaxPercent float64 `json:"taxPercent"`
	Free       bool    `json:"free"` // the work is given for free: no prices, no payment
	Note       string  `json:"note"`
}

// Totals are the quotation's sums, in hundredths of the currency.
type Totals struct {
	Lines    []int64 `json:"lines"`
	Subtotal int64   `json:"subtotal"`
	Tax      int64   `json:"tax"`
	Total    int64   `json:"total"`
}

// Currencies are the ones a quotation can be written in, each with two decimals.
var Currencies = []string{"EGP", "USD", "EUR", "SAR", "AED", "KWD", "QAR", "GBP"}

var currencyNames = map[string]string{
	"EGP": "جنيه", "USD": "دولار", "EUR": "يورو", "SAR": "ريال", "AED": "درهم", "KWD": "دينار", "QAR": "ريال قطري", "GBP": "جنيه إسترليني",
}

// The largest amount a line may reach, so sums never overflow: a trillion.
const maxAmount = 1e12

// NewQuotation is a first quotation for a client, dated today.
func NewQuotation(client string, now time.Time) Quotation {
	language := "ar"
	if lang.English() {
		language = "en"
	}
	return Quotation{
		Language:  language,
		Client:    client,
		Number:    "Q-" + now.Format("2006") + "-001",
		Date:      now.Format(time.DateOnly),
		ValidDays: 14,
		Currency:  "EGP",
		Items:     []Item{},
	}
}

// Check says what is wrong with a quotation, in words for the person.
func (q Quotation) Check() error {
	if q.Language != "ar" && q.Language != "en" {
		return errors.New(lang.T("لغة العرض لازم تبقى عربي أو إنجليزي", "The quotation's language must be Arabic or English"))
	}
	if strings.TrimSpace(q.Client) == "" {
		return errors.New(lang.T("اكتب اسم العميل", "Write the client's name"))
	}
	if _, err := time.Parse(time.DateOnly, q.Date); err != nil {
		return errors.New(lang.T("التاريخ لازم يبقى زي 2026-12-31", "The date must look like 2026-12-31"))
	}
	if q.ValidDays < 0 || q.ValidDays > 365 {
		return errors.New(lang.T("مدة العرض من 0 لـ 365 يوم", "The quotation is valid for 0 to 365 days"))
	}
	if !slices.Contains(Currencies, q.Currency) {
		return fmt.Errorf(lang.F("العملة %q مش من اللي بنكتب بيها", "%q is not one of the currencies a quotation can use"), q.Currency)
	}
	if !finite(q.TaxPercent) || q.TaxPercent < 0 || q.TaxPercent > 100 {
		return errors.New(lang.T("الضريبة من 0 لـ 100%", "Tax is between 0 and 100%"))
	}
	if len(q.Items) == 0 {
		return errors.New(lang.T("ضيف بند واحد على الأقل", "Add at least one item"))
	}
	for i, item := range q.Items {
		switch {
		case strings.TrimSpace(item.Name) == "":
			return fmt.Errorf(lang.F("البند %d محتاج اسم", "Item %d needs a name"), i+1)
		case !finite(item.Quantity) || item.Quantity <= 0 || item.Quantity > maxAmount:
			return fmt.Errorf(lang.F("كمية البند %d لازم تبقى أكبر من صفر", "Item %d needs a quantity above zero"), i+1)
		case !finite(item.Price) || item.Price < 0 || item.Price > maxAmount || item.Quantity*item.Price > maxAmount:
			return fmt.Errorf(lang.F("سعر البند %d مش مظبوط", "Item %d has a price that is not right"), i+1)
		}
	}
	return nil
}

func finite(n float64) bool { return !math.IsNaN(n) && !math.IsInf(n, 0) }

// Totals counts the quotation. Each line is rounded to the hundredth once, and
// the sums add those rounded lines, so the page adds up the way a reader checks it.
// Free work counts as nothing.
func (q Quotation) Totals() Totals {
	t := Totals{Lines: make([]int64, len(q.Items))}
	if q.Free {
		return t
	}
	for i, item := range q.Items {
		// The unit price is rounded to the hundredth first: that is the price on the page.
		t.Lines[i] = int64(math.Round(item.Quantity * float64(hundredths(item.Price))))
		t.Subtotal += t.Lines[i]
	}
	t.Tax = int64(math.Round(float64(t.Subtotal) * q.TaxPercent / 100))
	t.Total = t.Subtotal + t.Tax
	return t
}

func hundredths(amount float64) int64 { return int64(math.Round(amount * 100)) }

// ValidUntil is the last day the quotation holds, or "" when it has no limit.
func (q Quotation) ValidUntil() string {
	date, err := time.Parse(time.DateOnly, q.Date)
	if err != nil || q.ValidDays == 0 {
		return ""
	}
	return date.AddDate(0, 0, q.ValidDays).Format(time.DateOnly)
}

// Money writes an amount in hundredths with its currency: "EGP 12,500.00" in
// English, "12,500.00 جنيه" in Arabic. Digits stay Latin in both, as on invoices.
func Money(amount int64, currency, language string) string {
	sign := ""
	if amount < 0 {
		sign, amount = "-", -amount
	}
	whole := strconv.FormatInt(amount/100, 10)
	for i := len(whole) - 3; i > 0; i -= 3 {
		whole = whole[:i] + "," + whole[i:]
	}
	number := fmt.Sprintf("%s%s.%02d", sign, whole, amount%100)
	if language == "ar" {
		if name, ok := currencyNames[currency]; ok {
			return number + " " + name
		}
	}
	return currency + " " + number
}

// Quantity writes a quantity without needless decimals: 3, 1.5, 0.25.
func Quantity(n float64) string {
	return strconv.FormatFloat(math.Round(n*100)/100, 'f', -1, 64)
}
