package main

import (
	"bytes"
	"encoding/base64"
	"errors"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"strings"

	"github.com/makiuchi-d/gozxing"
	"github.com/makiuchi-d/gozxing/qrcode"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/team"
)

// maxInvitePicture keeps a picture of an invite's QR code to a phone photo's size.
const maxInvitePicture = 20 << 20

// InviteFromPicture reads the team invite in a picture of its QR code, such
// as a screenshot or a photo of the owner's screen. picture is the file's
// bytes in base64, as the join screen reads them.
func (s *TeamService) InviteFromPicture(picture string) (string, error) {
	if i := strings.Index(picture, ";base64,"); i >= 0 && strings.HasPrefix(picture, "data:") {
		picture = picture[i+len(";base64,"):]
	}
	if base64.StdEncoding.DecodedLen(len(picture)) > maxInvitePicture {
		return "", errors.New(lang.T("الصورة كبيرة قوي، جرّب لقطة شاشة للكود بس", "The picture is too big; try a screenshot of just the code"))
	}
	data, err := base64.StdEncoding.DecodeString(picture)
	if err != nil {
		return "", errors.New(lang.T("مقدرتش أقرا الصورة دي", "I couldn't read that picture"))
	}
	return inviteInPicture(data)
}

func inviteInPicture(data []byte) (string, error) {
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return "", errors.New(lang.T("مقدرتش أقرا الصورة دي، جرّب PNG أو JPG", "I couldn't read that picture; try a PNG or JPG"))
	}
	bitmap, err := gozxing.NewBinaryBitmapFromImage(img)
	if err != nil {
		return "", errors.New(lang.T("مقدرتش أقرا الصورة دي", "I couldn't read that picture"))
	}
	hints := map[gozxing.DecodeHintType]any{gozxing.DecodeHintType_TRY_HARDER: true}
	result, err := qrcode.NewQRCodeReader().Decode(bitmap, hints)
	if err != nil {
		return "", errors.New(lang.T("ملقتش كود QR واضح في الصورة", "I couldn't find a clear QR code in the picture"))
	}
	link := strings.TrimSpace(result.GetText())
	if !strings.HasPrefix(link, team.LinkPrefix) {
		return "", errors.New(lang.T("الكود ده مش دعوة Doyen", "That code isn't a Doyen invite"))
	}
	return link, nil
}
