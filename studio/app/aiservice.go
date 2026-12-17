package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/router"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/secrets"
)

// The ways Studio talks to an AI. The rules behind them are in
// docs/design/studio-system-design.md, "What each provider allows".
const (
	kindClaude = "claude" // Claude Code, with the person's API key
	kindCodex  = "codex"  // Codex's app server, with their ChatGPT plan
	kindACP    = "acp"    // the Agent Client Protocol
	kindModel  = "model"  // an OpenAI-compatible address: it answers, but cannot touch files
)

// aiSpec is an AI Studio knows. Each program is the provider's own, run as it is.
type aiSpec struct {
	id, name, kind string
	program        string
	args           []string
	url            string // for a model server on this computer
	tool           string // the terminal tool for it
	// For its profile page: its own site, its own prices page, and how it is
	// paid for. Prices change, so Studio links to them instead of copying them.
	site, pricing, paid string
}

// How an AI is paid for.
const (
	paidAPI  = "api"  // pay as you go, with your own API key
	paidPlan = "plan" // included in a plan you pay for
	paidFree = "free" // free to start, more with a paid plan
	paidOpen = "open" // free and open source; it runs the models you choose
	paidHere = "here" // free, and runs on this computer
)

var aiSpecs = []aiSpec{
	{id: "claude", name: "Claude", kind: kindClaude, program: "claude", tool: "claude",
		site: "https://claude.com", pricing: "https://platform.claude.com/docs/en/about-claude/pricing", paid: paidAPI},
	{id: "codex", name: "Codex", kind: kindCodex, program: "codex", tool: "codex",
		site: "https://developers.openai.com/codex", pricing: "https://developers.openai.com/codex/pricing", paid: paidPlan},
	{id: "antigravity", name: "Antigravity", kind: kindACP, program: "agy", args: []string{"acp"}, tool: "antigravity",
		site: "https://antigravity.google", pricing: "https://antigravity.google/pricing", paid: paidFree},
	{id: "copilot", name: "GitHub Copilot", kind: kindACP, program: "copilot", args: []string{"--acp", "--stdio"}, tool: "copilot",
		site: "https://github.com/features/copilot", pricing: "https://docs.github.com/en/copilot/get-started/plans", paid: paidFree},
	{id: "opencode", name: "OpenCode", kind: kindACP, program: "opencode", args: []string{"acp"}, tool: "opencode",
		site: "https://opencode.ai", paid: paidOpen},
	{id: "ollama", name: "Ollama", kind: kindModel, url: "http://localhost:11434/v1",
		site: "https://ollama.com", paid: paidHere},
	{id: "lmstudio", name: "LM Studio", kind: kindModel, url: "http://localhost:1234/v1",
		site: "https://lmstudio.ai", paid: paidHere},
}

// Whether an AI can be used now.
const (
	statusReady        = "ready"
	statusNoKey        = "no-key"
	statusNotInstalled = "not-installed"
	statusOffline      = "offline"  // its model server is not running
	statusNoModel      = "no-model" // its model server runs, but has no model yet
)

// Connection is an AI as the interface shows it.
type Connection struct {
	ID     string        `json:"id"`
	Name   string        `json:"name"`
	Kind   string        `json:"kind"`
	Status string        `json:"status"`
	Models []agent.Model `json:"models"`
	Router bool          `json:"router"` // Studio can pick the model for each message
	Local  bool          `json:"local"`  // runs on this computer, so nothing leaves it
	URL    string        `json:"url"`    // for a model address
	Added  bool          `json:"added"`  // added by the person, so it can be removed

	Site    string `json:"site"`    // its own site
	Pricing string `json:"pricing"` // its own prices page, if it has one
	Paid    string `json:"paid"`    // how it is paid for: api, plan, free, open or here
}

// AIService knows which AIs there are and how each one starts.
type AIService struct {
	home      string // Studio's own folder, for the model addresses the person adds
	keys      secrets.Store
	lookPath  func(string) (string, error)
	anthropic string      // Anthropic's API; tests point it elsewhere
	ponytail  func() bool // whether the person turned Ponytail on

	mu sync.Mutex // guards the saved addresses
}

func newAIService(home string) *AIService {
	return &AIService{home: home, keys: secrets.System(), lookPath: exec.LookPath, anthropic: "https://api.anthropic.com"}
}

// Connections lists every AI and whether it is ready.
func (s *AIService) Connections() []Connection {
	list := make([]Connection, len(aiSpecs))
	var wait sync.WaitGroup
	for i, spec := range aiSpecs {
		// All at once: asking a model server that is not there takes a moment.
		wait.Add(1)
		go func() {
			defer wait.Done()
			list[i] = s.describe(spec)
		}()
	}
	wait.Wait()
	for _, e := range s.addresses() {
		list = append(list, e.connection())
	}
	return list
}

// connection describes the AI with this id.
func (s *AIService) connection(id string) (Connection, error) {
	if i := slices.IndexFunc(aiSpecs, func(spec aiSpec) bool { return spec.id == id }); i >= 0 {
		return s.describe(aiSpecs[i]), nil
	}
	if e, ok := s.address(id); ok {
		return e.connection(), nil
	}
	return Connection{}, errUnknownAI()
}

func errUnknownAI() error {
	return errors.New(lang.T("الاتصال ده مش موجود", "That AI connection does not exist"))
}

func (s *AIService) describe(spec aiSpec) Connection {
	c := Connection{ID: spec.id, Name: spec.name, Kind: spec.kind, Status: statusReady, Models: []agent.Model{}, URL: spec.url,
		Site: spec.site, Pricing: spec.pricing, Paid: spec.paid}
	if spec.kind == kindModel {
		c.Local, c.Status = true, statusOffline
		ctx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		if models, err := agent.ListModels(ctx, spec.url, ""); err == nil {
			c.Status, c.Models = statusNoModel, models
			if len(models) > 0 {
				c.Status = statusReady
			}
		}
		return c
	}
	if _, err := s.lookPath(spec.program); err != nil {
		c.Status = statusNotInstalled
	}
	if spec.kind == kindClaude {
		c.Router, c.Models = true, claudeModels()
		if key, _ := s.claudeKey(); key == "" && c.Status == statusReady {
			c.Status = statusNoKey
		}
	}
	return c
}

func claudeModels() []agent.Model {
	names := [...]string{"Haiku 5.5", "Sonnet 5.5", "Opus 5.5", "Fable 5.2"}
	list := make([]agent.Model, len(names))
	for i, name := range names {
		list[i] = agent.Model{ID: router.Claude[i], Label: "Claude " + name}
	}
	return list
}

// ClaudeKey says where the Claude API key comes from: "saved" in Studio,
// "environment" when the computer sets ANTHROPIC_API_KEY, or "" for none. The
// key itself never goes back to the interface.
func (s *AIService) ClaudeKey() string {
	_, from := s.claudeKey()
	return from
}

func (s *AIService) claudeKey() (key, from string) {
	if saved, err := s.keys.Get("claude"); err == nil && saved != "" {
		return saved, "saved"
	}
	if set := os.Getenv("ANTHROPIC_API_KEY"); set != "" {
		return set, "environment"
	}
	return "", ""
}

// SaveClaudeKey checks an API key with Anthropic, then saves it in the
// computer's password store.
func (s *AIService) SaveClaudeKey(key string) error {
	key = strings.TrimSpace(key)
	switch {
	case strings.HasPrefix(key, "sk-ant-oat"):
		return errors.New(lang.T("ده كود اشتراك Claude مش مفتاح API. اشتراكك بيشتغل في الترمنال.", "That is a Claude plan token, not an API key. Your plan works in the terminal."))
	case !strings.HasPrefix(key, "sk-ant-"):
		return errors.New(lang.T("مفتاح Claude API بيبدأ بـ sk-ant-", "A Claude API key starts with sk-ant-"))
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, s.anthropic+"/v1/models", nil)
	if err != nil {
		return err
	}
	request.Header.Set("x-api-key", key)
	request.Header.Set("anthropic-version", "2023-06-01")
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return fmt.Errorf(lang.F("مش قادر أوصل لـ Anthropic: %w", "Cannot reach Anthropic: %w"), err)
	}
	response.Body.Close()
	switch {
	case response.StatusCode == http.StatusUnauthorized:
		return errors.New(lang.T("المفتاح مش مقبول", "Anthropic did not accept the key"))
	case response.StatusCode >= 300:
		return fmt.Errorf(lang.F("رد Anthropic: %s", "Anthropic answered: %s"), response.Status)
	}
	return s.keys.Set("claude", key)
}

// RemoveClaudeKey forgets the saved key.
func (s *AIService) RemoveClaudeKey() error {
	if err := s.keys.Delete("claude"); err != nil && !errors.Is(err, secrets.ErrNotFound) {
		return err
	}
	return nil
}

// claudeEnv is Claude Code's environment with the API key, and nothing that
// would make it use a plan's login instead.
func claudeEnv(environ []string, key string) []string {
	env := slices.DeleteFunc(environ, func(v string) bool {
		name, _, _ := strings.Cut(v, "=")
		switch strings.ToUpper(name) {
		case "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN":
			return true
		}
		return false
	})
	return append(env, "ANTHROPIC_API_KEY="+key)
}

// doyenPlugin is the folder of the Doyen skills if they are installed with npm.
func doyenPlugin(lookPath func(string) (string, error)) []string {
	path, err := lookPath("doyen-check")
	if err != nil {
		return nil
	}
	// npm puts the package beside the command on Windows; elsewhere the
	// command is a link into it.
	folders := []string{filepath.Join(filepath.Dir(path), "node_modules", "doyen-studio")}
	if real, err := filepath.EvalSymlinks(path); err == nil {
		folders = append(folders, filepath.Dir(filepath.Dir(real)))
	}
	for _, folder := range folders {
		if _, err := os.Stat(filepath.Join(folder, ".claude-plugin", "plugin.json")); err == nil {
			return []string{folder}
		}
	}
	return nil
}

// modelInstructions is what a model behind an address is told.
const modelInstructions = "You are a senior web engineer helping inside Doyen Studio. You cannot read or change files or run commands: you only see what the person sends. Answer in the person's language, plainly and briefly."

// open starts the AI with this id in dir. model "" leaves the choice to it.
func (s *AIService) open(ctx context.Context, id, model, dir string, emit func(agent.Event)) (agent.Driver, error) {
	if e, ok := s.address(id); ok {
		key, err := s.keys.Get(id)
		if err != nil && !errors.Is(err, secrets.ErrNotFound) {
			return nil, err
		}
		return openModel(ctx, e.URL, key, model, dir, emit)
	}
	i := slices.IndexFunc(aiSpecs, func(spec aiSpec) bool { return spec.id == id })
	if i < 0 {
		return nil, errUnknownAI()
	}
	spec := aiSpecs[i]
	if spec.kind == kindModel {
		return openModel(ctx, spec.url, "", model, dir, emit)
	}
	program, err := s.lookPath(spec.program)
	if err != nil {
		return nil, notInstalled(spec.name)
	}
	env := sessionEnv(os.Environ())

	switch spec.kind {
	case kindClaude:
		key, _ := s.claudeKey()
		if key == "" {
			return nil, errNoKey()
		}
		options := agent.ClaudeOptions{Program: program, Dir: dir, Env: claudeEnv(env, key), Model: model, Emit: emit}
		if err := s.addSkills(ctx, &options); err != nil {
			return nil, err
		}
		claude, err := agent.StartClaude(ctx, options)
		if err != nil {
			return nil, err
		}
		return claude, nil
	case kindCodex:
		codex, err := agent.StartCodex(ctx, agent.CodexOptions{Program: program, Dir: dir, Env: env, Model: model, Version: version, Emit: emit})
		if err != nil {
			return nil, err
		}
		account, err := codex.Account(ctx)
		if err == nil && !account.SignedIn {
			err = agent.ErrSignIn
		}
		if err != nil {
			codex.Close()
			return nil, err
		}
		return codex, nil
	}
	acp, err := agent.StartACP(ctx, agent.ACPOptions{Name: spec.name, Program: program, Args: spec.args, Dir: dir, Env: env, Version: version, Emit: emit})
	if err != nil {
		return nil, err
	}
	return acp, nil
}

func openModel(ctx context.Context, address, key, model, dir string, emit func(agent.Event)) (agent.Driver, error) {
	if model == "" {
		models, err := agent.ListModels(ctx, address, key)
		if err != nil {
			return nil, err
		}
		if len(models) == 0 {
			return nil, errors.New(lang.T("مفيش موديلات هناك", "There are no models there"))
		}
		model = models[0].ID
	}
	chat, err := agent.StartOpenAI(agent.OpenAIOptions{BaseURL: address, Key: key, Model: model, Dir: dir, System: modelInstructions, Emit: emit})
	if err != nil {
		return nil, err
	}
	return chat, nil
}

func notInstalled(name string) error {
	return fmt.Errorf(lang.F("%s مش متسطب على الجهاز ده", "%s is not installed on this computer"), name)
}

func errNoKey() error {
	return errors.New(lang.T("ضيف مفتاح Claude API من الإعدادات الأول", "Add your Claude API key in Settings first"))
}

// SignInCodex opens OpenAI's "Sign in with ChatGPT" page and waits for the
// person to finish there. Codex keeps the login; Studio never sees it.
func (s *AIService) SignInCodex() error {
	program, err := s.lookPath("codex")
	if err != nil {
		return notInstalled("Codex")
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	codex, err := agent.StartCodex(ctx, agent.CodexOptions{Program: program, Dir: home, Env: sessionEnv(os.Environ()), Version: version, Emit: func(agent.Event) {}})
	if err != nil {
		return err
	}
	defer codex.Close()
	page, wait, err := codex.SignIn(ctx)
	if err != nil {
		return err
	}
	if err := application.Get().Browser.OpenURL(page); err != nil {
		return err
	}
	return wait(ctx)
}

// address is a model service the person added: any OpenAI-compatible one.
type address struct {
	ID     string   `json:"id"`
	Name   string   `json:"name"`
	URL    string   `json:"url"`
	Models []string `json:"models"`
}

func (a address) connection() Connection {
	c := Connection{ID: a.ID, Name: a.Name, Kind: kindModel, Status: statusReady, URL: a.URL, Added: true, Models: make([]agent.Model, len(a.Models))}
	for i, m := range a.Models {
		c.Models[i] = agent.Model{ID: m, Label: m}
	}
	if u, err := url.Parse(a.URL); err == nil {
		host := u.Hostname()
		c.Local = host == "localhost" || host == "127.0.0.1" || host == "::1"
	}
	return c
}

func (s *AIService) file() string { return filepath.Join(s.home, "connections.json") }

func (s *AIService) addresses() []address {
	s.mu.Lock()
	defer s.mu.Unlock()
	var list []address
	if err := jsonfile.Read(s.file(), &list); err != nil {
		return nil
	}
	return list
}

func (s *AIService) address(id string) (address, bool) {
	list := s.addresses()
	i := slices.IndexFunc(list, func(a address) bool { return a.ID == id })
	if i < 0 {
		return address{}, false
	}
	return list[i], true
}

// TestAddress asks a model address what models it has, before it is added.
func (s *AIService) TestAddress(typed, key string) ([]agent.Model, error) {
	key = strings.TrimSpace(key)
	base, err := agent.NormalizeURL(typed, key != "")
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	models, err := agent.ListModels(ctx, base, key)
	if err != nil {
		return nil, err
	}
	if len(models) == 0 {
		return nil, errors.New(lang.T("مفيش موديلات هناك", "There are no models there"))
	}
	return models, nil
}

// AddAddress saves a model address that answers. Its key goes in the
// computer's password store.
func (s *AIService) AddAddress(name, typed, key string) error {
	key = strings.TrimSpace(key)
	models, err := s.TestAddress(typed, key)
	if err != nil {
		return err
	}
	base, err := agent.NormalizeURL(typed, key != "")
	if err != nil {
		return err
	}
	added := address{ID: fmt.Sprintf("address-%d", time.Now().UnixNano()), Name: strings.TrimSpace(name), URL: base}
	if added.Name == "" {
		u, _ := url.Parse(base)
		added.Name = u.Host
	}
	for _, m := range models {
		added.Models = append(added.Models, m.ID)
	}
	if key != "" {
		if err := s.keys.Set(added.ID, key); err != nil {
			return err
		}
	}
	list := s.addresses()
	s.mu.Lock()
	defer s.mu.Unlock()
	return jsonfile.Write(s.file(), append(list, added))
}

// RemoveAddress forgets a model address and its key.
func (s *AIService) RemoveAddress(id string) error {
	list := s.addresses()
	if !slices.ContainsFunc(list, func(a address) bool { return a.ID == id }) {
		return errUnknownAI()
	}
	if err := s.keys.Delete(id); err != nil && !errors.Is(err, secrets.ErrNotFound) {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return jsonfile.Write(s.file(), slices.DeleteFunc(list, func(a address) bool { return a.ID == id }))
}
