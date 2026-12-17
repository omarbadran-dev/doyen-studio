package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
)

// LaunchService keeps the last stage: the release with doyen, the site on its
// own domain, and the handover document for the client. The release itself
// runs in a terminal, so the person answers doyen's questions there: Studio
// never deploys on its own.
type LaunchService struct {
	projects  *ProjectService
	terminals *TerminalService
	lookPath  func(string) (string, error)
	resolve   func(ctx context.Context, host string) ([]string, error)
	fetch     func(ctx context.Context, url string) (int, error)
	stateBase func() string // where doyen keeps its records
	now       func() time.Time
}

func newLaunchService(projects *ProjectService, terminals *TerminalService) *LaunchService {
	client := &http.Client{Timeout: 20 * time.Second}
	return &LaunchService{
		projects:  projects,
		terminals: terminals,
		lookPath:  exec.LookPath,
		resolve:   net.DefaultResolver.LookupHost,
		fetch: func(ctx context.Context, url string) (int, error) {
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
			if err != nil {
				return 0, err
			}
			res, err := client.Do(req)
			if err != nil {
				return 0, err
			}
			res.Body.Close()
			return res.StatusCode, nil
		},
		stateBase: func() string {
			if base := os.Getenv("XDG_STATE_HOME"); base != "" {
				return base
			}
			home, _ := os.UserHomeDir()
			return filepath.Join(home, ".local", "state")
		},
		now: time.Now,
	}
}

const handoverFile = "documents/handover.md"

// hostSpec is a place to host a client's site. Studio explains each and links
// to its prices; it never signs up or pays for one. What each offers is on the
// Launch card, in the interface's own words.
type hostSpec struct{ id, name, site, pricing string }

var hosts = []hostSpec{
	{"hostinger", "Hostinger", "https://www.hostinger.com/web-hosting", "https://www.hostinger.com/pricing"},
	{"vercel", "Vercel", "https://vercel.com", "https://vercel.com/pricing"},
	{"cloudflare", "Cloudflare Pages", "https://developers.cloudflare.com/pages/", "https://developers.cloudflare.com/pages/platform/limits/"},
	{"github", "GitHub Pages", "https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages", "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits"},
}

// Host is a place to host the site, as the Launch card shows it.
type Host struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Site    string `json:"site"`
	Pricing string `json:"pricing"`
}

// Hosts lists the places Studio can explain, in the order it suggests them.
func (s *LaunchService) Hosts() []Host {
	list := make([]Host, len(hosts))
	for i, h := range hosts {
		list[i] = Host{ID: h.id, Name: h.name, Site: h.site, Pricing: h.pricing}
	}
	return list
}

func hostName(id string) string {
	for _, h := range hosts {
		if h.id == id {
			return h.name
		}
	}
	return ""
}

// SetHost keeps where the site will be hosted; "" clears it.
func (s *LaunchService) SetHost(id string) (LaunchView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return LaunchView{}, errNoProject
	}
	if id != "" && hostName(id) == "" {
		return LaunchView{}, errors.New(lang.T("مكان الاستضافة ده مش معروف", "Studio does not know that host"))
	}
	p, err := project.Open(dir)
	if err != nil {
		return LaunchView{}, err
	}
	launch := p.Launch
	launch.Host = id
	if _, err := s.projects.setLaunch(launch); err != nil {
		return LaunchView{}, err
	}
	return s.Launch()
}

// Release is one release or rollback that doyen ran for the site.
type Release struct {
	Target string `json:"target"`
	At     string `json:"at"`
	Time   string `json:"time"` // what newer doyen calls At
	OK     bool   `json:"ok"`
	URL    string `json:"url"`
	Commit string `json:"commit"`
}

// LaunchView says where the last stage stands.
type LaunchView struct {
	Launch         project.Launch `json:"launch"`
	CanDoyen       bool           `json:"canDoyen"`
	HasRelease     bool           `json:"hasRelease"` // site/.doyen/project.json names a production command
	Releases       []Release      `json:"releases"`   // newest first
	HandoverFile   string         `json:"handoverFile"`
	HandoverExists bool           `json:"handoverExists"`
}

// Launch reads where the stage stands.
func (s *LaunchService) Launch() (LaunchView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return LaunchView{}, errNoProject
	}
	p, err := project.Open(dir)
	if err != nil {
		return LaunchView{}, err
	}
	_, doyenErr := s.lookPath("doyen")
	site := filepath.Join(dir, "site")
	view := LaunchView{
		Launch:         p.Launch,
		CanDoyen:       doyenErr == nil,
		HasRelease:     hasReleaseCommand(site),
		Releases:       s.releases(site),
		HandoverFile:   handoverFile,
		HandoverExists: exists(dir, handoverFile),
	}
	return view, nil
}

func hasReleaseCommand(site string) bool {
	data, err := os.ReadFile(filepath.Join(site, ".doyen", "project.json"))
	if err != nil {
		return false
	}
	var config struct {
		Release map[string]json.RawMessage `json:"release"`
	}
	return json.Unmarshal(data, &config) == nil && len(config.Release["production"]) > 2
}

// releases reads doyen's own record of the site's releases. doyen keeps it
// outside the project, under a name made from the site folder's full path.
func (s *LaunchService) releases(site string) []Release {
	abs, err := filepath.Abs(site)
	if err != nil {
		return nil
	}
	sum := sha256.Sum256([]byte(abs))
	data, err := os.ReadFile(filepath.Join(s.stateBase(), "doyen", hex.EncodeToString(sum[:])[:16], "releases.json"))
	if err != nil {
		return nil
	}
	var list []Release
	if json.Unmarshal(data, &list) != nil {
		return nil
	}
	for i := range list {
		if list[i].At == "" {
			list[i].At = list[i].Time
		}
	}
	for i, j := 0, len(list)-1; i < j; i, j = i+1, j-1 {
		list[i], list[j] = list[j], list[i]
	}
	if len(list) > 10 {
		list = list[:10]
	}
	return list
}

// Release opens a terminal that runs doyen release for the site, where the
// person answers doyen's questions and sees what the deploy prints.
func (s *LaunchService) Release(target string) (Session, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return Session{}, errNoProject
	}
	if target != "staging" && target != "production" {
		return Session{}, fmt.Errorf(lang.F("الإصدار %q مش معروف", "Unknown release %q"), target)
	}
	if _, err := s.lookPath("doyen"); err != nil {
		return Session{}, errors.New(lang.T("نزّل doyen الأول", "Install doyen first"))
	}
	site := filepath.Join(dir, "site")
	if !hasReleaseCommand(site) {
		return Session{}, errors.New(lang.T("مفيش أمر نشر في site/.doyen/project.json: اكتبه هناك الأول", "There is no deploy command in site/.doyen/project.json: add it there first"))
	}
	return s.terminals.start(site, "doyen", []string{"release", target}, 100, 30)
}

var hostname = regexp.MustCompile(`^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$`)

// CheckDomain saves the site's domain and checks that it answers over HTTPS.
func (s *LaunchService) CheckDomain(domain string) (LaunchView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return LaunchView{}, errNoProject
	}
	domain = strings.TrimSuffix(strings.ToLower(strings.TrimSpace(domain)), ".")
	domain = strings.TrimPrefix(strings.TrimPrefix(domain, "https://"), "http://")
	domain = strings.TrimSuffix(domain, "/")
	if !hostname.MatchString(domain) || len(domain) > 253 {
		return LaunchView{}, errors.New(lang.T("اكتب الدومين بس، زي nour-salon.com", "Write the domain only, like nour-salon.com"))
	}
	launch := project.Launch{Domain: domain, CheckedAt: s.now().UTC().Format(time.RFC3339)}
	if p, err := project.Open(dir); err == nil {
		launch.Host = p.Launch.Host // a domain check keeps the host that was picked
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	if _, err := s.resolve(ctx, domain); err != nil {
		launch.Problem = lang.T("الدومين لسه مش موجّه لأي سيرفر. غيّر الـ DNS عند الشركة اللي اشتريت منها الدومين، والتغيير ممكن ياخد ساعات.",
			"The domain does not point to a server yet. Change its DNS where it was bought; the change can take hours.")
	} else if code, err := s.fetch(ctx, "https://"+domain+"/"); err != nil {
		launch.Problem = lang.T("الدومين موجّه، بس الموقع مش بيفتح عليه بـ HTTPS لسه: ", "The domain points somewhere, but the site does not open on it over HTTPS yet: ") + lang.Isolate(shortError(err))
	} else if code >= 400 {
		launch.Problem = fmt.Sprintf(lang.F("الدومين بيرد بـ %d بدل الموقع", "The domain answers %d instead of the site"), code)
	} else {
		launch.Live = true
	}
	if _, err := s.projects.setLaunch(launch); err != nil {
		return LaunchView{}, err
	}
	return s.Launch()
}

func shortError(err error) string {
	text := err.Error()
	if i := strings.LastIndex(text, ": "); i >= 0 {
		text = text[i+2:]
	}
	if len(text) > 160 {
		text = text[:160]
	}
	return text
}

// StartHandover writes the handover document from what Studio knows, with the
// rest under headings for a session or the person to fill. An existing
// document is never replaced.
func (s *LaunchService) StartHandover() (LaunchView, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return LaunchView{}, errNoProject
	}
	if exists(dir, handoverFile) {
		return s.Launch()
	}
	view, err := s.Launch()
	if err != nil {
		return view, err
	}
	p, err := project.Open(dir)
	if err != nil {
		return view, err
	}
	none := lang.T("لسه", "not yet")
	address := none
	if view.Launch.Domain != "" {
		address = "https://" + view.Launch.Domain
		if !view.Launch.Live {
			address += lang.T(" (لسه مش بيفتح)", " (does not open yet)")
		}
	}
	code := lang.T("على جهاز المطوّر بس", "on the developer's computer only")
	if p.Repo.Choice == "github" && p.Repo.URL != "" {
		code = lang.T("ريبو خاص على GitHub: ", "a private GitHub repository: ") + lang.Isolate(p.Repo.URL)
	}
	last := none
	for _, r := range view.Releases {
		if r.Target == "production" && r.OK {
			last = r.At
			if r.Commit != "" {
				last += " (" + r.Commit[:min(7, len(r.Commit))] + ")"
			}
			break
		}
	}
	host := none
	if name := hostName(view.Launch.Host); name != "" {
		host = name
	}
	text := fmt.Sprintf(lang.T(
		"# تسليم موقع %s\n\n> ورقة للعميل: إيه اللي اتسلّم، وإيه اللي بقى ملكه، ويعمل إيه لو حاجة وقفت.\n\n## الموقع\n\n- العنوان: %s\n- الكود: %s\n- آخر نشر: %s\n- الاستضافة: %s\n\n## الحسابات اللي ملك العميل\n\n(الدومين، الاستضافة، الإيميل، Google وغيرهم: مين صاحب كل حساب، من غير أي باسوورد هنا)\n\n## إزاي يعدّل المحتوى\n\n## لو حاجة وقفت\n\n## الدعم بعد التسليم\n\n## اللي مش داخل في الاتفاق\n",
		"# Handover: %s\n\n> For the client: what was delivered, what they now own, and what to do if something stops working.\n\n## The site\n\n- Address: %s\n- Code: %s\n- Last release: %s\n- Hosting: %s\n\n## Accounts the client owns\n\n(Domain, hosting, email, Google and others: who owns each account. No passwords here.)\n\n## How to change the content\n\n## If something stops working\n\n## Support after handover\n\n## Not included in the agreement\n"),
		p.Name, address, code, last, host)
	if err := putFile(filepath.Join(dir, filepath.FromSlash(handoverFile)), []byte(text)); err != nil {
		return view, err
	}
	return s.Launch()
}

// HandoverPrompt asks a session to finish the handover document.
func (s *LaunchService) HandoverPrompt() string {
	return lang.T(
		"اقرا documents/handover.md وrequirements.md وdocuments/design.md وdocuments/quotation.json، وكمّل ورقة التسليم تحت العناوين اللي فيها بلغة بسيطة للعميل. "+
			"متكتبش أي باسوورد أو كود دخول، واكتب بس اللي اتعمل فعلًا واتفقنا عليه، وأي حاجة مش متأكد منها اكتبها كسؤال.",
		"Read documents/handover.md, requirements.md, documents/design.md and documents/quotation.json, and finish the handover document under its headings, in plain words for the client. "+
			"Write no password or sign-in code, only what was actually done and agreed, and anything you are unsure of as a question.")
}
