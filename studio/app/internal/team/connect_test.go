package team

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/libp2p/go-libp2p/core/host"
	"github.com/libp2p/go-libp2p/core/peer"
	ma "github.com/multiformats/go-multiaddr"
)

// TestARelayJoinsTwoNetworks: the owner's addresses cannot be reached, as
// from another network, so joining and syncing go through a libp2p relay.
func TestARelayJoinsTwoNetworks(t *testing.T) {
	defer func(wait time.Duration) { directWait = wait }(directWait)
	directWait = 0 // no router to punch through here
	relay, relayAddr := startRelay(t)
	identity, err := NewIdentity()
	must(t, err)
	ownerID, err := PeerID(identity)
	must(t, err)
	host, invite, _, _ := owner(t, func(Device) bool { return true }, func(c *Config, _ *string) {
		c.Relay, c.Identity = relayAddr, identity
	})
	must(t, os.WriteFile(filepath.Join(host.Dir, "brief.md"), []byte("a secret brief"), 0o644))
	invite.Addrs, invite.Relay, invite.Peer = []string{"127.0.0.1:1"}, relayAddr, ownerID
	waitForReservation(t, relay, ownerID)

	sara := Device{ID: "dev-s", Name: "Sara"}
	joined, err := Join(context.Background(), invite, sara, t.TempDir(), func() {})
	must(t, err)
	if got, _ := os.ReadFile(filepath.Join(joined.Folder, "brief.md")); string(got) != "a secret brief" {
		t.Fatalf("brief: %q", got)
	}
	// A teammate syncs through the relay with the members' key.
	if joined.Invite.Relay != relayAddr || joined.Invite.Peer != ownerID {
		t.Fatal("the relay was not kept for syncing")
	}
	must(t, os.WriteFile(filepath.Join(joined.Folder, "notes.md"), []byte("from Sara"), 0o644))
	base := Base{Dir: t.TempDir()}
	must(t, base.Save(joined.Folder, joined.Hashes))
	report, err := Sync(context.Background(), joined.Invite, sara, joined.Folder, base)
	must(t, err)
	if got, _ := os.ReadFile(filepath.Join(host.Dir, "notes.md")); string(got) != "from Sara" || len(report.Sent) != 1 {
		t.Errorf("notes: %+v", report)
	}

	// A peer the relay holds no reservation for.
	stranger := invite
	other, err := NewIdentity()
	must(t, err)
	stranger.Peer, _ = PeerID(other)
	if conn, err := dialP2P(context.Background(), stranger); err == nil {
		conn.Close()
		t.Error("reached a peer that is not at the relay")
	}
	if _, err := ParseRelay("127.0.0.1:7447"); err == nil {
		t.Error("took a relay address with no peer ID")
	}
}

// TestOneNetworkWithTheInternetOff: the address in the invite is stale, and
// there is no relay; the owner is found on the local network by mDNS.
func TestOneNetworkWithTheInternetOff(t *testing.T) {
	ips := localIPs()
	if len(ips) == 0 || ips[0].IsLoopback() {
		t.Skip("no network here")
	}
	_, invite, _, _ := owner(t, func(Device) bool { return true }, func(c *Config, listen *string) { c.Local, *listen = true, ":0" })
	invite.Addrs = []string{"127.0.0.1:1"}
	found := findLocal(context.Background(), Room(invite.Key), 2*time.Second)
	if len(found) == 0 {
		t.Skip("multicast does not reach this machine's own announcements here")
	}
	joined, err := Join(context.Background(), invite, Device{ID: "dev-l"}, t.TempDir(), func() {})
	must(t, err)
	if _, err := os.Stat(filepath.Join(joined.Folder, "project.json")); err != nil {
		t.Error(err)
	}
	if other := findLocal(context.Background(), Room(make([]byte, 32)), time.Second); len(other) != 0 {
		t.Errorf("found another room: %v", other)
	}
}

// startRelay runs a libp2p relay on this machine and gives its address.
func startRelay(t *testing.T) (host.Host, string) {
	t.Helper()
	relay, err := StartRelay("127.0.0.1", 0, nil, "")
	must(t, err)
	t.Cleanup(func() { relay.Close() })
	for _, addr := range relay.Addrs() {
		if _, err := addr.ValueForProtocol(ma.P_TCP); err == nil {
			return relay, addr.String() + "/p2p/" + relay.ID().String()
		}
	}
	t.Fatal("the relay has no TCP address")
	return nil, ""
}

// waitForReservation waits until the owner holds a slot at the relay.
func waitForReservation(t *testing.T, relay host.Host, owner string) {
	t.Helper()
	id, err := peer.Decode(owner)
	must(t, err)
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if len(relay.Network().ConnsToPeer(id)) > 0 {
			time.Sleep(300 * time.Millisecond) // the reservation follows the connection
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatal("the owner never reached the relay")
}

func TestARelayOnACloudServerGivesItsPublicAddress(t *testing.T) {
	for public, want := range map[string]string{
		"203.0.113.5":       "/ip4/203.0.113.5/",
		"2001:db8::7":       "/ip6/2001:db8::7/",
		"relay.example.com": "/dns/relay.example.com/",
	} {
		relay, err := StartRelay("127.0.0.1", 0, nil, public)
		if err != nil {
			t.Fatal(err)
		}
		addrs := RelayAddrs(relay, public)
		if len(addrs) != 4 || !strings.HasPrefix(addrs[0], want) || !strings.HasPrefix(addrs[1], want) {
			t.Errorf("%s: addresses %v, want %s first", public, addrs, want)
		}
		// The address it prints is one Studio takes.
		if _, err := ParseRelay(addrs[0]); err != nil {
			t.Errorf("%s: Studio refuses %s: %v", public, addrs[0], err)
		}
		// The addresses it listens on stay, for teams on the server's own network.
		if !strings.HasPrefix(addrs[3], "/ip4/127.0.0.1/") {
			t.Errorf("%s: the listening address is gone: %v", public, addrs)
		}
		relay.Close()
	}
	plain, err := StartRelay("127.0.0.1", 0, nil, "")
	if err != nil {
		t.Fatal(err)
	}
	defer plain.Close()
	for _, addr := range RelayAddrs(plain, "") {
		if !strings.HasPrefix(addr, "/ip4/127.0.0.1/") {
			t.Errorf("with no public address, %v was added", addr)
		}
	}
}
