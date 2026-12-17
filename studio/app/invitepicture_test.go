package main

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"image/png"
	"strings"
	"testing"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/team"
	"rsc.io/qr"
)

func TestAnInviteIsReadFromAPictureOfItsCode(t *testing.T) {
	link := team.LinkPrefix + strings.Repeat("eyJob3N0IjoiMTAuMC4wLjUifQ", 6)
	code, err := qr.Encode(link, qr.M)
	if err != nil {
		t.Fatal(err)
	}
	s := &TeamService{}

	// The PNG the team card shows, as the join screen sends it.
	got, err := s.InviteFromPicture("data:image/png;base64," + base64.StdEncoding.EncodeToString(code.PNG()))
	if err != nil || got != link {
		t.Fatalf("from the card's PNG: %q, %v", got, err)
	}

	// A screenshot: the code smaller, off centre on a busy page, saved as JPEG.
	small, err := png.Decode(bytes.NewReader(code.PNG()))
	if err != nil {
		t.Fatal(err)
	}
	page := image.NewRGBA(image.Rect(0, 0, 900, 600))
	draw.Draw(page, page.Bounds(), &image.Uniform{color.RGBA{251, 246, 238, 255}}, image.Point{}, draw.Src)
	for x := 0; x < 900; x += 7 {
		for y := 40; y < 60; y++ {
			page.Set(x, y, color.Black)
		}
	}
	at := image.Pt(380, 90)
	draw.Draw(page, small.Bounds().Add(at), small, image.Point{}, draw.Src)
	var shot bytes.Buffer
	if err := jpeg.Encode(&shot, page, &jpeg.Options{Quality: 80}); err != nil {
		t.Fatal(err)
	}
	if got, err := s.InviteFromPicture(base64.StdEncoding.EncodeToString(shot.Bytes())); err != nil || got != link {
		t.Fatalf("from a screenshot: %q, %v", got, err)
	}

	// A code that is not an invite, a picture with no code, and junk.
	other, _ := qr.Encode("https://example.com", qr.M)
	for name, picture := range map[string]string{
		"another code": base64.StdEncoding.EncodeToString(other.PNG()),
		"no code":      base64.StdEncoding.EncodeToString(shot.Bytes()[:0]),
		"junk":         "not base64!",
	} {
		if got, err := s.InviteFromPicture(picture); err == nil {
			t.Errorf("%s was read as %q", name, got)
		}
	}
	blank := image.NewGray(image.Rect(0, 0, 200, 200))
	var empty bytes.Buffer
	png.Encode(&empty, blank)
	if _, err := s.InviteFromPicture(base64.StdEncoding.EncodeToString(empty.Bytes())); err == nil {
		t.Error("a blank picture gave an invite")
	}
}
