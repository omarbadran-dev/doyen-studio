package main

import (
	"bytes"
	"encoding/base64"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/documents"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

func bannerProject(t *testing.T) (*BannerService, string) {
	t.Helper()
	p, err := project.Create(t.TempDir(), "Nour Salon")
	must(t, err)
	picture, _ := base64.StdEncoding.DecodeString(tinyPNG)
	must(t, os.MkdirAll(filepath.Join(p.Dir, "images"), 0o755))
	must(t, os.WriteFile(filepath.Join(p.Dir, "images", "hero.png"), picture, 0o644))
	return &BannerService{
		projects: &ProjectService{dir: p.Dir},
		printer:  documents.NewPrinter(),
		now:      func() time.Time { return time.Date(2026, 12, 13, 1, 0, 0, 0, time.UTC) },
	}, p.Dir
}

func goodBanner() Banner {
	return Banner{Image: "images/hero.png", Headline: "احجزي موعدك <النهارده>", Sub: "خصم ٢٠٪ أول زيارة", Size: "square", Place: "bottom", Ink: "#ffffff", Shade: "#1a1410", Font: "Cairo"}
}

func TestTheBannerWordsAreTextInThePage(t *testing.T) {
	banners, _ := bannerProject(t)
	for _, bad := range []func(*Banner){
		func(b *Banner) { b.Image = "../secret.png" },
		func(b *Banner) { b.Headline = "" },
		func(b *Banner) { b.Ink = "red;}body{display:none" },
		func(b *Banner) { b.Font = `Cairo"; } h1 {` },
		func(b *Banner) { b.Size = "poster" },
	} {
		b := goodBanner()
		bad(&b)
		if _, err := banners.Preview(b); err == nil {
			t.Fatalf("accepted %+v", b)
		}
	}
	page, err := banners.Preview(goodBanner())
	must(t, err)
	for _, want := range []string{`dir="rtl"`, "احجزي موعدك &lt;النهارده&gt;", "خصم ٢٠٪", "data:image/png;base64,", `"Cairo"`, "width:1080px"} {
		if !strings.Contains(page, want) {
			t.Fatalf("page lacks %q:\n%s", want, page)
		}
	}
}

func TestABrowserMakesTheBannerAtItsSize(t *testing.T) {
	banners, dir := bannerProject(t)
	if banners.printer.Find() == "" {
		t.Skip("no browser on this computer")
	}
	b := goodBanner()
	b.Size = "wide"
	list, err := banners.Make(b)
	must(t, err)
	if len(list) != 1 || list[0].File != "banners/20261213-010000.png" {
		t.Fatalf("list = %+v", list)
	}
	data, err := os.ReadFile(filepath.Join(dir, "banners", "20261213-010000.png"))
	must(t, err)
	picture, err := png.DecodeConfig(bytes.NewReader(data))
	must(t, err)
	if picture.Width != 1200 || picture.Height != 628 {
		t.Fatalf("picture is %dx%d", picture.Width, picture.Height)
	}
	b.ID, b.Headline = list[0].ID, "عنوان جديد"
	list, err = banners.Make(b)
	must(t, err)
	if len(list) != 1 || list[0].Headline != "عنوان جديد" {
		t.Fatalf("remade: %+v", list)
	}
}

func TestTheBannerCarriesItsOwnArabicFont(t *testing.T) {
	banners, dir := bannerProject(t)
	page, err := banners.page(dir, goodBanner())
	must(t, err)
	for _, want := range []string{`font-family:"IBM Plex Sans Arabic";font-weight:400;src:url("data:font/ttf;base64,`, `font-weight:700;src:url("data:font/ttf;base64,`} {
		if !strings.Contains(string(page), want) {
			t.Fatalf("the page does not carry the font: %s", want)
		}
	}
}
