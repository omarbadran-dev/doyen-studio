package main

import (
	"bytes"
	"embed"
	"encoding/base64"
	"errors"
	"fmt"
	"html/template"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/documents"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// BannerService puts the words on a picture. The picture model never draws
// words, because it gets Arabic letters wrong; the headline is real text in a
// page, set in the site's own font, and the browser turns the page into a PNG.
type BannerService struct {
	projects *ProjectService
	printer  documents.Printer
	now      func() time.Time
}

func newBannerService(projects *ProjectService) *BannerService {
	return &BannerService{projects: projects, printer: documents.NewPrinter(), now: time.Now}
}

const bannersDir = "banners"

// Banner is one picture with its words.
type Banner struct {
	ID       string `json:"id"`
	Image    string `json:"image"` // a kept picture, under images/
	Headline string `json:"headline"`
	Sub      string `json:"sub"`
	Size     string `json:"size"`  // square, story or wide
	Place    string `json:"place"` // top, middle or bottom
	Ink      string `json:"ink"`   // the words' colour
	Shade    string `json:"shade"` // the colour behind them
	Font     string `json:"font"`
	File     string `json:"file"` // the PNG, once made
}

var bannerSizes = map[string][2]int{"square": {1080, 1080}, "story": {1080, 1920}, "wide": {1200, 628}}

var (
	fontName   = regexp.MustCompile(`^[\p{L}\p{N} -]{0,40}$`)
	keptImage  = regexp.MustCompile(`^images/[a-z0-9][a-z0-9-]*\.(png|jpg|webp)$`)
	bannerName = regexp.MustCompile(`^[0-9]{8}-[0-9]{6}$`)
)

func (b *Banner) check() error {
	b.Headline, b.Sub = strings.TrimSpace(b.Headline), strings.TrimSpace(b.Sub)
	switch {
	case !keptImage.MatchString(b.Image):
		return errors.New(lang.T("اختار صورة من الصور المختارة", "Choose one of the kept pictures"))
	case b.Headline == "" || utf8.RuneCountInString(b.Headline) > 80:
		return errors.New(lang.T("اكتب العنوان (لحد 80 حرف)", "Write the headline (up to 80 characters)"))
	case utf8.RuneCountInString(b.Sub) > 140:
		return errors.New(lang.T("السطر التاني أطول من 140 حرف", "The second line is over 140 characters"))
	case bannerSizes[b.Size] == [2]int{}:
		return fmt.Errorf(lang.F("المقاس %q مش معروف", "Unknown size %q"), b.Size)
	case b.Place != "top" && b.Place != "middle" && b.Place != "bottom":
		return fmt.Errorf(lang.F("المكان %q مش معروف", "Unknown place %q"), b.Place)
	case !hexColour.MatchString(b.Ink) || !hexColour.MatchString(b.Shade):
		return errors.New(lang.T("الألوان لازم تبقى زي #1a2b3c", "Colours look like #1a2b3c"))
	case !fontName.MatchString(b.Font):
		return errors.New(lang.T("اسم الخط فيه حروف مش مسموحة", "The font name has characters that are not allowed"))
	}
	return nil
}

var bannerPage = template.Must(template.New("banner").Parse(`<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<style>
@font-face{font-family:"IBM Plex Sans Arabic";font-weight:400;src:url("{{.Regular}}") format("truetype")}
@font-face{font-family:"IBM Plex Sans Arabic";font-weight:700;src:url("{{.Bold}}") format("truetype")}
html,body{margin:0;width:{{.W}}px;height:{{.H}}px;overflow:hidden}
body{background:{{.Shade}} url("{{.Image}}") center/cover no-repeat;display:flex;flex-direction:column;justify-content:{{.Justify}};font-family:{{.Fonts}}}
.words{padding:{{.Pad}}px;background:linear-gradient({{.Toward}},{{.Shade}}e6,{{.Shade}}00);color:{{.Ink}}}
h1{margin:0;font-size:{{.Big}}px;line-height:1.25;font-weight:700;text-wrap:balance}
p{margin:.4em 0 0;font-size:{{.Small}}px;line-height:1.5;opacity:.92}
</style></head>
<body><div class="words"><h1>{{.Headline}}</h1>{{if .Sub}}<p>{{.Sub}}</p>{{end}}</div></body></html>
`))

// bannerFonts are carried inside Studio, so a banner looks the same on every
// computer, whatever fonts it has. IBM Plex Sans Arabic, SIL Open Font License
// (fonts/OFL-IBMPlexSansArabic.txt).
//
//go:embed fonts/IBMPlexSansArabic-Regular.ttf fonts/IBMPlexSansArabic-Bold.ttf
var bannerFonts embed.FS

func fontURL(name string) string {
	data, err := bannerFonts.ReadFile("fonts/" + name)
	if err != nil {
		return ""
	}
	return "data:font/ttf;base64," + base64.StdEncoding.EncodeToString(data)
}

// page writes the banner as a page, the picture inside it, so the page and
// its PNG need nothing else.
func (s *BannerService) page(dir string, b Banner) ([]byte, error) {
	data, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(b.Image)))
	if err != nil || imageExt(data) == "" {
		return nil, errors.New(lang.T("الصورة دي مش موجودة", "That picture is not there"))
	}
	wh := bannerSizes[b.Size]
	short := min(wh[0], wh[1])
	justify := map[string]string{"top": "flex-start", "middle": "center", "bottom": "flex-end"}[b.Place]
	toward := map[string]string{"top": "to bottom", "middle": "to top", "bottom": "to top"}[b.Place]
	fonts := `"IBM Plex Sans Arabic", "Cairo", "Noto Sans Arabic", "Segoe UI", sans-serif`
	if b.Font != "" {
		fonts = `"` + b.Font + `", ` + fonts
	}
	var out bytes.Buffer
	err = bannerPage.Execute(&out, map[string]any{
		"W": wh[0], "H": wh[1], "Pad": short / 14, "Big": short / 11, "Small": short / 28,
		"Image":    template.URL(dataURL(data)),
		"Justify":  template.CSS(justify),
		"Toward":   template.CSS(toward),
		"Fonts":    template.CSS(fonts),
		"Ink":      template.CSS(b.Ink),
		"Shade":    template.CSS(b.Shade),
		"Regular":  template.URL(fontURL("IBMPlexSansArabic-Regular.ttf")),
		"Bold":     template.URL(fontURL("IBMPlexSansArabic-Bold.ttf")),
		"Headline": b.Headline,
		"Sub":      b.Sub,
	})
	return out.Bytes(), err
}

// Preview is the banner's page, to show on the card as it will be made.
func (s *BannerService) Preview(b Banner) (string, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return "", errNoProject
	}
	if err := b.check(); err != nil {
		return "", err
	}
	page, err := s.page(dir, b)
	return string(page), err
}

// Make writes the banner's page and its PNG under banners/, and keeps the
// banner in banners/banners.json so it can be changed and made again.
func (s *BannerService) Make(b Banner) ([]Banner, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return nil, errNoProject
	}
	if err := b.check(); err != nil {
		return nil, err
	}
	if b.ID == "" {
		b.ID = s.now().UTC().Format("20060102-150405")
	} else if !bannerName.MatchString(b.ID) {
		return nil, errors.New(lang.T("البانر ده مش معروف", "Unknown banner"))
	}
	page, err := s.page(dir, b)
	if err != nil {
		return nil, err
	}
	folder := filepath.Join(dir, bannersDir)
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return nil, err
	}
	pagePath := filepath.Join(folder, b.ID+".html")
	if err := putFile(pagePath, page); err != nil {
		return nil, err
	}
	wh := bannerSizes[b.Size]
	switch err := s.printer.Picture(pagePath, filepath.Join(folder, b.ID+".png"), wh[0], wh[1]); {
	case errors.Is(err, documents.ErrNoBrowser):
		return nil, errors.New(lang.T("محتاج Chrome أو Edge عشان أعمل الصورة. الصفحة اتكتبت في فولدر banners وتقدر تفتحها.", "Making the PNG needs Chrome or Edge. The page is in the banners folder and can be opened."))
	case err != nil:
		return nil, err
	}
	b.File = bannersDir + "/" + b.ID + ".png"

	list, err := s.list(dir)
	if err != nil {
		return nil, err
	}
	replaced := false
	for i := range list {
		if list[i].ID == b.ID {
			list[i], replaced = b, true
		}
	}
	if !replaced {
		list = append(list, b)
	}
	if err := jsonfile.Write(filepath.Join(folder, "banners.json"), list); err != nil {
		return nil, err
	}
	return list, nil
}

// Banners lists the banners made for the project.
func (s *BannerService) Banners() ([]Banner, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return nil, errNoProject
	}
	return s.list(dir)
}

func (s *BannerService) list(dir string) ([]Banner, error) {
	var list []Banner
	if err := jsonfile.Read(filepath.Join(dir, bannersDir, "banners.json"), &list); err != nil {
		return nil, err
	}
	return list, nil
}
