package main

import (
	"context"
	"crypto/rand"
	"crypto/sha1"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/progress"
	"log"
	"net"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"rsc.io/qr"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/team"
)

// TeamService shares the open project with teammates' computers: an invite
// link or QR code, the owner's yes for each new device, and the project copied
// to it, encrypted on the way, with no account and no server. Keeping the
// copies in step afterwards is #101's work.
type TeamService struct {
	projects *ProjectService
	home     string
	emit     func(event string, data any)
	addrs    func(port int) []string
	listen   string // where to listen; ":0" is any free port on every network

	mu      sync.Mutex
	files   sync.Mutex // one change at a time to a project's team file
	host    *team.Host
	sharing string // the folder the host shares
	cancel  context.CancelFunc

	syncing  sync.Mutex // one sync at a time, by hand or on its own
	lastSync time.Time  // when this computer last synced, or tried to on its own
	retryAt  time.Time  // after the owner couldn't be reached: not before then
	away     bool       // the owner's computer couldn't be reached on the last try on its own
	backAt   time.Time  // when a sync on its own last found the owner's computer back
	// nearby says whether the owner's computer answers again, without syncing.
	nearby func(team.Invite) bool
}

func newTeamService(projects *ProjectService, home string) *TeamService {
	return &TeamService{projects: projects, home: home, emit: func(string, any) {}, addrs: team.Addrs, listen: ":0", nearby: nearbyOwner}
}

// TeamInvite is what the owner shows a teammate.
type TeamInvite struct {
	Link    string        `json:"link"`
	QR      string        `json:"qr"` // a PNG data URL of the link
	Addrs   []string      `json:"addrs"`
	Devices []team.Device `json:"devices"` // approved before
	Asking  []team.Device `json:"asking"`
	Relay   string        `json:"relay"` // for teammates on other networks, or ""
}

// teamFile is what Studio keeps about one shared project, in its own folder:
// never in the project, so the key never reaches Git or the copies.
type teamFile struct {
	Key     []byte        `json:"key"`
	Members []byte        `json:"members,omitempty"` // the key devices sync with once they are in
	Port    int           `json:"port"`              // the same port each time, so a link keeps working after a restart
	Devices []team.Device `json:"devices"`
	// Passes are each approved device's secret, which it shows to sync or to
	// come back without asking. A device's id alone is no proof: it is in team.json.
	Passes map[string][]byte `json:"passes,omitempty"`
	Relay  string            `json:"relay,omitempty"` // a libp2p relay's multiaddr, for teammates on other networks
	// Identity is this computer's libp2p key for the project, so teammates
	// find the same peer ID through the relay.
	Identity []byte `json:"identity,omitempty"`
	Shared   bool   `json:"shared"` // shared when last open: share again on opening
	// On a teammate's computer: the invite it joined with, to sync again.
	Joined *team.Invite `json:"joined,omitempty"`
}

// base is what this computer and another one had after they last synced.
func (s *TeamService) base(dir, other string) team.Base {
	sum := sha1.Sum([]byte(filepath.Clean(dir)))
	return team.Base{Dir: filepath.Join(s.home, "team", "sync", hex.EncodeToString(sum[:6]), other)}
}

// TeamStatus is this computer's part in the open project's team.
type TeamStatus struct {
	Role  string `json:"role"`  // "owner" when it was shared from here, "member" when joined, or ""
	Owner string `json:"owner"` // for a member: the owner's computer
	On    bool   `json:"on"`    // for the owner: shared now
}

// Status says how the open project is shared.
func (s *TeamService) Status() TeamStatus {
	dir := s.projects.openDir()
	if dir == "" {
		return TeamStatus{}
	}
	f, _ := s.read(dir)
	switch {
	case f.Joined != nil:
		return TeamStatus{Role: "member", Owner: f.Joined.Owner}
	case f.Shared:
		return TeamStatus{Role: "owner", On: s.Sharing()}
	}
	return TeamStatus{}
}

// Sync brings this computer's copy in step with the owner's: each one's work
// goes to the other, files changed on both are merged, and when both changed
// the same part, the other version is kept beside it, so nothing is lost.
func (s *TeamService) Sync() (team.SyncReport, error) {
	s.syncing.Lock()
	defer s.syncing.Unlock()
	report, err := s.sync(10 * time.Minute)
	if err == nil {
		s.lastSync, s.retryAt, s.away = time.Now(), time.Time{}, false
	}
	return report, err
}

func (s *TeamService) sync(timeout time.Duration) (team.SyncReport, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return team.SyncReport{}, errNoProject
	}
	f, err := s.read(dir)
	if err != nil {
		return team.SyncReport{}, err
	}
	if f.Joined == nil {
		return team.SyncReport{}, errors.New(lang.T("المشروع ده مش منضم لفريق من الجهاز ده", "This computer did not join this project from a team"))
	}
	me, err := s.device()
	if err != nil {
		return team.SyncReport{}, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	report, err := team.Sync(ctx, *f.Joined, me, dir, s.base(dir, "owner"))
	if err == nil {
		recordSync(dir, f.Joined.Owner, report)
		s.keepCopies(dir, me.Name, report.Copies)
		if report.Reach != nil && f.Joined.Update(*report.Reach) {
			if err := jsonfile.Write(s.file(dir), f); err != nil {
				log.Printf("team: keeping where the owner is: %v", err)
			}
		}
	}
	switch {
	case errors.Is(err, team.ErrUnreachable):
		return report, errOwnerAway()
	case errors.Is(err, team.ErrDenied):
		return report, errors.New(lang.T("صاحب المشروع شال الجهاز ده من الفريق", "The project's owner took this computer off the team"))
	case errors.Is(err, team.ErrRejoin):
		return report, errors.New(lang.T(
			"الجهاز ده محتاج ينضم للمشروع تاني بلينك دعوة جديد من صاحبه، عشان المزامنة بقت محمية بمفتاح لكل جهاز",
			"This computer has to join the project again with a new invite link from its owner: syncing now needs each computer's own key"))
	case errors.Is(err, team.ErrNotOwner):
		return report, errors.New(lang.T(
			"الجهاز اللي رد مش جهاز صاحب المشروع، فماتمش أي تغيير",
			"The computer that answered is not the project owner's, so nothing was changed"))
	}
	return report, err
}

// errAway is what errOwnerAway's error is, whatever the language it speaks.
var errAway = errors.New("the owner's computer can't be reached")

type awayError struct{ text string }

func (e awayError) Error() string        { return e.text }
func (e awayError) Is(target error) bool { return target == errAway }

func errOwnerAway() error {
	return awayError{lang.T(
		"مقدرتش أوصل لجهاز صاحب المشروع. لازم يكون Studio مفتوح عنده والمشروع متشارك، وإنتو الاتنين على نفس الشبكة",
		"Could not reach the owner's computer. Studio has to be open there with the project shared, and you both on the same network")}
}

func (s *TeamService) file(dir string) string {
	sum := sha1.Sum([]byte(filepath.Clean(dir)))
	return filepath.Join(s.home, "team", hex.EncodeToString(sum[:6])+".json")
}

func (s *TeamService) read(dir string) (teamFile, error) {
	var f teamFile
	err := jsonfile.Read(s.file(dir), &f)
	return f, err
}

// device is this computer: an id made once, and its name.
func (s *TeamService) device() (team.Device, error) {
	path := filepath.Join(s.home, "device.json")
	var d team.Device
	if err := jsonfile.Read(path, &d); err != nil {
		return d, err
	}
	if d.ID == "" {
		id := make([]byte, 12)
		if _, err := rand.Read(id); err != nil {
			return d, err
		}
		d.ID = base64.RawURLEncoding.EncodeToString(id)
		if err := jsonfile.Write(path, d); err != nil {
			return d, err
		}
	}
	d.Name, _ = os.Hostname()
	return d, nil
}

// Invite shares the open project, if it is not shared yet, and returns its
// invite.
func (s *TeamService) Invite() (TeamInvite, error) {
	return s.invite(false)
}

// NewLink makes a new invite for the open project. The old link stops working;
// devices already approved stay approved.
func (s *TeamService) NewLink() (TeamInvite, error) {
	return s.invite(true)
}

func (s *TeamService) invite(fresh bool) (TeamInvite, error) {
	open, err := s.projects.Current()
	if err != nil || open == nil {
		return TeamInvite{}, errNoProject
	}
	f, err := s.read(open.Dir)
	if err != nil {
		return TeamInvite{}, err
	}
	if f.Joined != nil {
		return TeamInvite{}, errors.New(lang.T("المشروع ده بتاع حد تاني. هو اللي يقدر يدعي ناس", "This project is someone else's. They can invite people"))
	}
	if f.Identity == nil {
		if f.Identity, err = team.NewIdentity(); err != nil {
			return TeamInvite{}, err
		}
		if err := jsonfile.Write(s.file(open.Dir), f); err != nil {
			return TeamInvite{}, err
		}
	}
	peerID, err := team.PeerID(f.Identity)
	if err != nil {
		return TeamInvite{}, err
	}
	if fresh || len(f.Key) != 32 || len(f.Members) != 32 || !f.Shared {
		if len(f.Members) != 32 {
			if f.Members, err = team.NewKey(); err != nil {
				return TeamInvite{}, err
			}
		}
		if fresh || len(f.Key) != 32 {
			if f.Key, err = team.NewKey(); err != nil {
				return TeamInvite{}, err
			}
		}
		f.Shared = true
		if err := jsonfile.Write(s.file(open.Dir), f); err != nil {
			return TeamInvite{}, err
		}
	}
	me, err := s.device()
	if err != nil {
		return TeamInvite{}, err
	}
	if err := addPeople(open.Dir, me, f.Devices); err != nil {
		return TeamInvite{}, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if s.host != nil && (fresh || s.sharing != open.Dir) {
		s.host.Close()
		s.host = nil
	}
	if s.host == nil {
		dir := open.Dir
		listen := func(addr string) (*team.Host, error) {
			return team.Listen(addr, team.Config{Dir: dir, Project: open.Name, Key: f.Key, MemberKey: f.Members, Relay: f.Relay, Identity: f.Identity, Local: true,
				Known:    func(d team.Device) bool { return s.known(dir, d) },
				OnAsk:    func(team.Device) { s.emit("team:asking", s.Asking()) },
				OnJoined: func(d team.Device) { s.joined(dir, d) },
				OnSynced: func(d team.Device, r team.SyncReport) {
					recordSync(dir, d.Name, r)
					s.keepCopies(dir, d.Name, r.Copies)
					s.emit("team:synced", TeamSync{Device: d, Report: r})
				},
				Base:    func(d team.Device) team.Base { return s.base(dir, d.ID) },
				Pass:    func(d team.Device) []byte { return s.pass(dir, d) },
				NewPass: func(d team.Device) ([]byte, error) { return s.newPass(dir, d) },
				Reach: func() team.Reach {
					now, _ := s.read(dir) // the relay may have changed since
					return team.Reach{Addrs: s.addrs(f.Port), Relay: now.Relay, Peer: peerID}
				},
			})
		}
		var host *team.Host
		if hostPart, port, _ := net.SplitHostPort(s.listen); port == "0" && f.Port > 0 { // the same port, so the team finds this computer again
			host, _ = listen(net.JoinHostPort(hostPart, strconv.Itoa(f.Port)))
		}
		if host == nil {
			if host, err = listen(s.listen); err != nil {
				return TeamInvite{}, err
			}
		}
		if f.Port != host.Port() {
			f.Port = host.Port()
			if err := jsonfile.Write(s.file(dir), f); err != nil {
				host.Close()
				return TeamInvite{}, err
			}
		}
		s.host, s.sharing = host, dir
	}
	invite := team.Invite{V: 1, Project: open.Name, Owner: me.Name, Addrs: s.addrs(s.host.Port()), Key: f.Key, Relay: f.Relay, Peer: peerID}
	if len(invite.Addrs) == 0 {
		return TeamInvite{}, errors.New(lang.T("الجهاز ده مش متوصل بأي شبكة", "This computer is not on any network"))
	}
	link := invite.Link()
	code, err := qr.Encode(link, qr.M)
	if err != nil {
		return TeamInvite{}, err
	}
	return TeamInvite{
		Link:    link,
		QR:      "data:image/png;base64," + base64.StdEncoding.EncodeToString(code.PNG()),
		Addrs:   invite.Addrs,
		Devices: f.Devices,
		Asking:  s.host.Asking(),
		Relay:   f.Relay,
	}, nil
}

// SetRelay sets the libp2p relay that teammates on other networks reach this
// computer through, as a multiaddr ending in the relay's peer ID, or "" for
// none, and shares again with it. Links made before it lack it: teammates who
// joined on this network still find this computer here.
func (s *TeamService) SetRelay(addr string) (TeamInvite, error) {
	addr = strings.TrimSpace(addr)
	if addr != "" {
		if _, err := team.ParseRelay(addr); err != nil {
			return TeamInvite{}, errors.New(lang.T("اكتب عنوان الوسيط زي ما doyen-relay بيطبعه، كده: /ip4/203.0.113.5/tcp/7447/p2p/12D3KooW…", "Write the relay's address as doyen-relay prints it, like /ip4/203.0.113.5/tcp/7447/p2p/12D3KooW…"))
		}
	}
	dir := s.projects.openDir()
	if dir == "" {
		return TeamInvite{}, errNoProject
	}
	f, err := s.read(dir)
	if err != nil {
		return TeamInvite{}, err
	}
	f.Relay = addr
	if err := jsonfile.Write(s.file(dir), f); err != nil {
		return TeamInvite{}, err
	}
	s.mu.Lock()
	if s.host != nil {
		s.host.Close()
		s.host = nil
	}
	s.mu.Unlock()
	return s.invite(false)
}

func (s *TeamService) known(dir string, d team.Device) bool {
	f, _ := s.read(dir)
	return slices.ContainsFunc(f.Devices, func(other team.Device) bool { return other.ID == d.ID })
}

// pass is the secret an approved device got when it joined, or nil.
func (s *TeamService) pass(dir string, d team.Device) []byte {
	s.files.Lock()
	defer s.files.Unlock()
	f, _ := s.read(dir)
	return f.Passes[d.ID]
}

// newPass makes and keeps a device's secret, replacing any older one.
func (s *TeamService) newPass(dir string, d team.Device) ([]byte, error) {
	pass, err := team.NewKey()
	if err != nil {
		return nil, err
	}
	s.files.Lock()
	defer s.files.Unlock()
	f, err := s.read(dir)
	if err != nil {
		return nil, err
	}
	if f.Passes == nil {
		f.Passes = map[string][]byte{}
	}
	f.Passes[d.ID] = pass
	return pass, jsonfile.Write(s.file(dir), f)
}

// RemoveDevice takes a computer off the open project's team: it can no longer
// sync, and it has to ask the owner again to come back.
func (s *TeamService) RemoveDevice(id string) (TeamPeople, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return TeamPeople{}, errNoProject
	}
	s.files.Lock()
	f, err := s.read(dir)
	if err == nil && f.Joined != nil {
		err = errors.New(lang.T("صاحب المشروع بس هو اللي يشيل أجهزة من الفريق", "Only the project's owner can take computers off the team"))
	}
	if err == nil {
		f.Devices = slices.DeleteFunc(f.Devices, func(d team.Device) bool { return d.ID == id })
		delete(f.Passes, id)
		err = jsonfile.Write(s.file(dir), f)
	}
	s.files.Unlock()
	if err != nil {
		return TeamPeople{}, err
	}
	if people, err := team.ReadPeople(dir); err == nil && people.Remove(id) {
		if err := team.WritePeople(dir, people); err != nil {
			return TeamPeople{}, err
		}
	}
	s.emit("team:asking", s.Asking())
	return s.People()
}

func (s *TeamService) joined(dir string, d team.Device) {
	s.files.Lock()
	defer s.files.Unlock()
	f, err := s.read(dir)
	if err == nil && !slices.ContainsFunc(f.Devices, func(other team.Device) bool { return other.ID == d.ID }) {
		f.Devices = append(f.Devices, d)
		err = jsonfile.Write(s.file(dir), f)
	}
	if err != nil {
		return
	}
	if people, err := team.ReadPeople(dir); err == nil && people.Add(d, false) {
		_ = team.WritePeople(dir, people)
	}
	s.emit("team:joined", d)
	s.emit("team:asking", s.Asking())
}

// addPeople puts the owner and every computer approved before on the
// project's team, leaving the file alone when nothing changes.
func addPeople(dir string, owner team.Device, devices []team.Device) error {
	people, err := team.ReadPeople(dir)
	if err != nil {
		return err
	}
	changed := people.Add(owner, true)
	for _, d := range devices {
		changed = people.Add(d, false) || changed
	}
	if !changed {
		return nil
	}
	return team.WritePeople(dir, people)
}

// TeamPeople is the open project's team, the roles there are, and which
// person is this computer.
type TeamPeople struct {
	People []team.Person `json:"people"`
	Roles  []string      `json:"roles"`
	Me     string        `json:"me"`
}

// People lists the open project's team.
func (s *TeamService) People() (TeamPeople, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return TeamPeople{}, errNoProject
	}
	people, err := team.ReadPeople(dir)
	if err != nil {
		return TeamPeople{}, err
	}
	me, err := s.device()
	if err != nil {
		return TeamPeople{}, err
	}
	if people.People == nil {
		people.People = []team.Person{}
	}
	return TeamPeople{People: people.People, Roles: team.Roles, Me: me.ID}, nil
}

// SetRoles gives a person on the team their roles: the tasks with those roles
// go to them, and only their computer's AI runs them.
func (s *TeamService) SetRoles(id string, roles []string) (TeamPeople, error) {
	dir := s.projects.openDir()
	if dir == "" {
		return TeamPeople{}, errNoProject
	}
	people, err := team.ReadPeople(dir)
	if err != nil {
		return TeamPeople{}, err
	}
	if err := people.SetRoles(id, roles); err != nil {
		return TeamPeople{}, err
	}
	if err := team.WritePeople(dir, people); err != nil {
		return TeamPeople{}, err
	}
	return s.People()
}

// assign marks whose each task is. Without a team, every task is this
// computer's.
func (s *TeamService) assign(dir string, items []progress.Item) {
	people, err := team.ReadPeople(dir)
	me, meErr := s.device()
	for i := range items {
		items[i].Mine = true
		if err != nil || meErr != nil || len(people.People) == 0 {
			continue
		}
		if person, ok := people.For(items[i].Role, items[i].For); ok {
			items[i].Person, items[i].Mine = person.Name, person.ID == me.ID
		}
	}
}

// Asking lists the devices that wait for the owner's yes.
func (s *TeamService) Asking() []team.Device {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.host == nil {
		return []team.Device{}
	}
	return s.host.Asking()
}

// Answer lets a waiting device in, or turns it away.
func (s *TeamService) Answer(id string, yes bool) error {
	s.mu.Lock()
	host := s.host
	s.mu.Unlock()
	if host == nil {
		return team.ErrNotWaiting
	}
	err := host.Answer(id, yes)
	s.emit("team:asking", s.Asking())
	if errors.Is(err, team.ErrNotWaiting) {
		return errors.New(lang.T("الجهاز ده مبقاش مستني", "That device is no longer waiting"))
	}
	return err
}

// TeamSync is news that a teammate's computer synced with this one.
type TeamSync struct {
	Device team.Device     `json:"device"`
	Report team.SyncReport `json:"report"`
}

// Stop stops sharing. Devices already approved can join again with the same
// link once sharing starts again.
func (s *TeamService) Stop() {
	s.mu.Lock()
	dir := s.sharing
	if s.host != nil {
		s.host.Close()
		s.host = nil
	}
	s.sharing = ""
	s.mu.Unlock()
	if dir == "" {
		dir = s.projects.openDir()
	}
	if f, err := s.read(dir); err == nil && f.Shared {
		f.Shared = false
		_ = jsonfile.Write(s.file(dir), f)
	}
}

// Sharing says whether the open project is shared now.
func (s *TeamService) Sharing() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.host != nil && s.sharing == s.projects.openDir()
}

// Join asks to join the project in an invite link, and opens the copy once its
// owner lets this computer in. It asks where to put the copy.
func (s *TeamService) Join(link string) (*project.Project, error) {
	invite, err := team.ParseLink(link)
	if err != nil {
		return nil, errBadInvite()
	}
	parent, err := pickFolder(lang.T("اختار المكان اللي هيتحط فيه المشروع", "Choose where to put the project"), s.projects.pickerStart())
	if parent == "" || err != nil {
		return nil, err
	}
	return s.join(invite, parent)
}

// JoinIn is Join in a web browser, where the folder is typed.
func (s *TeamService) JoinIn(link, parent string) (*project.Project, error) {
	invite, err := team.ParseLink(link)
	if err != nil {
		return nil, errBadInvite()
	}
	if parent, err = typedFolder(parent); err != nil {
		return nil, err
	}
	return s.join(invite, parent)
}

// CancelJoin stops waiting to join.
func (s *TeamService) CancelJoin() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.cancel != nil {
		s.cancel()
	}
}

func (s *TeamService) join(invite team.Invite, parent string) (*project.Project, error) {
	me, err := s.device()
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithCancel(context.Background())
	s.mu.Lock()
	if s.cancel != nil {
		s.cancel()
	}
	s.cancel = cancel
	s.mu.Unlock()
	defer cancel()

	joined, err := team.Join(ctx, invite, me, parent, func() { s.emit("team:waiting", invite.Owner) })
	switch {
	case errors.Is(err, context.Canceled):
		return nil, nil
	case errors.Is(err, team.ErrDenied):
		return nil, errors.New(lang.T("صاحب المشروع مدخّلش الجهاز ده", "The project's owner did not let this computer in"))
	case errors.Is(err, team.ErrUnreachable):
		return nil, errOwnerAway()
	case err != nil:
		return nil, err
	}
	if err := s.base(joined.Folder, "owner").Save(joined.Folder, joined.Hashes); err != nil {
		return nil, err
	}
	if err := jsonfile.Write(s.file(joined.Folder), teamFile{Joined: &joined.Invite}); err != nil {
		return nil, err
	}
	return s.projects.keep(project.Open(joined.Folder))
}

func errBadInvite() error {
	return errors.New(lang.T("ده مش لينك دعوة من Doyen", "That is not a Doyen invite link"))
}
