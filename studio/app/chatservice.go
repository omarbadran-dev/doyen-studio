package main

import (
	"context"
	"errors"
	"fmt"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/progress"
	"log"
	"os"
	"os/exec"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/agent"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/checks"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/plan"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/router"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/usage"
)

// Chat states.
const (
	chatConnecting = "connecting"
	chatReady      = "ready"
	chatWorking    = "working"
	chatWaiting    = "waiting" // for the person to answer a question
	chatFailed     = "failed"  // could not connect
	chatClosed     = "closed"  // the AI's program ended
)

// Studio's own events, besides the AI's.
const (
	eventSwitch = "switch" // the model changed
	eventCheck  = "check"  // the work was checked
)

// maxHistory is how much of a chat's history is kept.
const maxHistory = 3000

// Chat is one conversation as the interface shows it.
type Chat struct {
	ID         string        `json:"id"`
	AI         string        `json:"ai"` // the connection's id
	Name       string        `json:"name"`
	Title      string        `json:"title"` // the first message, shortened
	State      string        `json:"state"`
	Problem    string        `json:"problem"` // why it failed to connect
	NeedSignIn bool          `json:"needSignIn"`
	Model      string        `json:"model"`
	Models     []agent.Model `json:"models"` // to choose from; empty when the AI chooses
	CanRoute   bool          `json:"canRoute"`
	Auto       bool          `json:"auto"` // Studio picks the model for each message
	ChatOnly   bool          `json:"chatOnly"`
	Checking   bool          `json:"checking"`
	AutoCheck  bool          `json:"autoCheck"` // checks after each part, as the person agreed
	Tokens     int           `json:"tokens"`
	Branch     string        `json:"branch,omitempty"` // its own Git branch, when it has a worktree
	Folder     string        `json:"folder,omitempty"` // that worktree's folder
}

// ChatEntry is one thing in a chat's history.
type ChatEntry struct {
	Seq    int            `json:"seq"`
	Event  agent.Event    `json:"event"`
	Files  []string       `json:"files,omitempty"`  // sent with a message
	Switch *router.Change `json:"switch,omitempty"` // with a "switch" event
	Check  *checks.Report `json:"check,omitempty"`  // with a "check" event
}

// ChatEvent is news of one chat.
type ChatEvent struct {
	Chat  string    `json:"chat"`
	Entry ChatEntry `json:"entry"`
}

// ChatHistory is a chat so far.
type ChatHistory struct {
	Entries []ChatEntry `json:"entries"`
	Seq     int         `json:"seq"` // later news has bigger numbers
}

// ProjectUsage is how many tokens the open project has used, and its limit.
type ProjectUsage struct {
	Tokens int `json:"tokens"`
	Budget int `json:"budget"` // 0 means no limit
}

type conversation struct {
	Chat
	dir     string // the folder of the project it works on
	work    string // where the AI works: dir, or the chat's own worktree
	driver  agent.Driver
	router  *router.Router // nil when the AI chooses its model
	entries []ChatEntry
	seq     int
	used    agent.Usage // in the current turn
	asks    map[string]bool
	closed  bool
	agreed  string // the check the person agreed to run after each part
	first   string // a message to send once the AI is ready, for a task
}

// connector is what chats need from AIService. Tests replace it.
type connector interface {
	connection(id string) (Connection, error)
	open(ctx context.Context, id, model, dir string, emit func(agent.Event)) (agent.Driver, error)
}

// ChatService runs the chats: Studio's own screen on each AI. A chat works in
// the folder of the project that was open when it started.
//
// Only what the person types or approves goes to an AI. Studio never writes
// messages of its own.
type ChatService struct {
	projects  *ProjectService
	home      string // Studio's own folder, where the plans' limits are kept
	ai        connector
	terminals *TerminalService
	emit      func(event string, data any)
	lookPath  func(string) (string, error)

	mu    sync.Mutex
	chats []*conversation
	count map[string]int // chats started with each AI, for their names
}

func newChatService(projects *ProjectService, ai connector, terminals *TerminalService) *ChatService {
	return &ChatService{projects: projects, ai: ai, terminals: terminals, lookPath: exec.LookPath, emit: func(string, any) {}}
}

func errNoChat() error {
	return errors.New(lang.T("المحادثة دي اتقفلت", "That chat is closed"))
}

// Chats lists the chats of the open project, oldest first.
func (s *ChatService) Chats() []Chat {
	dir := s.projects.openDir()
	s.mu.Lock()
	defer s.mu.Unlock()
	list := []Chat{}
	for _, c := range s.chats {
		if c.dir == dir {
			list = append(list, c.Chat)
		}
	}
	return list
}

// Start opens a chat with an AI in the open project. model "" or "auto" leaves
// the choice to Studio, or to the AI.
func (s *ChatService) Start(ai, model string) (Chat, error) {
	return s.start(ai, model, nil)
}

// start opens a chat. place, when given, is where another chat worked: this one carries on there.
func (s *ChatService) start(ai, model string, place *workPlace) (Chat, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return Chat{}, errNoProject
	}
	connection, err := s.ai.connection(ai)
	if err != nil {
		return Chat{}, err
	}
	switch connection.Status {
	case statusNotInstalled:
		return Chat{}, notInstalled(connection.Name)
	case statusNoKey:
		return Chat{}, errNoKey()
	case statusOffline:
		return Chat{}, fmt.Errorf(lang.F("%s مش شغال. افتحه الأول وبعدين جرّب تاني", "%s is not running. Start it, then try again"), connection.Name)
	}
	if model == "auto" {
		model = ""
	}
	c := &conversation{dir: dir, asks: map[string]bool{}, Chat: Chat{
		AI: ai, Name: connection.Name, State: chatConnecting, Model: model,
		Models: connection.Models, CanRoute: connection.Router, ChatOnly: connection.Kind == kindModel,
	}}
	switch {
	case connection.Router:
		c.router = router.New(router.Claude, false)
		if model != "" {
			c.router.Pin(model)
		}
		c.Model, c.Auto = c.router.Model(), c.router.Auto()
	case model == "" && connection.Kind == kindModel && len(connection.Models) > 0:
		c.Model = connection.Models[0].ID
	}

	s.mu.Lock()
	if s.count == nil {
		s.count = map[string]int{}
	}
	s.count[ai]++
	c.ID = fmt.Sprintf("chat-%s-%d", ai, s.count[ai])
	if n := s.count[ai]; n > 1 {
		c.Name = fmt.Sprintf("%s %d", connection.Name, n)
	}
	shared := !c.ChatOnly && slices.ContainsFunc(s.chats, func(other *conversation) bool {
		return other.dir == dir && !other.ChatOnly
	})
	s.mu.Unlock()

	// Another chat already works in the project's folder: this one gets its own.
	c.work = dir
	var problem error
	if place != nil {
		// It carries on another chat's work, in that chat's folder and on its branch.
		c.work, c.Folder, c.Branch = place.work, place.folder, place.branch
	} else if shared && s.home != "" && canBranch(dir) {
		folder, branch, err := addWorktree(s.home, dir, c.ID, time.Now())
		if err == nil {
			c.work, c.Folder, c.Branch = folder, folder, branch
		}
		problem = err
	}
	if problem != nil {
		c.add(ChatEntry{Event: agent.Event{Kind: agent.Notice, Text: lang.T(
			"معرفتش أعمل للمحادثة دي فرع لوحدها، فهتشتغل في فولدر المشروع مع المحادثة التانية: ",
			"I could not give this chat a branch of its own, so it works in the project's folder with the other chat: ") + problem.Error()}})
	}

	s.mu.Lock()
	s.chats = append(s.chats, c)
	started, model := c.Chat, c.Model
	s.mu.Unlock()
	s.changed()
	go s.connect(c, ai, model)
	return started, nil
}

func (s *ChatService) connect(c *conversation, ai, model string) {
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	driver, err := s.ai.open(ctx, ai, model, c.work, func(e agent.Event) { s.receive(c, e) })
	// Codex says what models the account has once it is running.
	var models []agent.Model
	if lister, ok := driver.(interface {
		Models(context.Context) ([]agent.Model, error)
	}); ok && err == nil {
		models, _ = lister.Models(ctx)
	}
	// And how much of the plan is used; it tells again as that changes.
	if limited, ok := driver.(interface {
		Limits(context.Context) (agent.Limits, error)
	}); ok && err == nil {
		limited.Limits(ctx)
	}

	s.mu.Lock()
	if c.closed {
		s.mu.Unlock()
		if err == nil {
			driver.Close()
		}
		return
	}
	first := ""
	if err != nil {
		c.State, c.Problem, c.NeedSignIn = chatFailed, err.Error(), errors.Is(err, agent.ErrSignIn)
	} else {
		c.State, c.driver = chatReady, driver
		if len(models) > 0 {
			c.Models = models
		}
		first, c.first = c.first, ""
	}
	s.mu.Unlock()
	s.changed()
	if first != "" {
		if err := s.Send(c.ID, first, nil); err != nil {
			s.mu.Lock()
			entry := c.add(ChatEntry{Event: agent.Event{Kind: agent.Notice, Text: err.Error()}})
			s.mu.Unlock()
			s.tell(c.ID, entry)
		}
	}
}

// receive takes an event from a chat's AI.
func (s *ChatService) receive(c *conversation, e agent.Event) {
	s.mu.Lock()
	if c.closed {
		s.mu.Unlock()
		return
	}
	changed := true
	switch e.Kind {
	case agent.Tokens:
		if e.Usage != nil {
			c.used = *e.Usage
			c.Tokens += usage.Run{Input: e.Usage.Input, Cached: e.Usage.Cached, Output: e.Usage.Output}.Counted()
		}
	case agent.Question:
		c.asks[e.ID] = true
		c.State = chatWaiting
	case agent.Answer:
		delete(c.asks, e.ID)
		if len(c.asks) == 0 && c.State == chatWaiting {
			c.State = chatWorking
		}
	case agent.Done:
		clear(c.asks)
		c.State = chatReady
		c.record(e.Text)
		if c.AutoCheck && !c.Checking {
			go s.check(c.ID, true)
		}
	case agent.Ended:
		clear(c.asks)
		c.State = chatClosed
	default:
		changed = false
	}
	entry := c.add(ChatEntry{Event: e})
	s.mu.Unlock()
	s.tell(c.ID, entry)
	if changed {
		s.changed()
	}
}

// record notes what the turn used. The caller holds the lock.
func (c *conversation) record(result string) {
	run := usage.Run{
		At: time.Now().UTC().Truncate(time.Second), Connection: c.AI, Model: c.Model, Result: result,
		Input: c.used.Input, Cached: c.used.Cached, Output: c.used.Output, Cost: c.used.Cost,
	}
	c.used = agent.Usage{}
	if run.Input+run.Output == 0 {
		return
	}
	if _, err := usage.Add(c.dir, run); err != nil {
		log.Printf("usage: %v", err)
	}
}

// add puts an entry in the history, joining the pieces of a reply. It returns
// the entry as it arrived, which is what the windows are told. The caller holds
// the lock.
func (c *conversation) add(e ChatEntry) ChatEntry {
	c.seq++
	e.Seq = c.seq
	switch e.Event.Kind {
	case agent.Text, agent.Thought:
		if n := len(c.entries); n > 0 && c.entries[n-1].Event.Kind == e.Event.Kind && c.entries[n-1].Event.ID == e.Event.ID {
			c.entries[n-1].Event.Text += e.Event.Text
			c.entries[n-1].Seq = e.Seq
			return e
		}
	case agent.Action:
		// The same action again: it moved on, so show it where it was.
		for i := len(c.entries) - 1; i >= 0; i-- {
			if old := c.entries[i].Event; old.Kind == agent.Action && old.ID == e.Event.ID {
				c.entries[i] = e
				return e
			}
		}
	}
	c.entries = append(c.entries, e)
	if len(c.entries) > maxHistory {
		c.entries = slices.Clone(c.entries[len(c.entries)-maxHistory:])
	}
	return e
}

// StartTask starts a chat on one of the open project's tasks. On a team, a
// task runs only on the AI of the computer it belongs to, with that
// person's own account: nobody's request runs on someone else's AI.
func (s *ChatService) StartTask(ai, model string, number int) (Chat, error) {
	report, err := s.projects.Progress()
	if err != nil {
		return Chat{}, err
	}
	i := slices.IndexFunc(report.Items, func(item progress.Item) bool { return item.Number == number && number > 0 })
	if i < 0 {
		return Chat{}, errors.New(lang.T("المهمة دي مش في قايمة المشروع", "This task is not on the project's list"))
	}
	item := report.Items[i]
	if !item.Mine {
		return Chat{}, fmt.Errorf(lang.F("المهمة دي لـ«%s»، وبتتعمل على جهاز «%s» بالـ AI اللي عليه", "This task is %s's: it runs on %s's computer, with their own AI"), item.Person, item.Person)
	}
	chat, err := s.Start(ai, model)
	if err != nil {
		return Chat{}, err
	}
	prompt := fmt.Sprintf(lang.T("اشتغل على المهمة #%d: %s", "Work on task #%d: %s"), item.Number, item.Title)
	s.mu.Lock()
	c := s.find(chat.ID)
	ready := c != nil && c.State == chatReady
	if c != nil && !ready {
		c.first = prompt // sent once the AI is ready
	}
	s.mu.Unlock()
	if ready {
		return chat, s.Send(chat.ID, prompt, nil)
	}
	return chat, nil
}

// Send sends the person's message. Files are paths inside the project.
func (s *ChatService) Send(id, text string, files []string) error {
	text = strings.TrimSpace(text)
	if text == "" && len(files) == 0 {
		return nil
	}
	s.mu.Lock()
	c := s.find(id)
	if err := canSend(c, files); err != nil {
		s.mu.Unlock()
		return err
	}
	var news []ChatEntry
	var change *router.Change
	if c.router != nil {
		if change = c.router.ForMessage(text); change != nil {
			c.Model = change.To
			news = append(news, c.add(ChatEntry{Event: agent.Event{Kind: eventSwitch}, Switch: change}))
		}
	}
	news = append(news, c.add(ChatEntry{Event: agent.Event{Kind: agent.You, Text: text}, Files: files}))
	c.State = chatWorking
	if c.Title == "" {
		c.Title = shorten(text)
	}
	driver := c.driver
	s.mu.Unlock()
	s.tell(id, news...)
	s.changed()

	var err error
	if change != nil {
		err = driver.SetModel(change.To)
	}
	if err == nil {
		err = driver.Send(agent.Message{Text: text, Files: files})
	}
	if err != nil {
		s.receive(c, agent.Event{Kind: agent.Problem, Text: err.Error()})
		s.receive(c, agent.Event{Kind: agent.Done, Text: agent.Failed})
	}
	return nil
}

// canSend says why a message cannot be sent now, if it cannot.
func canSend(c *conversation, files []string) error {
	switch {
	case c == nil:
		return errNoChat()
	case c.State == chatWorking || c.State == chatWaiting:
		return agent.ErrBusy
	case c.State == chatConnecting:
		return errors.New(lang.T("لسه بيتصل، ثانية واحدة", "Still connecting, one moment"))
	case c.State != chatReady:
		return agent.ErrClosed
	}
	if err := insideProject(c.dir, files); err != nil {
		return err
	}
	limit, used, err := budget(c.dir)
	if err != nil || limit == 0 || used < limit {
		return err
	}
	return fmt.Errorf(lang.F("المشروع خلّص ميزانية التوكنز (%d من %d). زوّدها من لوحة المشروع عشان تكمّل", "This project has used its token budget (%d of %d). Raise it in the project panel to go on"), used, limit)
}

// insideProject checks that every attached file is a file in the project.
func insideProject(dir string, files []string) error {
	if len(files) == 0 {
		return nil
	}
	if len(files) > 10 {
		return errors.New(lang.T("آخرك عشر ملفات في الرسالة", "A message can carry ten files at most"))
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return err
	}
	defer root.Close()
	for _, f := range files {
		if info, err := root.Stat(f); err != nil || info.IsDir() {
			return fmt.Errorf(lang.F("مفيش ملف اسمه %s في المشروع", "There is no file called %s in the project"), f)
		}
	}
	return nil
}

// Stop asks the AI to stop what it is doing.
func (s *ChatService) Stop(id string) error {
	driver, err := s.driver(id)
	if err != nil {
		return err
	}
	return driver.Stop()
}

// Reply answers a question: "yes", "always" or "no".
func (s *ChatService) Reply(id, question, choice string) error {
	driver, err := s.driver(id)
	if err != nil {
		return err
	}
	return driver.Reply(question, choice)
}

// SetModel picks the model for the next messages; "auto" lets Studio choose.
func (s *ChatService) SetModel(id, model string) error {
	if model != "auto" {
		if err := agent.CheckModel(model); err != nil {
			return err
		}
	}
	s.mu.Lock()
	c := s.find(id)
	if c == nil {
		s.mu.Unlock()
		return errNoChat()
	}
	var change *router.Change
	switch {
	case c.router != nil && model == "auto":
		change = c.router.Unpin()
		c.Auto, c.Model = true, c.router.Model()
	case c.router != nil:
		change = c.router.Pin(model)
		c.Auto, c.Model = false, model
	case model != "auto" && model != c.Model:
		change = &router.Change{At: time.Now(), From: c.Model, To: model, Why: router.YouChose}
		c.Model = model
	}
	var news []ChatEntry
	if change != nil {
		news = append(news, c.add(ChatEntry{Event: agent.Event{Kind: eventSwitch}, Switch: change}))
	}
	driver := c.driver
	s.mu.Unlock()
	s.tell(id, news...)
	s.changed()
	if driver != nil && change != nil {
		return driver.SetModel(change.To)
	}
	return nil
}

// CheckPlan is what Check would run, to show the person before running it.
func (s *ChatService) CheckPlan(id string) (checks.Plan, error) {
	s.mu.Lock()
	c := s.find(id)
	s.mu.Unlock()
	if c == nil {
		return checks.Plan{}, errNoChat()
	}
	return checks.Find(c.work, s.lookPath), nil
}

// planKey is what the person sees of a check, to tell when it changes.
func planKey(plan checks.Plan) string {
	commands := []string{plan.Folder}
	for _, step := range plan.Steps {
		commands = append(commands, step.Command)
	}
	return strings.Join(commands, "\n")
}

// CheckEachPart turns on or off checking after each part the AI finishes. It
// runs only what the person was shown: if the check changes, it stops.
func (s *ChatService) CheckEachPart(id string, on bool) error {
	s.mu.Lock()
	c := s.find(id)
	if c == nil {
		s.mu.Unlock()
		return errNoChat()
	}
	dir := c.work
	s.mu.Unlock()
	agreed := ""
	if on {
		plan := checks.Find(dir, s.lookPath)
		if len(plan.Steps) == 0 {
			return errors.New(lang.T("مفيش حاجة تتفحص لسه", "There is nothing to check yet"))
		}
		agreed = planKey(plan)
	}
	s.mu.Lock()
	c.AutoCheck, c.agreed = on, agreed
	s.mu.Unlock()
	s.changed()
	return nil
}

// Check runs the project's own checks on the work. When Studio chooses the
// model, two failures in a row move it up a level.
func (s *ChatService) Check(id string) error { return s.check(id, false) }

func (s *ChatService) check(id string, auto bool) error {
	s.mu.Lock()
	c := s.find(id)
	switch {
	case c == nil:
		s.mu.Unlock()
		return errNoChat()
	case c.Checking:
		s.mu.Unlock()
		return nil
	case c.State == chatWorking || c.State == chatWaiting:
		s.mu.Unlock()
		return errors.New(lang.T("استنى لما يخلص الأول", "Wait for it to finish first"))
	}
	plan := checks.Find(c.work, s.lookPath)
	if auto && (!c.AutoCheck || planKey(plan) != c.agreed) {
		if !c.AutoCheck {
			s.mu.Unlock()
			return nil
		}
		c.AutoCheck, c.agreed = false, ""
		entry := c.add(ChatEntry{Event: agent.Event{Kind: agent.Notice, Text: lang.T(
			"أوامر الفحص اتغيرت، فوقفت الفحص بعد كل جزء. افحص بإيدك عشان تشوف الأوامر الجديدة.",
			"The check's commands changed, so checking after each part is off. Check by hand to see the new ones.")}})
		s.mu.Unlock()
		s.tell(id, entry)
		s.changed()
		return nil
	}
	c.Checking = true
	s.mu.Unlock()
	s.changed()

	report := checks.Run(context.Background(), c.work, plan, sessionEnv(os.Environ()))

	s.mu.Lock()
	c.Checking = false
	news := []ChatEntry{c.add(ChatEntry{Event: agent.Event{Kind: eventCheck}, Check: &report})}
	var change *router.Change
	if c.router != nil && report.Result != checks.Unmeasured {
		if change = c.router.Checked(report.Result == checks.Passed); change != nil {
			c.Model = change.To
			news = append(news, c.add(ChatEntry{Event: agent.Event{Kind: eventSwitch}, Switch: change}))
		}
	}
	driver := c.driver
	s.mu.Unlock()
	s.tell(id, news...)
	s.changed()
	if driver != nil && change != nil {
		return driver.SetModel(change.To)
	}
	return nil
}

// History returns a chat so far.
func (s *ChatService) History(id string) (ChatHistory, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	c := s.find(id)
	if c == nil {
		return ChatHistory{}, errNoChat()
	}
	return ChatHistory{Entries: slices.Clone(c.entries), Seq: c.seq}, nil
}

// Close ends a chat.
func (s *ChatService) Close(id string) error {
	s.mu.Lock()
	c := s.find(id)
	if c == nil {
		s.mu.Unlock()
		return errNoChat()
	}
	c.closed = true
	s.chats = slices.DeleteFunc(s.chats, func(other *conversation) bool { return other == c })
	driver, dir, folder, branch := c.driver, c.dir, c.Folder, c.Branch
	s.mu.Unlock()
	s.changed()
	var err error
	if driver != nil {
		err = driver.Close()
	}
	// A worktree where nothing was done goes; one with work in it stays, and so does one that
	// another chat carries on in.
	s.mu.Lock()
	inUse := slices.ContainsFunc(s.chats, func(other *conversation) bool { return other.Folder == folder })
	s.mu.Unlock()
	if branch != "" && !inUse {
		removeWorktree(dir, folder, branch)
	}
	return err
}

var conversationID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,128}$`)

// resumeArgs is how a tool continues a conversation in its own terminal.
func resumeArgs(tool, id string) []string {
	if !conversationID.MatchString(id) {
		return nil
	}
	switch tool {
	case "claude":
		return []string{"--resume", id}
	case "codex":
		return []string{"resume", id}
	case "opencode":
		return []string{"--session", id}
	}
	return nil
}

// OpenTerminal opens the AI's own program in a terminal, on the same
// conversation when the program can.
func (s *ChatService) OpenTerminal(id string) (Session, error) {
	s.mu.Lock()
	c := s.find(id)
	if c == nil {
		s.mu.Unlock()
		return Session{}, errNoChat()
	}
	ai, dir, driver := c.AI, c.work, c.driver
	s.mu.Unlock()
	i := slices.IndexFunc(aiSpecs, func(spec aiSpec) bool { return spec.id == ai })
	if i < 0 {
		return Session{}, errors.New(lang.T("ده ملوش ترمنال", "This one has no terminal"))
	}
	var resume []string
	if driver != nil {
		resume = resumeArgs(aiSpecs[i].tool, driver.Conversation())
	}
	return s.terminals.start(dir, aiSpecs[i].tool, resume, 120, 32)
}

// Usage is what the open project has used.
func (s *ChatService) Usage() (ProjectUsage, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return ProjectUsage{}, errNoProject
	}
	limit, used, err := budget(dir)
	return ProjectUsage{Tokens: used, Budget: limit}, err
}

// PlanLimits is how much of each AI plan's usage windows is used, as last
// heard: Claude's from Claude Code's status line in a terminal, ChatGPT's from
// a Codex chat. Windows that have reset are left out.
func (s *ChatService) PlanLimits() []plan.Use {
	now := time.Now()
	heard := map[string]plan.Use{}
	s.mu.Lock()
	for _, c := range s.chats {
		limited, ok := c.driver.(interface{ LastLimits() agent.Limits })
		if c.closed || !ok {
			continue
		}
		if windows := plan.FromCodex(limited.LastLimits()); len(windows) > 0 {
			heard[c.AI] = plan.Use{AI: c.AI, At: now.Unix(), Windows: windows}
		}
	}
	s.mu.Unlock()

	var uses []plan.Use
	for _, spec := range aiSpecs {
		if spec.kind != kindClaude && spec.kind != kindCodex {
			continue
		}
		use, live := heard[spec.id]
		if live && s.home != "" {
			if err := plan.Save(s.home, use); err != nil {
				log.Printf("plan: %v", err)
			}
		} else if s.home != "" {
			use, _ = plan.Load(s.home, spec.id, now)
		}
		use = plan.Fresh(use, now)
		if len(use.Windows) > 0 {
			use.AI, use.Name = spec.id, spec.name
			uses = append(uses, use)
		}
	}
	return uses
}

// SetBudget limits the tokens the open project may use; 0 removes the limit.
func (s *ChatService) SetBudget(tokens int) error {
	dir := s.projects.openDir()
	if dir == "" {
		return errNoProject
	}
	var limit *int
	if tokens > 0 {
		limit = &tokens
	}
	p, err := project.Open(dir)
	if err != nil {
		return err
	}
	if p.Plain {
		_, err = usage.SetBudget(dir, limit)
		return err
	}
	return project.SetBudget(dir, limit)
}

// budget is the project's token limit (0 for none) and what it has used.
func budget(dir string) (limit, used int, err error) {
	record, err := usage.Load(dir)
	if err != nil {
		return 0, 0, err
	}
	p, err := project.Open(dir)
	if err != nil {
		return 0, 0, err
	}
	tokens := record.Budget
	if !p.Plain {
		if tokens, err = project.Budget(dir); err != nil {
			return 0, 0, err
		}
	}
	if tokens != nil {
		limit = *tokens
	}
	return limit, record.Tokens, nil
}

// ServiceShutdown ends every chat when the app closes.
func (s *ChatService) ServiceShutdown() error {
	s.mu.Lock()
	var drivers []agent.Driver
	for _, c := range s.chats {
		c.closed = true
		if c.driver != nil {
			drivers = append(drivers, c.driver)
		}
	}
	s.chats = nil
	s.mu.Unlock()
	// All at once: each may take a moment to end its program.
	var wait sync.WaitGroup
	for _, d := range drivers {
		wait.Add(1)
		go func() {
			defer wait.Done()
			d.Close()
		}()
	}
	wait.Wait()
	return nil
}

// find returns the chat with this id, or nil. The caller holds the lock.
func (s *ChatService) find(id string) *conversation {
	for _, c := range s.chats {
		if c.ID == id {
			return c
		}
	}
	return nil
}

func (s *ChatService) driver(id string) (agent.Driver, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	c := s.find(id)
	switch {
	case c == nil:
		return nil, errNoChat()
	case c.driver == nil:
		return nil, agent.ErrClosed
	}
	return c.driver, nil
}

func (s *ChatService) tell(id string, entries ...ChatEntry) {
	for _, e := range entries {
		s.emit("chat:event", ChatEvent{Chat: id, Entry: e})
	}
}

// changed tells the windows the list of chats is different now.
func (s *ChatService) changed() { s.emit("chat:changed", true) }

// shorten is the first line of a message, cut to fit a list.
func shorten(text string) string {
	line, _, _ := strings.Cut(text, "\n")
	if r := []rune(line); len(r) > 48 {
		return strings.TrimSpace(string(r[:48])) + "…"
	}
	return line
}
