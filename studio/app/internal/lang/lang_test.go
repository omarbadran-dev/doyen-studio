package lang

import (
	"errors"
	"fmt"
	"testing"
)

func TestArabicKeepsPathsInTheirOwnOrder(t *testing.T) {
	Set("ar")
	defer Set("ar")
	cause := errors.New("open /tmp/a.txt: denied")
	err := fmt.Errorf(F("مش قادر أكتب %s: %w", "Cannot write %s: %w"), "docs/report.md", cause)
	if want := "مش قادر أكتب ⁨docs/report.md⁩: ⁨open /tmp/a.txt: denied⁩"; err.Error() != want {
		t.Fatalf("got %q", err.Error())
	}
	if !errors.Is(err, cause) {
		t.Fatal("the cause must still be wrapped")
	}
	if got := F("الضريبة من 0 لـ 100%", "x"); got != "الضريبة من 0 لـ 100%" {
		t.Fatalf("a bare percent sign changed: %q", got)
	}
	if got := fmt.Sprintf(F("البند %3d و%q", ""), 2, "a"); got != "البند ⁨  2⁩ و⁨\"a\"⁩" {
		t.Fatalf("got %q", got)
	}
	Set("en")
	if got := F("مش قادر %s", "Cannot %s"); got != "Cannot %s" {
		t.Fatalf("English must be left as written: %q", got)
	}
}
