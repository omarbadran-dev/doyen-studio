// Package secrets keeps API keys in the computer's own password store, so they
// are never written into Studio's files.
package secrets

import "errors"

// ErrNotFound means nothing is saved under that name.
var ErrNotFound = errors.New("no key saved")

// Store keeps secrets by name.
type Store interface {
	Get(name string) (string, error)
	Set(name, value string) error
	Delete(name string) error
}

// System is the computer's own store: Credential Manager on Windows.
func System() Store { return system{} }

// prefix marks Studio's entries in the store.
const prefix = "Doyen Studio: "
