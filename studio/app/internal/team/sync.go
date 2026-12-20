package team

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io/fs"
	"maps"
	"net"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
)

// Hashes names each file of a folder, with slashes, by the SHA-256 of what
// it holds.
type Hashes map[string]string

// Manifest lists the files of dir that are shared: not Git's, not ones that
// are rebuilt on each computer, and none over MaxFile.
func Manifest(dir string) (Hashes, error) {
	hashes := Hashes{}
	err := filepath.WalkDir(dir, func(full string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() {
			if full != dir && skipped[strings.ToLower(entry.Name())] {
				return filepath.SkipDir
			}
			return nil
		}
		info, err := entry.Info()
		if err != nil || !entry.Type().IsRegular() || info.Size() > MaxFile {
			return nil
		}
		data, err := os.ReadFile(full)
		if err != nil {
			return nil
		}
		rel, _ := filepath.Rel(dir, full)
		hashes[filepath.ToSlash(rel)] = hashOf(data)
		return nil
	})
	return hashes, err
}

func hashOf(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// Base is what two computers both had after they last synced: its hashes,
// and a copy of its smaller text files to merge changes against. It lives in
// Studio's own folder, not in the project.
type Base struct{ Dir string }

// Hashes reads the files both had; none before the first sync.
func (b Base) Hashes() Hashes {
	var h Hashes
	_ = jsonfile.Read(filepath.Join(b.Dir, "hashes.json"), &h)
	if h == nil {
		h = Hashes{}
	}
	return h
}

// Content is the file at rel as both had it, if a copy was kept.
func (b Base) Content(rel string) ([]byte, bool) {
	target, ok := inside(filepath.Join(b.Dir, "files"), rel)
	if !ok {
		return nil, false
	}
	data, err := os.ReadFile(target)
	return data, err == nil
}

// Save keeps hashes, and copies of the text files of dir it names that can be
// merged later.
func (b Base) Save(dir string, hashes Hashes) error {
	files := filepath.Join(b.Dir, "files")
	fresh := files + ".new"
	if err := os.RemoveAll(fresh); err != nil {
		return err
	}
	for rel, hash := range hashes {
		data, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(rel)))
		if err != nil || hashOf(data) != hash || !isText(data) {
			continue
		}
		target, ok := inside(fresh, rel)
		if !ok {
			continue
		}
		if err := os.MkdirAll(filepath.Dir(target), 0o700); err != nil {
			return err
		}
		if err := os.WriteFile(target, data, 0o600); err != nil {
			return err
		}
	}
	if err := os.RemoveAll(files); err != nil {
		return err
	}
	if err := os.Rename(fresh, files); err != nil && !os.IsNotExist(err) {
		return err
	}
	return jsonfile.Write(filepath.Join(b.Dir, "hashes.json"), hashes)
}

// SyncReport says what one sync changed, as paths in the project.
type SyncReport struct {
	Got    []string `json:"got"`    // changed here by the other computer's work
	Sent   []string `json:"sent"`   // this computer's work, now there too
	Merged []string `json:"merged"` // changed on both, both changes kept in one file
	Copies []string `json:"copies"` // changed on both in the same place: the other version kept beside it
	Reach  *Reach   `json:"-"`      // where the owner's computer is now, as it said
}

// CopyName is where the other computer's version of a file goes when both
// changed the same part of it: beside it, named after that computer.
func CopyName(rel, device string) string {
	device = strings.Map(func(r rune) rune {
		if strings.ContainsRune(`<>:"/\|?*`, r) || r < ' ' {
			return '-'
		}
		return r
	}, clean(device, 40))
	ext := path.Ext(rel)
	if ext == path.Base(rel) {
		ext = ""
	}
	return strings.TrimSuffix(rel, ext) + " (" + device + ")" + ext
}

// sync brings the owner's folder and a device's copy in step. Work done on
// only one side goes to the other; a file changed on both is merged, or, when
// both changed the same part, the device's version is kept beside it.
func (h *Host) sync(c *channel, device Device, theirs Hashes, pass []byte) error {
	h.syncing.Lock()
	defer h.syncing.Unlock()
	base := h.Base(device)
	was := base.Hashes()
	ours, err := Manifest(h.Dir)
	if err != nil {
		return err
	}

	report := SyncReport{}
	toThem := map[string]bool{} // our version goes to them
	var need []string
	both := []string{}
	for _, rel := range slices.Sorted(maps.Keys(union(was, ours, theirs))) {
		b, o, t := was[rel], ours[rel], theirs[rel]
		switch {
		case o == t:
		case t == b:
			toThem[rel] = true
		case RunsCode(rel):
			// Files that other tools run, and the team itself, change only
			// on the owner's computer. A teammate's version waits beside it.
			both = append(both, rel)
			if t != "" {
				need = append(need, rel)
			}
		case o == b:
			report.Got = append(report.Got, rel)
			if t != "" {
				need = append(need, rel)
			}
		default:
			both = append(both, rel)
			if t != "" {
				need = append(need, rel)
			}
		}
	}
	if err := c.send(message{Kind: kindNeed, Paths: need, Proof: proofOf(pass, c.session, "owner")}); err != nil {
		return err
	}
	got := map[string][]byte{}
	for {
		m, err := c.receive(2 * time.Minute)
		if err != nil {
			return err
		}
		if m.Kind == kindDone {
			break
		}
		if m.Kind == kindFile && slices.Contains(need, m.Path) && hashOf(m.Data) == theirs[m.Path] {
			got[m.Path] = m.Data
		}
	}
	if len(got) != len(need) {
		return errors.New("the device did not send every file asked for")
	}

	// Their work only: take it.
	for _, rel := range report.Got {
		if err := h.put(rel, got[rel], theirs[rel] == ""); err != nil {
			return err
		}
	}
	// Both: merge, or keep their version beside ours.
	for _, rel := range both {
		mine, _ := os.ReadFile(filepath.Join(h.Dir, filepath.FromSlash(rel)))
		other, gone := got[rel], theirs[rel] == ""
		if RunsCode(rel) {
			if !gone {
				copyRel := CopyName(rel, device.Name)
				if err := h.put(copyRel, other, false); err != nil {
					return err
				}
				report.Copies = append(report.Copies, copyRel)
				toThem[copyRel] = true
			}
			toThem[rel] = true
			continue
		}
		switch {
		case ours[rel] == "": // we deleted it, they changed it: keep their change
			if err := h.put(rel, other, false); err != nil {
				return err
			}
			report.Got = append(report.Got, rel)
			continue
		case gone: // they deleted it, we changed it: keep ours
			toThem[rel] = true
			continue
		}
		old, known := base.Content(rel)
		if merged, ok := Merge3(rel, old, mine, other); known && ok {
			if err := h.put(rel, merged, false); err != nil {
				return err
			}
			report.Merged = append(report.Merged, rel)
			toThem[rel] = true
			continue
		}
		copyRel := CopyName(rel, device.Name)
		if err := h.put(copyRel, other, false); err != nil {
			return err
		}
		report.Copies = append(report.Copies, copyRel)
		toThem[rel] = true
		toThem[copyRel] = true
	}

	for _, rel := range slices.Sorted(maps.Keys(toThem)) {
		data, err := os.ReadFile(filepath.Join(h.Dir, filepath.FromSlash(rel)))
		gone := errors.Is(err, fs.ErrNotExist)
		if err != nil && !gone {
			return err
		}
		if err := c.send(message{Kind: kindFile, Path: rel, Data: data, Gone: gone}); err != nil {
			return err
		}
		if !slices.Contains(report.Merged, rel) && !slices.Contains(report.Copies, rel) {
			report.Sent = append(report.Sent, rel)
		}
	}
	now, err := Manifest(h.Dir)
	if err != nil {
		return err
	}
	// The base first: once they have done, work here may go on.
	if err := base.Save(h.Dir, now); err != nil {
		return err
	}
	done := message{Kind: kindDone, Hashes: now, Merged: report.Merged, Copies: report.Copies}
	if h.Reach != nil {
		reach := h.Reach()
		done.Reach = &reach
	}
	if err := c.send(done); err != nil {
		return err
	}
	if h.OnSynced != nil {
		h.OnSynced(device, report)
	}
	return nil
}

// ErrRejoin is a device the owner knows, without a valid pass: it joined
// before devices had one, or the owner took it off the team.
var ErrRejoin = errors.New("this device has to join the project again")

// ErrNotOwner is an answer from a computer that is not the owner's.
var ErrNotOwner = errors.New("the computer that answered is not the owner's")

// RunsCode says whether a shared file is one that tools run by themselves, or
// the team itself: Claude Code's and VS Code's settings, MCP servers, git
// hooks, CI, npm scripts and team.json. Only the owner's computer changes
// them; a teammate's version is kept beside the file, for the owner to read.
func RunsCode(rel string) bool {
	rel = strings.ToLower(rel)
	base := path.Base(rel)
	for _, folder := range []string{".claude/", ".vscode/", ".husky/", ".github/", ".idea/", ".devcontainer/"} {
		if strings.HasPrefix(rel, folder) || strings.Contains(rel, "/"+folder) {
			return true
		}
	}
	switch base {
	case ".mcp.json", ".envrc", "package.json", "team.json", ".npmrc", ".yarnrc.yml", "makefile", "taskfile.yml":
		return true
	}
	return false
}

// put writes a file into the shared folder, or deletes it.
func (h *Host) put(rel string, data []byte, gone bool) error {
	return putFile(h.Dir, rel, data, gone)
}

func putFile(dir, rel string, data []byte, gone bool) error {
	target, ok := inside(dir, rel)
	if !ok {
		return nil
	}
	if gone {
		err := os.Remove(target)
		if err != nil && !os.IsNotExist(err) {
			return err
		}
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
		return err
	}
	return os.WriteFile(target, data, 0o644)
}

func union(lists ...Hashes) map[string]bool {
	all := map[string]bool{}
	for _, list := range lists {
		for rel := range list {
			all[rel] = true
		}
	}
	return all
}

// Sync brings this computer's copy of a project, in dir, in step with its
// owner's. base is what both had after the last sync. It returns what
// changed here and what went there, seen from this computer.
func Sync(ctx context.Context, invite Invite, device Device, dir string, base Base) (SyncReport, error) {
	conn, err := dial(ctx, invite)
	if err != nil {
		return SyncReport{}, err
	}
	defer conn.Close()
	stop := context.AfterFunc(ctx, func() { conn.Close() })
	defer stop()

	mine, err := Manifest(dir)
	if err != nil {
		return SyncReport{}, err
	}
	was := base.Hashes()
	c := newChannel(conn, invite.Key)
	nonce, err := c.start()
	if err != nil {
		return SyncReport{}, err
	}
	hello := message{Kind: kindHello, Device: &device, Sync: true, Hashes: mine, Nonce: nonce}
	if len(invite.Pass) == 32 {
		hello.Proof = proofOf(invite.Pass, c.session, "device")
	}
	if err := c.send(hello); err != nil {
		return SyncReport{}, err
	}
	answer, err := c.receive(time.Minute)
	switch {
	case err != nil:
		return SyncReport{}, err
	case answer.Kind == kindDenied && answer.Why == whyRejoin:
		return SyncReport{}, ErrRejoin
	case answer.Kind == kindDenied:
		return SyncReport{}, ErrDenied
	case answer.Kind != kindNeed:
		return SyncReport{}, errors.New("the owner's computer answered something unexpected")
	case !validProof(invite.Pass, c.session, answer.Proof, "owner"):
		// Every member has the members' key; only the owner has this device's pass.
		return SyncReport{}, ErrNotOwner
	}
	report := SyncReport{}
	var received []string
	for _, rel := range answer.Paths {
		if _, ok := mine[rel]; !ok {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(rel)))
		if err != nil {
			return report, err
		}
		if err := c.send(message{Kind: kindFile, Path: rel, Data: data}); err != nil {
			return report, err
		}
	}
	if err := c.send(message{Kind: kindDone}); err != nil {
		return report, err
	}
	for {
		m, err := c.receive(2 * time.Minute)
		if err != nil {
			return report, err
		}
		switch m.Kind {
		case kindFile:
			if err := putFile(dir, m.Path, m.Data, m.Gone); err != nil {
				return report, err
			}
			received = append(received, m.Path)
		case kindDone:
			// The owner's computer says which files were merged, and where
			// both changed the same part, the copy it kept of this one's work.
			report.Merged, report.Copies, report.Reach = m.Merged, m.Copies, m.Reach
			for _, rel := range received {
				if !slices.Contains(m.Merged, rel) && !slices.Contains(m.Copies, rel) && !slices.Contains(m.Copies, CopyName(rel, device.Name)) {
					report.Got = append(report.Got, rel)
				}
			}
			for rel, hash := range mine {
				if was[rel] != hash && m.Hashes[rel] == hash {
					report.Sent = append(report.Sent, rel)
				}
			}
			for rel := range was {
				if _, kept := mine[rel]; !kept && m.Hashes[rel] == "" {
					report.Sent = append(report.Sent, rel) // the deletion went there
				}
			}
			slices.Sort(report.Sent)
			return report, base.Save(dir, m.Hashes)
		}
	}
}

// Nearby says, quickly and without syncing, whether the owner's computer
// answers again: at the addresses in the invite, or on the local network,
// where the owner's Studio announces itself as soon as it shares again.
func Nearby(ctx context.Context, invite Invite) bool {
	dialer := net.Dialer{Timeout: time.Second}
	for _, addr := range invite.Addrs {
		if conn, err := dialer.DialContext(ctx, "tcp", addr); err == nil {
			conn.Close()
			return true
		}
	}
	return len(findLocal(ctx, Room(invite.Key), 1500*time.Millisecond)) > 0
}

// dial reaches the owner's computer: at the addresses in the invite, then
// wherever the local network says it is now, then through the relay.
func dial(ctx context.Context, invite Invite) (net.Conn, error) {
	try := func(addrs []string) net.Conn {
		dialer := net.Dialer{Timeout: 3 * time.Second}
		for _, addr := range addrs {
			if conn, err := dialer.DialContext(ctx, "tcp", addr); err == nil {
				return conn
			}
		}
		return nil
	}
	if conn := try(invite.Addrs); conn != nil {
		return conn, nil
	}
	if conn := try(findLocal(ctx, Room(invite.Key), 1500*time.Millisecond)); conn != nil {
		return conn, nil
	}
	if invite.Relay != "" && invite.Peer != "" {
		if conn, err := dialP2P(ctx, invite); err == nil {
			return conn, nil
		}
	}
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	return nil, ErrUnreachable
}
