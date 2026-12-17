package router

import "testing"

const (
	haiku  = "claude-haiku-5-5"
	sonnet = "claude-sonnet-5-5"
	opus   = "claude-opus-5-5"
	fable  = "claude-fable-5-2"
)

// wants checks a change: to is "" when there should be none.
func wants(t *testing.T, step string, got *Change, to, why string) {
	t.Helper()
	switch {
	case to == "" && got != nil:
		t.Errorf("%s: switched to %s (%s), want no switch", step, got.To, got.Why)
	case to != "" && (got == nil || got.To != to || got.Why != why):
		t.Errorf("%s: got %+v, want %s (%s)", step, got, to, why)
	}
}

func TestByMessage(t *testing.T) {
	r := New(Claude, false)
	if r.Model() != sonnet || !r.Auto() {
		t.Fatalf("starts on %s", r.Model())
	}
	wants(t, "an everyday job", r.ForMessage("add a contact form"), "", "")
	wants(t, "a small job", r.ForMessage("fix the typo on the home page"), haiku, SmallJob)
	wants(t, "a small job in Arabic", r.ForMessage("ترجم صفحة الأسعار"), "", "")
	wants(t, "back to normal", r.ForMessage("add a gallery"), sonnet, EverydayJob)
	wants(t, "security", r.ForMessage("راجع أمان صفحة الدخول"), opus, HardJob)
}

func TestTwoFailsMoveUp(t *testing.T) {
	r := New(Claude, false)
	wants(t, "first fail", r.Checked(false), "", "")
	wants(t, "second fail", r.Checked(false), opus, TwoFails)
	wants(t, "stays up", r.ForMessage("fix the typo"), "", "")
	wants(t, "two more", r.Checked(false), "", "")
	wants(t, "the top is off", r.Checked(false), "", "")
	wants(t, "a pass comes back down", r.Checked(true), sonnet, Passed)

	r = New(Claude, true)
	r.Checked(false)
	r.Checked(false)
	r.Checked(false)
	wants(t, "with the top on", r.Checked(false), fable, TwoFails)
}

func TestPin(t *testing.T) {
	r := New(Claude, false)
	wants(t, "pin", r.Pin(opus), opus, YouChose)
	wants(t, "a small job", r.ForMessage("fix the typo"), "", "")
	r.Checked(false)
	wants(t, "fails do not move a pinned model", r.Checked(false), "", "")
	if r.Auto() {
		t.Error("still says it is choosing")
	}
	wants(t, "unpin", r.Unpin(), sonnet, AutoAgain)
}
