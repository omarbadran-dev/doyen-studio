//go:build !windows

package secrets

import (
	"errors"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

type system struct{}

func (system) Get(string) (string, error) { return "", ErrNotFound }

func (system) Set(string, string) error {
	return errors.New(lang.T(
		"حفظ المفاتيح شغال على ويندوز بس دلوقتي. حط المفتاح في متغير ANTHROPIC_API_KEY قبل ما تفتح Studio.",
		"Saving keys works on Windows only for now. Set ANTHROPIC_API_KEY before starting Studio instead."))
}

func (system) Delete(string) error { return ErrNotFound }
