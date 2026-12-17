package main

import (
	"errors"
	"log"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/settings"
)

// SettingsService keeps what the user chose on the Settings screen.
type SettingsService struct {
	home string

	mu      sync.Mutex
	current settings.Settings
}

// newSettingsService loads the saved settings and applies the language.
func newSettingsService(home string) *SettingsService {
	current, err := settings.Load(home)
	if err != nil {
		log.Printf("settings: %v; using the defaults", err)
	}
	lang.Set(current.Language)
	return &SettingsService{home: home, current: current}
}

// Get returns the settings.
func (s *SettingsService) Get() settings.Settings {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.current
}

// Save keeps new settings and returns them as they were kept.
func (s *SettingsService) Save(next settings.Settings) (settings.Settings, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	next = settings.Fix(next)
	if err := settings.Save(s.home, next); err != nil {
		return s.current, err
	}
	s.current = next
	lang.Set(next.Language)
	return next, nil
}

// LookPrompt is the message that asks the chat's AI to draw the assistant.
func (s *SettingsService) LookPrompt(description string) (string, error) {
	description = strings.TrimSpace(description)
	if description == "" || utf8.RuneCountInString(description) > 300 {
		return "", errors.New(lang.T("اوصف المساعد في جملة أو اتنين (لحد 300 حرف)", "Describe the assistant in a sentence or two (up to 300 characters)"))
	}
	return settings.LookPrompt(description, s.Get().Language == "ar"), nil
}

// ReadLook takes the drawing out of the AI's reply, to show before keeping it.
func (s *SettingsService) ReadLook(reply string) (settings.Look, error) {
	look, err := settings.ReadLook(reply)
	if err != nil {
		return look, errors.New(lang.T("ملقتش رسمة سليمة في رد الـ AI. اطلب منه تاني.", "No usable drawing in the AI's reply. Ask it again."))
	}
	return look, nil
}
