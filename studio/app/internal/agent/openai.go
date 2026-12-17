package agent

import (
	"bufio"
	"bytes"
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// OpenAIOptions is how a chat with an OpenAI-compatible model starts.
type OpenAIOptions struct {
	BaseURL string // as NormalizeURL leaves it
	Key     string // empty for models on this computer
	Model   string
	Dir     string // the project folder, for attached files
	System  string // what the model is told first
	Emit    func(Event)
}

// OpenAI is a chat with a model behind an OpenAI-compatible address: Ollama,
// LM Studio, or any provider the person adds. It answers but does not touch
// files, so attached files are sent along with the message.
type OpenAI struct {
	opts   OpenAIOptions
	client *http.Client

	mu      sync.Mutex
	model   string
	history []chatMessage
	cancel  context.CancelFunc
	replies int
	busy    bool
	closed  bool
}

type chatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

// maxAttached is the biggest file sent along with a message.
const maxAttached = 100 << 10

// StartOpenAI prepares a chat. Nothing is sent until the first message.
func StartOpenAI(o OpenAIOptions) (*OpenAI, error) {
	if o.Model == "" {
		return nil, errors.New(lang.T("اختار موديل الأول", "Choose a model first"))
	}
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.ResponseHeaderTimeout = 5 * time.Minute // a local model can take a while to load
	return &OpenAI{opts: o, model: o.Model, client: &http.Client{Transport: transport}}, nil
}

func (d *OpenAI) Send(m Message) error {
	content, err := d.withFiles(m)
	if err != nil {
		return err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	switch {
	case d.closed:
		return ErrClosed
	case d.busy:
		return ErrBusy
	}
	d.busy = true
	d.replies++
	d.history = append(d.history, chatMessage{"user", content})
	messages := slices.Clone(d.history)
	if d.opts.System != "" {
		messages = slices.Insert(messages, 0, chatMessage{"system", d.opts.System})
	}
	ctx, cancel := context.WithCancel(context.Background())
	d.cancel = cancel
	go d.turn(ctx, fmt.Sprintf("reply-%d", d.replies), d.model, messages)
	return nil
}

func (d *OpenAI) Stop() error {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.busy {
		d.cancel()
	}
	return nil
}

func (d *OpenAI) Reply(string, string) error { return ErrNoQuestion }

func (d *OpenAI) SetModel(model string) error {
	if err := CheckModel(model); err != nil {
		return err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	d.model = model
	return nil
}

func (d *OpenAI) Conversation() string { return "" }

func (d *OpenAI) Close() error {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.closed = true
	if d.cancel != nil {
		d.cancel()
	}
	return nil
}

func (d *OpenAI) turn(ctx context.Context, reply, model string, messages []chatMessage) {
	text, used, err := d.stream(ctx, reply, model, messages)
	d.mu.Lock()
	if text != "" {
		d.history = append(d.history, chatMessage{"assistant", text})
	}
	stopped := ctx.Err() != nil
	d.cancel()
	d.busy = false
	closed := d.closed
	d.mu.Unlock()
	if closed {
		return
	}
	if used != nil {
		d.opts.Emit(Event{Kind: Tokens, Usage: used})
	}
	state := OK
	switch {
	case stopped:
		state = Stopped
	case err != nil:
		state = Failed
		d.opts.Emit(Event{Kind: Problem, Text: err.Error()})
	}
	d.opts.Emit(Event{Kind: Done, Text: state})
}

// stream asks for a reply and shows it as it arrives.
func (d *OpenAI) stream(ctx context.Context, reply, model string, messages []chatMessage) (string, *Usage, error) {
	body := map[string]any{"model": model, "messages": messages, "stream": true, "stream_options": map[string]bool{"include_usage": true}}
	response, err := d.post(ctx, body)
	if err != nil {
		return "", nil, err
	}
	if response.StatusCode == http.StatusBadRequest {
		// Some servers do not know stream_options.
		problem := httpProblem(response)
		if !strings.Contains(problem.Error(), "stream_options") {
			return "", nil, problem
		}
		delete(body, "stream_options")
		if response, err = d.post(ctx, body); err != nil {
			return "", nil, err
		}
	}
	if response.StatusCode != http.StatusOK {
		return "", nil, httpProblem(response)
	}
	defer response.Body.Close()

	var text strings.Builder
	var used *Usage
	lines := bufio.NewScanner(response.Body)
	lines.Buffer(make([]byte, 64<<10), 4<<20)
	for lines.Scan() {
		data, ok := strings.CutPrefix(lines.Text(), "data:")
		if !ok {
			continue
		}
		if data = strings.TrimSpace(data); data == "[DONE]" {
			break
		}
		var chunk struct {
			Choices []struct {
				Delta struct {
					Content          string `json:"content"`
					Reasoning        string `json:"reasoning"`
					ReasoningContent string `json:"reasoning_content"`
				} `json:"delta"`
			} `json:"choices"`
			Usage *struct {
				Prompt     int `json:"prompt_tokens"`
				Completion int `json:"completion_tokens"`
				Details    struct {
					Cached int `json:"cached_tokens"`
				} `json:"prompt_tokens_details"`
			} `json:"usage"`
			Error *struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		if json.Unmarshal([]byte(data), &chunk) != nil {
			continue
		}
		if chunk.Error != nil {
			return text.String(), used, errors.New(chunk.Error.Message)
		}
		for _, choice := range chunk.Choices {
			if thought := cmp.Or(choice.Delta.ReasoningContent, choice.Delta.Reasoning); thought != "" {
				d.opts.Emit(Event{Kind: Thought, ID: reply + "-thought", Text: thought})
			}
			if choice.Delta.Content != "" {
				text.WriteString(choice.Delta.Content)
				d.opts.Emit(Event{Kind: Text, ID: reply, Text: choice.Delta.Content})
			}
		}
		if u := chunk.Usage; u != nil {
			used = &Usage{Input: u.Prompt, Cached: u.Details.Cached, Output: u.Completion}
		}
	}
	return text.String(), used, lines.Err()
}

func (d *OpenAI) post(ctx context.Context, body any) (*http.Response, error) {
	encoded, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, d.opts.BaseURL+"/chat/completions", bytes.NewReader(encoded))
	if err != nil {
		return nil, err
	}
	request.Header.Set("Content-Type", "application/json")
	if d.opts.Key != "" {
		request.Header.Set("Authorization", "Bearer "+d.opts.Key)
	}
	response, err := d.client.Do(request)
	if err != nil {
		return nil, fmt.Errorf(lang.F("مش قادر أوصل للموديل: %w", "Cannot reach the model: %w"), err)
	}
	return response, nil
}

// withFiles puts the attached files' text into the message.
func (d *OpenAI) withFiles(m Message) (string, error) {
	if len(m.Files) == 0 {
		return m.Text, nil
	}
	root, err := os.OpenRoot(d.opts.Dir)
	if err != nil {
		return "", err
	}
	defer root.Close()
	var b strings.Builder
	b.WriteString(m.Text)
	for _, name := range m.Files {
		info, err := root.Stat(name)
		if err != nil {
			return "", fmt.Errorf(lang.F("مش قادر أفتح %s: %w", "Cannot open %s: %w"), name, err)
		}
		var data []byte
		if !info.IsDir() && info.Size() <= maxAttached {
			if data, err = root.ReadFile(name); err != nil {
				return "", err
			}
		}
		if data == nil || !utf8.Valid(data) {
			return "", fmt.Errorf(lang.F("%s مينفعش يتبعت: لازم ملف نص أصغر من 100 كيلو", "%s cannot be sent: it must be a text file under 100 KB"), name)
		}
		fmt.Fprintf(&b, "\n\nFile %s:\n```\n%s\n```", name, data)
	}
	return b.String(), nil
}

// ListModels asks an address what models it has. It is also how Test checks it.
func ListModels(ctx context.Context, baseURL, key string) ([]Model, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, baseURL+"/models", nil)
	if err != nil {
		return nil, err
	}
	if key != "" {
		request.Header.Set("Authorization", "Bearer "+key)
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return nil, fmt.Errorf(lang.F("مش قادر أوصل للعنوان ده: %w", "Cannot reach that address: %w"), err)
	}
	if response.StatusCode != http.StatusOK {
		return nil, httpProblem(response)
	}
	defer response.Body.Close()
	var list struct {
		Data []struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 4<<20)).Decode(&list); err != nil {
		return nil, errors.New(lang.T("العنوان ده مش بيرد زي خدمة موديلات", "That address does not answer like a model service"))
	}
	models := make([]Model, 0, len(list.Data))
	for _, m := range list.Data {
		models = append(models, Model{ID: m.ID, Label: m.ID})
	}
	return models, nil
}

// httpProblem reads what a server said went wrong, and closes the response.
func httpProblem(response *http.Response) error {
	defer response.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(response.Body, 4<<10))
	var parsed struct {
		Error json.RawMessage `json:"error"`
	}
	json.Unmarshal(body, &parsed)
	var nested struct {
		Message string `json:"message"`
	}
	var plain string
	json.Unmarshal(parsed.Error, &nested)
	json.Unmarshal(parsed.Error, &plain)
	switch {
	case response.StatusCode == http.StatusUnauthorized || response.StatusCode == http.StatusForbidden:
		return errors.New(lang.T("المفتاح مش مقبول", "The key was not accepted"))
	case cmp.Or(nested.Message, plain) != "":
		return errors.New(cmp.Or(nested.Message, plain))
	}
	return errors.New(response.Status)
}

// NormalizeURL turns what the person typed into the base address of an
// OpenAI-compatible service. A key is only sent without encryption to this
// computer or the home network.
func NormalizeURL(typed string, hasKey bool) (string, error) {
	typed = strings.TrimSpace(typed)
	if !strings.Contains(typed, "://") {
		typed = "http://" + typed
	}
	u, err := url.Parse(typed)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" || u.User != nil {
		return "", errors.New(lang.T("العنوان ده مش صح", "That is not a web address"))
	}
	if u.Scheme == "http" && hasKey && !isLocalHost(u.Hostname()) {
		return "", errors.New(lang.T("عشان المفتاح يتبعت بأمان لازم العنوان يبدأ بـ https", "To keep the key safe, the address must start with https"))
	}
	path := strings.TrimSuffix(strings.TrimSuffix(u.Path, "/"), "/chat/completions")
	if path == "" {
		path = "/v1"
	}
	u.Path, u.RawPath, u.RawQuery, u.Fragment = path, "", "", ""
	return u.String(), nil
}

// isLocalHost reports whether a host is this computer or on the home network.
func isLocalHost(host string) bool {
	if host == "localhost" || strings.HasSuffix(host, ".localhost") || strings.HasSuffix(host, ".local") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && (ip.IsLoopback() || ip.IsPrivate())
}
