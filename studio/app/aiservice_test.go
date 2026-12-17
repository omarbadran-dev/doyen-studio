package main

import (
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/secrets"
)

type memoryKeys map[string]string

func (m memoryKeys) Get(name string) (string, error) {
	if v, ok := m[name]; ok {
		return v, nil
	}
	return "", secrets.ErrNotFound
}

func (m memoryKeys) Set(name, value string) error { m[name] = value; return nil }

func (m memoryKeys) Delete(name string) error {
	if _, ok := m[name]; !ok {
		return secrets.ErrNotFound
	}
	delete(m, name)
	return nil
}

func testAI(t *testing.T) (*AIService, memoryKeys) {
	t.Helper()
	t.Setenv("ANTHROPIC_API_KEY", "")
	keys := memoryKeys{}
	return &AIService{home: t.TempDir(), keys: keys, lookPath: func(string) (string, error) { return "", errors.New("not here") }}, keys
}

func TestOnlyARealClaudeAPIKeyIsSaved(t *testing.T) {
	s, keys := testAI(t)
	anthropic := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/models" || r.Header.Get("x-api-key") != "sk-ant-api03-good" {
			w.WriteHeader(http.StatusUnauthorized)
		}
	}))
	defer anthropic.Close()
	s.anthropic = anthropic.URL

	for _, key := range []string{"sk-ant-oat01-a-plan-token", "hello", "sk-ant-api03-wrong"} {
		if err := s.SaveClaudeKey(key); err == nil {
			t.Errorf("%q was saved", key)
		}
	}
	if len(keys) != 0 || s.ClaudeKey() != "" {
		t.Fatalf("something was saved: %v", keys)
	}
	must(t, s.SaveClaudeKey("  sk-ant-api03-good "))
	if keys["claude"] != "sk-ant-api03-good" || s.ClaudeKey() != "saved" {
		t.Errorf("saved %v, %q", keys, s.ClaudeKey())
	}
	must(t, s.RemoveClaudeKey())
	must(t, s.RemoveClaudeKey()) // twice is fine
	if s.ClaudeKey() != "" {
		t.Error("the key is still there")
	}
	t.Setenv("ANTHROPIC_API_KEY", "sk-ant-api03-env")
	if s.ClaudeKey() != "environment" {
		t.Error("the computer's key is not seen")
	}
}

func TestClaudeGetsTheKeyAndNoPlanLogin(t *testing.T) {
	env := claudeEnv([]string{"PATH=x", "ANTHROPIC_API_KEY=old", "anthropic_auth_token=t", "CLAUDE_CODE_OAUTH_TOKEN=plan"}, "sk-ant-new")
	if want := []string{"PATH=x", "ANTHROPIC_API_KEY=sk-ant-new"}; !slices.Equal(env, want) {
		t.Errorf("got %q, want %q", env, want)
	}
}

func TestAddingAModelAddress(t *testing.T) {
	s, keys := testAI(t)
	service := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer k-1" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		fmt.Fprint(w, `{"data":[{"id":"qwen3.5:9b"},{"id":"deepseek"}]}`)
	}))
	defer service.Close()

	if err := s.AddAddress("Mine", service.URL, "wrong"); err == nil {
		t.Error("a key that does not work was saved")
	}
	must(t, s.AddAddress("Mine", service.URL, "k-1"))

	list := s.Connections()
	added := list[len(list)-1]
	if added.Name != "Mine" || !added.Added || !added.Local || len(added.Models) != 2 || !strings.HasSuffix(added.URL, "/v1") {
		t.Fatalf("added: %+v", added)
	}
	if keys[added.ID] != "k-1" {
		t.Errorf("the key was not kept safely: %v", keys)
	}
	// Programs that are not installed say so.
	if codex := list[1]; codex.ID != "codex" || codex.Status != statusNotInstalled {
		t.Errorf("codex: %+v", codex)
	}
	must(t, s.RemoveAddress(added.ID))
	if len(keys) != 0 || len(s.Connections()) != len(aiSpecs) {
		t.Errorf("not removed: %v", keys)
	}
}

// Ollama that runs with nothing pulled is not "not running": it needs a model.
func TestALocalServerWithNoModelSaysSo(t *testing.T) {
	s, _ := testAI(t)
	models := `{"object":"list","data":[]}`
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, models)
	}))
	defer server.Close()
	spec := aiSpec{id: "ollama", name: "Ollama", kind: kindModel, url: server.URL + "/v1"}

	if c := s.describe(spec); c.Status != statusNoModel || !c.Local {
		t.Fatalf("running with no model: %+v", c)
	}
	models = `{"object":"list","data":[{"id":"qwen3:0.6b"}]}`
	if c := s.describe(spec); c.Status != statusReady || len(c.Models) != 1 {
		t.Fatalf("with a model: %+v", c)
	}
	server.Close()
	if c := s.describe(spec); c.Status != statusOffline {
		t.Fatalf("stopped: %+v", c)
	}
}

// Every AI has a profile: its own https site, its prices page where it sells
// plans or usage, and a known way it is paid for.
func TestEveryAIHasAProfile(t *testing.T) {
	paid := []string{paidAPI, paidPlan, paidFree, paidOpen, paidHere}
	for _, spec := range aiSpecs {
		if !strings.HasPrefix(spec.site, "https://") {
			t.Errorf("%s: site %q", spec.id, spec.site)
		}
		if !slices.Contains(paid, spec.paid) {
			t.Errorf("%s: paid %q", spec.id, spec.paid)
		}
		sells := spec.paid == paidAPI || spec.paid == paidPlan || spec.paid == paidFree
		if sells != strings.HasPrefix(spec.pricing, "https://") {
			t.Errorf("%s: pricing %q for paid %q", spec.id, spec.pricing, spec.paid)
		}
	}
}
