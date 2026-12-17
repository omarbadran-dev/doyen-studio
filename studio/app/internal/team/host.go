package team

import (
	"errors"
	"log"
	"net"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// approvalWait is how long a device waits for the owner to answer.
const approvalWait = 10 * time.Minute

// skipped are folders that never leave the owner's computer: they are big,
// rebuilt on each computer, or Git's own.
var skipped = map[string]bool{".git": true, "node_modules": true, "dist": true, ".next": true, ".cache": true}

// Config is what a Host shares, and who it tells.
type Config struct {
	Dir     string
	Project string // its name
	Key     []byte
	// MemberKey lets devices already in sync after the invite's key changes.
	MemberKey []byte
	Known     func(Device) bool        // approved before
	OnAsk     func(Device)             // a new device waits for an answer
	OnJoined  func(Device)             // a device got the project
	OnSynced  func(Device, SyncReport) // a device brought its copy in step
	Base      func(Device) Base        // what both had after the last sync with a device
	Relay     string                   // a libp2p relay's multiaddr, for teammates on other networks
	Identity  []byte                   // this computer's libp2p key, so its peer ID stays the same
	Local     bool                     // tell the local network, by mDNS, where to find this project
	Reach     func() Reach             // where the team finds this computer now, sent with each sync
}

// Host shares one project folder with the devices its owner approves.
type Host struct {
	Config
	listener net.Listener
	mu       sync.Mutex
	waiting  map[string]chan bool
	asking   map[string]Device
	syncing  sync.Mutex // one sync at a time changes the folder
	stop     chan struct{}
	unlocal  func()
}

// Listen starts sharing on addr, such as ":0" for any free port on every
// network.
func Listen(addr string, config Config) (*Host, error) {
	listener, err := net.Listen("tcp", addr)
	if err != nil {
		return nil, err
	}
	h := &Host{Config: config, listener: listener, waiting: map[string]chan bool{}, asking: map[string]Device{}, stop: make(chan struct{})}
	go h.serve()
	rooms := []string{Room(config.Key)}
	if len(config.MemberKey) == 32 {
		rooms = append(rooms, Room(config.MemberKey))
	}
	if config.Local {
		if unlocal, err := announce(h.Port(), rooms); err == nil {
			h.unlocal = unlocal
		} else {
			log.Printf("team: announcing on the network: %v", err)
		}
	}
	if config.Relay != "" && config.Identity != nil {
		go h.useP2P(h.stop)
	}
	return h, nil
}

// Port is the port the host listens on.
func (h *Host) Port() int { return h.listener.Addr().(*net.TCPAddr).Port }

// Close stops sharing. Devices still waiting are turned away.
func (h *Host) Close() error {
	h.mu.Lock()
	for id, answer := range h.waiting {
		close(answer)
		delete(h.waiting, id)
	}
	h.asking = map[string]Device{}
	if h.stop != nil {
		close(h.stop)
		h.stop = nil
	}
	if h.unlocal != nil {
		h.unlocal()
		h.unlocal = nil
	}
	h.mu.Unlock()
	return h.listener.Close()
}

// Asking lists the devices waiting for the owner's answer.
func (h *Host) Asking() []Device {
	h.mu.Lock()
	defer h.mu.Unlock()
	list := make([]Device, 0, len(h.asking))
	for _, device := range h.asking {
		list = append(list, device)
	}
	return list
}

// ErrNotWaiting is an answer for a device that is not waiting.
var ErrNotWaiting = errors.New("that device is not waiting")

// Answer lets the device in, or turns it away.
func (h *Host) Answer(id string, yes bool) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	answer, ok := h.waiting[id]
	if !ok {
		return ErrNotWaiting
	}
	answer <- yes
	delete(h.waiting, id)
	delete(h.asking, id)
	return nil
}

func (h *Host) serve() {
	for {
		conn, err := h.listener.Accept()
		if err != nil {
			return
		}
		go func() {
			defer conn.Close()
			if err := h.welcome(newChannel(conn, h.Key, h.MemberKey)); err != nil && !errors.Is(err, errNotTheKey) {
				log.Printf("team: %v", err)
			}
		}()
	}
}

func (h *Host) welcome(c *channel) error {
	hello, err := c.receive(30 * time.Second)
	if err != nil {
		return err
	}
	if hello.Kind != kindHello || hello.Device == nil || hello.Device.ID == "" {
		return errors.New("no hello")
	}
	device := Device{ID: clean(hello.Device.ID, 64), Name: clean(hello.Device.Name, 80)}
	if device.Name == "" {
		device.Name = device.ID
	}
	if hello.Sync {
		if !h.Known(device) {
			return c.send(message{Kind: kindDenied})
		}
		return h.sync(c, device, hello.Hashes)
	}
	if !h.Known(device) {
		if err := c.send(message{Kind: kindWait}); err != nil {
			return err
		}
		if !h.ask(device) {
			return c.send(message{Kind: kindDenied})
		}
	}
	if err := c.send(message{Kind: kindWelcome, Project: h.Project}); err != nil {
		return err
	}
	h.syncing.Lock()
	defer h.syncing.Unlock()
	hashes, err := Manifest(h.Dir)
	if err != nil {
		return err
	}
	for rel := range hashes {
		data, err := os.ReadFile(filepath.Join(h.Dir, filepath.FromSlash(rel)))
		if err != nil {
			return err
		}
		if err := c.send(message{Kind: kindFile, Path: rel, Data: data}); err != nil {
			return err
		}
	}
	if err := h.Base(device).Save(h.Dir, hashes); err != nil {
		return err
	}
	if err := c.send(message{Kind: kindDone, Files: len(hashes), Hashes: hashes, Key: h.MemberKey}); err != nil {
		return err
	}
	h.OnJoined(device)
	return nil
}

// ask waits for the owner to answer, and says whether they let the device in.
func (h *Host) ask(device Device) bool {
	answer := make(chan bool, 1)
	h.mu.Lock()
	if old, ok := h.waiting[device.ID]; ok {
		close(old) // the same device asked again: only the newest waits
	}
	h.waiting[device.ID] = answer
	h.asking[device.ID] = device
	h.mu.Unlock()
	h.OnAsk(device)
	select {
	case yes := <-answer:
		return yes
	case <-time.After(approvalWait):
		h.mu.Lock()
		if h.waiting[device.ID] == answer {
			delete(h.waiting, device.ID)
			delete(h.asking, device.ID)
		}
		h.mu.Unlock()
		return false
	}
}

// clean keeps a name short and printable.
func clean(s string, max int) string {
	s = strings.Map(func(r rune) rune {
		if r < ' ' || r == 0x7f {
			return -1
		}
		return r
	}, strings.TrimSpace(s))
	if runes := []rune(s); len(runes) > max {
		s = string(runes[:max])
	}
	return s
}

// Addrs lists this computer's addresses for an invite, on port: the private
// network ones first, then the rest, and loopback only when there is nothing
// else.
func Addrs(port int) []string {
	var private, public, loop []string
	interfaces, _ := net.InterfaceAddrs()
	for _, address := range interfaces {
		ip, _, err := net.ParseCIDR(address.String())
		if err != nil || ip.IsLinkLocalUnicast() || ip.IsMulticast() {
			continue
		}
		hostPort := net.JoinHostPort(ip.String(), strconv.Itoa(port))
		switch {
		case ip.IsLoopback():
			loop = append(loop, hostPort)
		case ip.IsPrivate():
			private = append(private, hostPort)
		default:
			public = append(public, hostPort)
		}
	}
	list := append(private, public...)
	if len(list) == 0 {
		list = loop
	}
	if len(list) > 6 {
		list = list[:6]
	}
	return list
}
