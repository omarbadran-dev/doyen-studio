package secrets

import (
	"errors"
	"fmt"
	"testing"
	"time"
)

// It saves, reads and removes an entry of its own in Credential Manager.
func TestSystemStore(t *testing.T) {
	store := System()
	name := fmt.Sprintf("test %d", time.Now().UnixNano())
	t.Cleanup(func() { store.Delete(name) })

	if _, err := store.Get(name); !errors.Is(err, ErrNotFound) {
		t.Fatalf("before saving: %v", err)
	}
	const value = "sk-test-مفتاح"
	if err := store.Set(name, value); err != nil {
		t.Fatal(err)
	}
	if got, err := store.Get(name); err != nil || got != value {
		t.Errorf("got %q, %v", got, err)
	}
	if err := store.Delete(name); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Get(name); !errors.Is(err, ErrNotFound) {
		t.Errorf("after removing: %v", err)
	}
	if err := store.Set(name, ""); err == nil {
		t.Error("an empty key was saved")
	}
}
