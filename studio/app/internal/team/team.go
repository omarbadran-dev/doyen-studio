// Package team shares a project with a teammate's computer, with no account
// and no server in between.
//
// The owner makes an invite: a link (also shown as a QR code) that carries the
// owner's addresses and a fresh key. The key never leaves the invite, so only
// someone who has the invite can talk to the owner, and everything they say to
// each other is encrypted with it. The owner still approves each new device
// before anything of the project leaves their computer.
package team

import (
	"bufio"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"slices"
	"strings"
	"time"

	"golang.org/x/crypto/nacl/secretbox"
)

// LinkPrefix starts every invite link.
const LinkPrefix = "doyen://join#"

// Invite is what a teammate needs to join a project.
type Invite struct {
	V       int      `json:"v"`
	Project string   `json:"project"`         // its name, to show before joining
	Owner   string   `json:"owner"`           // the owner's computer, to show before joining
	Addrs   []string `json:"addrs"`           // where the owner listens, host:port
	Key     []byte   `json:"key"`             // 32 bytes
	Relay   string   `json:"relay,omitempty"` // a libp2p relay's multiaddr, for other networks
	Peer    string   `json:"peer,omitempty"`  // the owner's libp2p peer ID
	// Pass is this device's own secret, given by the owner when it joined.
	// Only a teammate's copy has it, kept in Studio's folder; never in a link.
	Pass []byte `json:"pass,omitempty"`
}

// NewKey makes a fresh key for an invite.
func NewKey() ([]byte, error) {
	key := make([]byte, 32)
	_, err := rand.Read(key)
	return key, err
}

// Link writes the invite as a link.
func (i Invite) Link() string {
	i.Pass = nil
	data, _ := json.Marshal(i)
	return LinkPrefix + base64.RawURLEncoding.EncodeToString(data)
}

// ErrBadLink is a link that is not a Doyen invite.
var ErrBadLink = errors.New("not a Doyen invite link")

// ParseLink reads an invite link, as pasted: spaces and line breaks around it
// do not matter.
func ParseLink(link string) (Invite, error) {
	link = strings.Join(strings.Fields(link), "")
	encoded, ok := strings.CutPrefix(link, LinkPrefix)
	if !ok {
		return Invite{}, ErrBadLink
	}
	data, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		return Invite{}, ErrBadLink
	}
	var invite Invite
	if json.Unmarshal(data, &invite) != nil || invite.V != 1 || len(invite.Key) != 32 || len(invite.Addrs) == 0 {
		return Invite{}, ErrBadLink
	}
	for _, addr := range invite.Addrs {
		if _, _, err := net.SplitHostPort(addr); err != nil {
			return Invite{}, ErrBadLink
		}
	}
	return invite, nil
}

// Device is one computer in a team.
type Device struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// Message kinds.
const (
	kindHello   = "hello"   // a device asks to join
	kindWait    = "wait"    // the owner has been asked
	kindWelcome = "welcome" // approved: the files follow
	kindDenied  = "denied"
	kindFile    = "file"
	kindDone    = "done"
	kindNeed    = "need" // the files the owner needs from the device
)

type message struct {
	Kind    string   `json:"kind"`
	Device  *Device  `json:"device,omitempty"`
	Project string   `json:"project,omitempty"`
	Path    string   `json:"path,omitempty"` // with slashes, inside the project
	Data    []byte   `json:"data,omitempty"`
	Files   int      `json:"files,omitempty"`
	Gone    bool     `json:"gone,omitempty"`   // the file was deleted
	Sync    bool     `json:"sync,omitempty"`   // a hello to sync, not to join
	Hashes  Hashes   `json:"hashes,omitempty"` // a folder's files, to sync
	Paths   []string `json:"paths,omitempty"`  // files asked for
	Key     []byte   `json:"key,omitempty"`
	Merged  []string `json:"merged,omitempty"` // after a sync: files changed on both, now merged
	Copies  []string `json:"copies,omitempty"` // after a sync: the other version, kept beside a file    // the members' key, sent once a device is in
	Reach   *Reach   `json:"reach,omitempty"`  // after a sync: where the owner's computer is now
	// The handshake. Nonce is the device's fresh half of the session; Session
	// is on every message, so one recorded earlier is refused; Proof shows
	// that the sender holds the device's pass; Pass is given once, on joining.
	Nonce   []byte `json:"nonce,omitempty"`
	Session []byte `json:"session,omitempty"`
	Proof   []byte `json:"proof,omitempty"`
	Pass    []byte `json:"pass,omitempty"`
	Why     string `json:"why,omitempty"` // with denied: "rejoin" when the device has to join again
}

// whyRejoin is a known device without a valid pass: it joined before devices
// had one, or the owner took it off the team. It has to join again.
const whyRejoin = "rejoin"

// sessionOf ties a connection's messages together: the owner's challenge,
// sent first on every connection, and the device's nonce.
func sessionOf(challenge, nonce []byte) []byte {
	sum := sha256.Sum256(slices.Concat([]byte("doyen team session v2\x00"), challenge, nonce))
	return sum[:]
}

// proofOf shows that who sends it holds pass, for this session only. role
// keeps the device's proof and the owner's apart.
func proofOf(pass, session []byte, role string) []byte {
	mac := hmac.New(sha256.New, pass)
	mac.Write([]byte(role + "\x00"))
	mac.Write(session)
	return mac.Sum(nil)
}

func validProof(pass, session, proof []byte, role string) bool {
	return len(pass) == 32 && len(proof) > 0 && hmac.Equal(proof, proofOf(pass, session, role))
}

// Reach is where a teammate finds the owner's computer: its addresses on
// the network, the relay for other networks, and its libp2p peer ID. The
// owner sends it with each sync, so a teammate keeps up when they change.
type Reach struct {
	Addrs []string `json:"addrs"`
	Relay string   `json:"relay,omitempty"`
	Peer  string   `json:"peer,omitempty"`
}

// Update puts reach into the invite a teammate syncs with, and tells whether
// anything changed. Addresses that don't look like host:port are left out,
// and an empty list keeps the old one.
func (i *Invite) Update(reach Reach) bool {
	var addrs []string
	for _, a := range reach.Addrs {
		if host, port, err := net.SplitHostPort(a); err == nil && host != "" && port != "" && len(addrs) < 16 {
			addrs = append(addrs, a)
		}
	}
	changed := false
	if len(addrs) > 0 && !slices.Equal(addrs, i.Addrs) {
		i.Addrs, changed = addrs, true
	}
	if len(reach.Relay) < 1024 && reach.Relay != i.Relay {
		i.Relay, changed = reach.Relay, true
	}
	if reach.Peer != "" && len(reach.Peer) < 128 && reach.Peer != i.Peer {
		i.Peer, changed = reach.Peer, true
	}
	return changed
}

// maxMessage is the biggest message either side accepts: a file of up to
// MaxFile, base64 inside JSON, and a little more.
const maxMessage = MaxFile*4/3 + 4096

// MaxFile is the biggest file that is shared. Bigger ones stay behind.
const MaxFile = 64 << 20

// channel sends and receives messages sealed with the invite's key.
// The first message picks the key: the invite's, or the members' key that a
// device gets once it is in, so a new link does not lock out the team.
type channel struct {
	conn  net.Conn
	key   [32]byte
	other [][32]byte // keys the first message may also be sealed with
	in    *bufio.Reader
	// session is on every message once the handshake is done; a message with
	// another one was recorded on an earlier connection.
	session []byte
	// first is the biggest first message accepted, before anyone is known.
	first uint32
}

// challengeSize is the owner's challenge, sent in the clear on connecting.
const challengeSize = 32

// firstMessage bounds the hello, which carries the device's file list.
const firstMessage = 32 << 20

// challenge sends the owner's fresh challenge, first thing on a connection.
func (c *channel) challenge() ([]byte, error) {
	challenge := make([]byte, challengeSize)
	if _, err := rand.Read(challenge); err != nil {
		return nil, err
	}
	_ = c.conn.SetWriteDeadline(time.Now().Add(30 * time.Second))
	_, err := c.conn.Write(challenge)
	return challenge, err
}

// start reads the owner's challenge and makes this device's half of the
// session. It returns the nonce to send in the hello.
func (c *channel) start() ([]byte, error) {
	challenge := make([]byte, challengeSize)
	_ = c.conn.SetReadDeadline(time.Now().Add(30 * time.Second))
	if _, err := io.ReadFull(c.in, challenge); err != nil {
		return nil, err
	}
	nonce := make([]byte, 32)
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	c.session = sessionOf(challenge, nonce)
	return nonce, nil
}

// errStale is a message from another connection: recorded and sent again.
var errStale = errors.New("a message that does not belong to this connection")

func newChannel(conn net.Conn, key []byte, others ...[]byte) *channel {
	c := &channel{conn: conn, in: bufio.NewReader(conn)}
	copy(c.key[:], key)
	for _, other := range others {
		if len(other) == 32 {
			c.other = append(c.other, [32]byte(other))
		}
	}
	return c
}

func (c *channel) send(m message) error {
	if c.session != nil {
		m.Session = c.session
	}
	plain, err := json.Marshal(m)
	if err != nil {
		return err
	}
	var nonce [24]byte
	if _, err := rand.Read(nonce[:]); err != nil {
		return err
	}
	sealed := secretbox.Seal(nonce[:], plain, &nonce, &c.key)
	frame := binary.BigEndian.AppendUint32(nil, uint32(len(sealed)))
	_ = c.conn.SetWriteDeadline(time.Now().Add(2 * time.Minute))
	_, err = c.conn.Write(append(frame, sealed...))
	return err
}

// errNotTheKey is a message that was not sealed with the invite's key.
var errNotTheKey = errors.New("this device does not have the invite's key")

func (c *channel) receive(wait time.Duration) (message, error) {
	_ = c.conn.SetReadDeadline(time.Now().Add(wait))
	var size [4]byte
	if _, err := io.ReadFull(c.in, size[:]); err != nil {
		return message{}, err
	}
	n := binary.BigEndian.Uint32(size[:])
	limit := uint32(maxMessage)
	if c.first > 0 {
		limit, c.first = c.first, 0
	}
	if n < 24+secretbox.Overhead || n > limit {
		return message{}, fmt.Errorf("a message of %d bytes", n)
	}
	sealed := make([]byte, n)
	if _, err := io.ReadFull(c.in, sealed); err != nil {
		return message{}, err
	}
	var nonce [24]byte
	copy(nonce[:], sealed)
	plain, ok := secretbox.Open(nil, sealed[24:], &nonce, &c.key)
	for _, other := range c.other {
		if ok {
			break
		}
		if plain, ok = secretbox.Open(nil, sealed[24:], &nonce, &other); ok {
			c.key = other
		}
	}
	c.other = nil
	if !ok {
		return message{}, errNotTheKey
	}
	var m message
	if err := json.Unmarshal(plain, &m); err != nil {
		return message{}, err
	}
	if c.session != nil && !hmac.Equal(m.Session, c.session) {
		return message{}, errStale
	}
	return m, nil
}
