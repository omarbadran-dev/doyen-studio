package team

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"net"
	"strings"
	"time"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/crypto"
	"github.com/libp2p/go-libp2p/core/host"
	"github.com/libp2p/go-libp2p/core/network"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/libp2p/go-libp2p/p2p/protocol/circuitv2/client"
	relayv2 "github.com/libp2p/go-libp2p/p2p/protocol/circuitv2/relay"
	ma "github.com/multiformats/go-multiaddr"
)

// Computers on different networks meet through go-libp2p. The owner's Studio
// holds a reservation at a circuit relay; a teammate reaches it through that
// relay, and both then try to punch through their routers (DCUtR) for a
// direct line. libp2p encrypts the connection, and every message on it is
// sealed with the team's key as well, so the relay sees noise.

// protocolID is the stream a teammate opens to the owner.
const protocolID = "/doyen/team/1"

// Room is the name a key goes by on the local network. It does not reveal the
// key.
func Room(key []byte) string {
	sum := sha256.Sum256(append([]byte("doyen-room\x00"), key...))
	return hex.EncodeToString(sum[:16])
}

// NewIdentity makes the private key a computer goes by on libp2p, kept so its
// peer ID stays the same.
func NewIdentity() ([]byte, error) {
	sk, _, err := crypto.GenerateEd25519Key(nil)
	if err != nil {
		return nil, err
	}
	return crypto.MarshalPrivateKey(sk)
}

// PeerID is the ID an identity goes by.
func PeerID(identity []byte) (string, error) {
	sk, err := crypto.UnmarshalPrivateKey(identity)
	if err != nil {
		return "", err
	}
	id, err := peer.IDFromPrivateKey(sk)
	return id.String(), err
}

// ParseRelay checks a relay's address: a multiaddr that ends in its peer ID,
// such as /ip4/203.0.113.5/tcp/7447/p2p/12D3KooW….
func ParseRelay(addr string) (peer.AddrInfo, error) {
	m, err := ma.NewMultiaddr(addr)
	if err != nil {
		return peer.AddrInfo{}, err
	}
	info, err := peer.AddrInfoFromP2pAddr(m)
	if err != nil {
		return peer.AddrInfo{}, fmt.Errorf("the relay's address needs its /p2p/ ID at the end: %w", err)
	}
	return *info, nil
}

// StartRelay runs a circuit relay that carries teams' connections with no
// limit on time or data, listening on TCP and QUIC on port. identity keeps
// its peer ID the same from run to run; nil makes a new one. public, when
// set, is the server's address on the internet (an IP or a domain name), for
// servers that don't see it themselves, such as most cloud servers.
func StartRelay(listen string, port int, identity []byte, public string) (host.Host, error) {
	if identity == nil {
		var err error
		if identity, err = NewIdentity(); err != nil {
			return nil, err
		}
	}
	sk, err := crypto.UnmarshalPrivateKey(identity)
	if err != nil {
		return nil, err
	}
	return libp2p.New(
		libp2p.Identity(sk),
		libp2p.ListenAddrStrings(
			fmt.Sprintf("/ip4/%s/tcp/%d", listen, port),
			fmt.Sprintf("/ip4/%s/udp/%d/quic-v1", listen, port),
		),
		libp2p.ForceReachabilityPublic(),
		libp2p.EnableRelayService(relayv2.WithInfiniteLimits()),
		libp2p.AddrsFactory(publicFirst(public)),
	)
}

// publicFirst adds the public address to the relay's own addresses: each
// address it listens on, with the public one in place of its IP. With no
// public address, the addresses stay as they are.
func publicFirst(public string) func([]ma.Multiaddr) []ma.Multiaddr {
	head, err := publicPart(public)
	if public == "" || err != nil {
		return func(addrs []ma.Multiaddr) []ma.Multiaddr { return addrs }
	}
	return func(addrs []ma.Multiaddr) []ma.Multiaddr {
		var out []ma.Multiaddr
		seen := map[string]bool{}
		for _, addr := range addrs {
			first, rest := ma.SplitFirst(addr)
			if first == nil || (first.Protocol().Code != ma.P_IP4 && first.Protocol().Code != ma.P_IP6) {
				continue
			}
			if joined := ma.Join(head, rest); !seen[joined.String()] {
				seen[joined.String()] = true
				out = append(out, joined)
			}
		}
		return append(out, addrs...)
	}
}

// RelayAddrs is what to put in Studio's Team card for this relay, the public
// addresses first.
func RelayAddrs(node host.Host, public string) []string {
	var first, rest []string
	head, _ := publicPart(public)
	for _, addr := range node.Addrs() {
		full := fmt.Sprintf("%s/p2p/%s", addr, node.ID())
		if public != "" && head != nil && strings.HasPrefix(addr.String(), head.String()+"/") {
			first = append(first, full)
		} else {
			rest = append(rest, full)
		}
	}
	return append(first, rest...)
}

// publicPart is the first part of a multiaddr for an IP or a domain name.
func publicPart(public string) (*ma.Component, error) {
	kind := "dns"
	if ip := net.ParseIP(public); ip != nil {
		kind = "ip6"
		if ip.To4() != nil {
			kind = "ip4"
		}
	}
	return ma.NewComponent(kind, public)
}

// newPeer is a libp2p host for one side of a team.
func newPeer(identity []byte) (host.Host, error) {
	options := []libp2p.Option{
		libp2p.ListenAddrStrings("/ip4/0.0.0.0/tcp/0", "/ip4/0.0.0.0/udp/0/quic-v1", "/ip6/::/tcp/0", "/ip6/::/udp/0/quic-v1"),
		libp2p.EnableRelay(),
		libp2p.EnableHolePunching(),
		libp2p.NATPortMap(),
	}
	if identity != nil {
		sk, err := crypto.UnmarshalPrivateKey(identity)
		if err != nil {
			return nil, err
		}
		options = append(options, libp2p.Identity(sk))
	}
	return libp2p.New(options...)
}

// useP2P keeps the owner reachable through the relay until stop closes: it
// answers teammates' streams and renews its reservation at the relay.
func (h *Host) useP2P(stop chan struct{}) {
	relay, err := ParseRelay(h.Relay)
	if err != nil {
		log.Printf("team relay: %v", err)
		return
	}
	node, err := newPeer(h.Identity)
	if err != nil {
		log.Printf("team relay: %v", err)
		return
	}
	defer node.Close()
	node.SetStreamHandler(protocolID, func(s network.Stream) {
		conn := streamConn{Stream: s}
		defer conn.Close()
		if err := h.welcome(newChannel(conn, h.Key, h.MemberKey)); err != nil && !errors.Is(err, errNotTheKey) {
			log.Printf("team: %v", err)
		}
	})
	wait := time.Second
	for {
		next := wait
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		err := node.Connect(ctx, relay)
		var reservation *client.Reservation
		if err == nil {
			reservation, err = client.Reserve(ctx, node, relay)
		}
		cancel()
		if err != nil {
			log.Printf("team relay: %v", err)
			wait = min(wait*2, time.Minute)
		} else {
			wait = time.Second
			// Renew a little before it runs out.
			next = max(time.Until(reservation.Expiration)-time.Minute, 10*time.Second)
		}
		select {
		case <-stop:
			return
		case <-time.After(next):
		}
	}
}

// directWait is how long a teammate waits for a direct line after meeting
// the owner through the relay, before it settles for the relay.
var directWait = 4 * time.Second

// dialP2P reaches the owner through the invite's relay, directly when hole
// punching gets through.
func dialP2P(ctx context.Context, invite Invite) (net.Conn, error) {
	relay, err := ParseRelay(invite.Relay)
	if err != nil {
		return nil, err
	}
	owner, err := peer.Decode(invite.Peer)
	if err != nil {
		return nil, err
	}
	circuit, err := ma.NewMultiaddr(fmt.Sprintf("/p2p/%s/p2p-circuit/p2p/%s", relay.ID, owner))
	if err != nil {
		return nil, err
	}
	node, err := newPeer(nil)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	if err := node.Connect(ctx, relay); err != nil {
		node.Close()
		return nil, err
	}
	if err := node.Connect(ctx, peer.AddrInfo{ID: owner, Addrs: []ma.Multiaddr{circuit}}); err != nil {
		node.Close()
		return nil, err
	}
	// Hole punching starts on its own once the two meet; give it a moment.
	for deadline := time.Now().Add(directWait); time.Now().Before(deadline); {
		if direct(node, owner) {
			break
		}
		select {
		case <-ctx.Done():
		case <-time.After(200 * time.Millisecond):
		}
	}
	s, err := node.NewStream(network.WithAllowLimitedConn(ctx, "doyen team"), owner, protocolID)
	if err != nil {
		node.Close()
		return nil, err
	}
	return streamConn{Stream: s, node: node}, nil
}

// direct says whether a node has a line to a peer that is not through a relay.
func direct(node host.Host, id peer.ID) bool {
	for _, conn := range node.Network().ConnsToPeer(id) {
		if _, err := conn.RemoteMultiaddr().ValueForProtocol(ma.P_CIRCUIT); err != nil {
			return true
		}
	}
	return false
}

// streamConn lets a libp2p stream carry a team channel.
type streamConn struct {
	network.Stream
	node host.Host // closed with the stream, on the teammate's side
}

func (c streamConn) Close() error {
	err := c.Stream.Close()
	if c.node != nil {
		c.node.Close()
	}
	return err
}

func (c streamConn) LocalAddr() net.Addr  { return p2pAddr(c.Conn().LocalPeer()) }
func (c streamConn) RemoteAddr() net.Addr { return p2pAddr(c.Conn().RemotePeer()) }

type p2pAddr peer.ID

func (a p2pAddr) Network() string { return "libp2p" }
func (a p2pAddr) String() string  { return peer.ID(a).String() }
