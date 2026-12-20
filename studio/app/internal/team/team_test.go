package team

import (
	"context"
	"errors"
	"net"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func TestLinks(t *testing.T) {
	key, err := NewKey()
	must(t, err)
	invite := Invite{V: 1, Project: "صالون نور", Owner: "Omar's laptop", Addrs: []string{"192.168.1.5:4100"}, Key: key}
	link := invite.Link()
	if !strings.HasPrefix(link, LinkPrefix) {
		t.Fatal(link)
	}
	back, err := ParseLink("  " + link[:20] + "\n" + link[20:] + " ")
	must(t, err)
	if back.Project != invite.Project || string(back.Key) != string(key) || back.Addrs[0] != "192.168.1.5:4100" {
		t.Errorf("%+v", back)
	}
	for _, bad := range []string{"", "https://example.com", LinkPrefix + "!!", LinkPrefix + "e30"} {
		if _, err := ParseLink(bad); !errors.Is(err, ErrBadLink) {
			t.Errorf("%q: %v", bad, err)
		}
	}
}

func TestInside(t *testing.T) {
	folder := filepath.Join("base", "p")
	for shared, ok := range map[string]bool{
		"a.txt": true, "site/src/index.css": true, "../x": false, "/etc/passwd": false, "a/../../x": false,
		"..": false, "": false, `a\b`: false, "C:/x": false, ".git/config": false, "site/node_modules/x": false,
		// Windows reads these as .git: other letter case, a trailing dot or space, the short 8.3 name
		".GIT/hooks/pre-commit": false, ".Git/config": false, ".git./config": false, ".git /config": false,
		"GIT~1/hooks/pre-commit": false, "notes.": false, "Node_Modules/x": false, "file~name.txt": true,
	} {
		if _, got := inside(folder, shared); got != ok {
			t.Errorf("%q: %v", shared, got)
		}
	}
}

// owner makes a project and shares it on loopback.
func owner(t *testing.T, known func(Device) bool, adjust ...func(c *Config, listen *string)) (*Host, Invite, chan Device, chan Device) {
	t.Helper()
	dir := t.TempDir()
	must(t, os.WriteFile(filepath.Join(dir, "project.json"), []byte(`{"name":"Nour"}`), 0o644))
	must(t, os.MkdirAll(filepath.Join(dir, "site", "src"), 0o755))
	must(t, os.WriteFile(filepath.Join(dir, "site", "src", "index.css"), []byte("body{}"), 0o644))
	must(t, os.MkdirAll(filepath.Join(dir, ".git"), 0o755))
	must(t, os.WriteFile(filepath.Join(dir, ".git", "HEAD"), []byte("ref"), 0o644))
	must(t, os.MkdirAll(filepath.Join(dir, "site", "node_modules", "x"), 0o755))
	must(t, os.WriteFile(filepath.Join(dir, "site", "node_modules", "x", "i.js"), []byte("1"), 0o644))
	key, err := NewKey()
	must(t, err)
	members, err := NewKey()
	must(t, err)
	asks, joined := make(chan Device, 4), make(chan Device, 4)
	bases := t.TempDir()
	// A device the owner knows is let back in once it shows its pass. Here a
	// known device that asks is answered yes, as the owner would.
	var self atomic.Pointer[Host]
	config := Config{Dir: dir, Project: "Nour", Key: key, MemberKey: members, Known: known,
		OnAsk: func(d Device) {
			asks <- d
			if known(d) {
				go func() { _ = self.Load().Answer(d.ID, true) }()
			}
		},
		OnJoined: func(d Device) { joined <- d },
		Base:     func(d Device) Base { return Base{Dir: filepath.Join(bases, d.ID)} }}
	listen := "127.0.0.1:0"
	for _, a := range adjust {
		a(&config, &listen)
	}
	host, err := Listen(listen, config)
	must(t, err)
	self.Store(host)
	t.Cleanup(func() { host.Close() })
	addr := net.JoinHostPort("127.0.0.1", strconv.Itoa(host.Port()))
	return host, Invite{V: 1, Project: "Nour", Addrs: []string{"127.0.0.1:1", addr}, Key: key}, asks, joined
}

func TestTheOwnerApprovesAndTheProjectArrives(t *testing.T) {
	host, invite, asks, joined := owner(t, func(Device) bool { return false })
	parent := t.TempDir()
	must(t, os.Mkdir(filepath.Join(parent, "Nour"), 0o755)) // the name is taken

	var waited sync.WaitGroup
	waited.Add(1)
	type result struct {
		folder string
		err    error
	}
	done := make(chan result, 1)
	go func() {
		joined, err := Join(context.Background(), invite, Device{ID: "dev-2", Name: "Sara's laptop"}, parent, waited.Done)
		done <- result{joined.Folder, err}
	}()
	device := <-asks
	waited.Wait()
	if device.Name != "Sara's laptop" || len(host.Asking()) != 1 {
		t.Fatalf("%+v %+v", device, host.Asking())
	}
	select {
	case <-done:
		t.Fatal("joined before the owner answered")
	case <-time.After(100 * time.Millisecond):
	}
	must(t, host.Answer("dev-2", true))
	got := <-done
	must(t, got.err)
	if got.folder != filepath.Join(parent, "Nour 2") {
		t.Errorf("folder %s", got.folder)
	}
	css, err := os.ReadFile(filepath.Join(got.folder, "site", "src", "index.css"))
	must(t, err)
	if string(css) != "body{}" {
		t.Error(string(css))
	}
	for _, left := range []string{".git", filepath.Join("site", "node_modules")} {
		if _, err := os.Stat(filepath.Join(got.folder, left)); !os.IsNotExist(err) {
			t.Errorf("%s was shared", left)
		}
	}
	if (<-joined).ID != "dev-2" || len(host.Asking()) != 0 {
		t.Error("the owner did not hear it joined")
	}
}

func TestTheOwnerSaysNo(t *testing.T) {
	host, invite, asks, _ := owner(t, func(Device) bool { return false })
	done := make(chan error, 1)
	go func() {
		_, err := Join(context.Background(), invite, Device{ID: "dev-3"}, t.TempDir(), func() {})
		done <- err
	}()
	<-asks
	must(t, host.Answer("dev-3", false))
	if err := <-done; !errors.Is(err, ErrDenied) {
		t.Errorf("%v", err)
	}
	if err := host.Answer("dev-3", true); !errors.Is(err, ErrNotWaiting) {
		t.Errorf("%v", err)
	}
}

func TestADeviceBackWithItsPassNeedsNoAnswer(t *testing.T) {
	_, invite, asks, _ := owner(t, func(d Device) bool { return d.ID == "dev-4" })
	first, err := Join(context.Background(), invite, Device{ID: "dev-4"}, t.TempDir(), func() {})
	must(t, err)
	<-asks
	if len(first.Invite.Pass) != 32 {
		t.Fatal("no pass for the device")
	}
	back := first.Invite
	back.Key = invite.Key
	joined, err := Join(context.Background(), back, Device{ID: "dev-4"}, t.TempDir(), func() { t.Error("asked again") })
	must(t, err)
	if _, err := os.Stat(filepath.Join(joined.Folder, "project.json")); err != nil {
		t.Error(err)
	}
	if len(asks) != 0 {
		t.Error("the owner was asked")
	}
}

func TestACopiedDeviceIDIsNotEnough(t *testing.T) {
	_, invite, asks, _ := owner(t, func(d Device) bool { return d.ID == "dev-s" })
	sara := Device{ID: "dev-s", Name: "Sara"}
	joined, err := Join(context.Background(), invite, sara, t.TempDir(), func() {})
	must(t, err)
	<-asks
	// Someone with the invite and Sara's id from team.json, but not her pass.
	copied := joined.Invite
	copied.Pass = nil
	if _, err := Sync(context.Background(), copied, sara, t.TempDir(), Base{Dir: t.TempDir()}); !errors.Is(err, ErrRejoin) {
		t.Errorf("synced without the pass: %v", err)
	}
	// With the members' key and someone else's pass, still no.
	copied.Pass, _ = NewKey()
	if _, err := Sync(context.Background(), copied, sara, t.TempDir(), Base{Dir: t.TempDir()}); !errors.Is(err, ErrRejoin) {
		t.Errorf("synced with a wrong pass: %v", err)
	}
	// A sync under the invite's key alone is refused too.
	byInvite := joined.Invite
	byInvite.Key = invite.Key
	if _, err := Sync(context.Background(), byInvite, sara, t.TempDir(), Base{Dir: t.TempDir()}); !errors.Is(err, ErrRejoin) {
		t.Errorf("synced with the invite's key: %v", err)
	}
}

func TestARecordedHelloIsRefused(t *testing.T) {
	host, invite, _, _ := owner(t, func(Device) bool { return false })
	conn, err := net.Dial("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(host.Port())))
	must(t, err)
	defer conn.Close()
	c := newChannel(conn, invite.Key)
	_, err = c.start()
	must(t, err)
	// The hello of an earlier connection carries that connection's session.
	nonce := make([]byte, 32)
	c.session = sessionOf(make([]byte, challengeSize), nonce)
	must(t, c.send(message{Kind: kindHello, Device: &Device{ID: "dev-r"}, Nonce: nonce}))
	c.session = nil
	if m, err := c.receive(5 * time.Second); err == nil {
		t.Errorf("the owner answered a recorded hello: %+v", m)
	}
	if len(host.Asking()) != 0 {
		t.Error("the owner was asked")
	}
}

func TestOnlyTheOwnerCanAnswerASync(t *testing.T) {
	// A computer with the members' key, but not this device's pass, answers.
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	must(t, err)
	defer listener.Close()
	key, _ := NewKey()
	go func() {
		conn, err := listener.Accept()
		if err != nil {
			return
		}
		defer conn.Close()
		c := newChannel(conn, key)
		challenge, _ := c.challenge()
		hello, err := c.receive(5 * time.Second)
		if err != nil {
			return
		}
		c.session = sessionOf(challenge, hello.Nonce)
		fake, _ := NewKey()
		_ = c.send(message{Kind: kindNeed, Proof: proofOf(fake, c.session, "owner")})
		_, _ = c.receive(5 * time.Second)
	}()
	pass, _ := NewKey()
	invite := Invite{V: 1, Addrs: []string{listener.Addr().String()}, Key: key, Pass: pass}
	dir := t.TempDir()
	write(t, dir, "notes.md", "mine")
	if _, err := Sync(context.Background(), invite, Device{ID: "dev-s"}, dir, Base{Dir: t.TempDir()}); !errors.Is(err, ErrNotOwner) {
		t.Errorf("took an answer from a computer that is not the owner's: %v", err)
	}
}

func TestAnInviteLinkNeverCarriesAPass(t *testing.T) {
	key, _ := NewKey()
	link := Invite{V: 1, Addrs: []string{"127.0.0.1:1"}, Key: key, Pass: key}.Link()
	back, err := ParseLink(link)
	must(t, err)
	if back.Pass != nil {
		t.Error("the pass went into the link")
	}
}

func TestTheWrongKeyGetsNothing(t *testing.T) {
	_, invite, asks, _ := owner(t, func(Device) bool { return true })
	invite.Key, _ = NewKey()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if _, err := Join(ctx, invite, Device{ID: "dev-5"}, t.TempDir(), func() {}); err == nil {
		t.Error("joined with the wrong key")
	}
	if len(asks) != 0 {
		t.Error("the owner was asked")
	}
}

func TestNoOneThere(t *testing.T) {
	key, _ := NewKey()
	_, err := Join(context.Background(), Invite{V: 1, Addrs: []string{"127.0.0.1:1"}, Key: key}, Device{ID: "x"}, t.TempDir(), func() {})
	if !errors.Is(err, ErrUnreachable) {
		t.Error(err)
	}
}

func TestATeammateKeepsUpWithWhereTheOwnerIs(t *testing.T) {
	i := Invite{Addrs: []string{"192.168.1.5:7000"}, Relay: "/dns4/old/tcp/1/p2p/x", Peer: "peer"}
	if i.Update(Reach{Addrs: []string{"192.168.1.5:7000"}, Relay: "/dns4/old/tcp/1/p2p/x", Peer: "peer"}) {
		t.Error("nothing changed, yet it said so")
	}
	if !i.Update(Reach{Addrs: []string{"10.0.0.9:7000", "not an address", ":7000"}, Relay: "", Peer: ""}) {
		t.Error("a new address was not taken")
	}
	if len(i.Addrs) != 1 || i.Addrs[0] != "10.0.0.9:7000" || i.Relay != "" || i.Peer != "peer" {
		t.Errorf("%+v", i)
	}
	if i.Update(Reach{Addrs: []string{"junk"}}) || len(i.Addrs) != 1 {
		t.Errorf("bad addresses replaced good ones: %+v", i)
	}
}
