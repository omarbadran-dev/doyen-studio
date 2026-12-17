package team

import (
	"context"
	"io"
	"log"
	"net"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/hashicorp/mdns"
)

// On one network, teammates find the owner's Studio by mDNS, with no server
// and no internet: the owner announces the rooms it answers for, and a
// teammate asks who answers for its own. This finds the owner again after
// its address changes, as one does when a laptop moves between networks.

const localService = "_doyen-team._tcp"

// announce tells the local network that this computer answers for the rooms.
func announce(port int, rooms []string) (func(), error) {
	host, _ := os.Hostname()
	txt := make([]string, 0, len(rooms))
	for _, room := range rooms {
		txt = append(txt, "room="+room)
	}
	// The instance name is a room, not the computer's name, so the network
	// does not learn whose project it is.
	service, err := mdns.NewMDNSService(rooms[0][:12], localService, "", sanitizeHost(host)+".", port, localIPs(), txt)
	if err != nil {
		return nil, err
	}
	server, err := mdns.NewServer(&mdns.Config{Zone: service, Logger: quietLogger})
	if err != nil {
		return nil, err
	}
	return func() { server.Shutdown() }, nil
}

// findLocal asks the local network for the computers that answer for room.
func findLocal(ctx context.Context, room string, wait time.Duration) []string {
	entries := make(chan *mdns.ServiceEntry, 16)
	var found []string
	done := make(chan struct{})
	go func() {
		defer close(done)
		for entry := range entries {
			if !answersFor(entry.InfoFields, room) {
				continue
			}
			for _, ip := range []net.IP{entry.AddrV4, entry.AddrV6} {
				if ip != nil {
					found = append(found, net.JoinHostPort(ip.String(), strconv.Itoa(entry.Port)))
				}
			}
		}
	}()
	params := mdns.DefaultParams(localService)
	params.Entries, params.Timeout, params.Logger = entries, wait, quietLogger
	params.DisableIPv6 = true
	if err := mdns.QueryContext(ctx, params); err != nil {
		log.Printf("team: looking on the network: %v", err)
	}
	close(entries)
	<-done
	return found
}

func answersFor(fields []string, room string) bool {
	for _, field := range fields {
		if field == "room="+room {
			return true
		}
	}
	return false
}

// localIPs are this computer's addresses on its networks.
func localIPs() []net.IP {
	var ips, loop []net.IP
	addrs, _ := net.InterfaceAddrs()
	for _, address := range addrs {
		ip, _, err := net.ParseCIDR(address.String())
		switch {
		case err != nil || ip.To4() == nil || ip.IsLinkLocalUnicast():
		case ip.IsLoopback():
			loop = append(loop, ip)
		default:
			ips = append(ips, ip)
		}
	}
	if len(ips) == 0 {
		return loop
	}
	return ips
}

// sanitizeHost keeps a host name to the letters mDNS allows.
func sanitizeHost(host string) string {
	host = strings.Map(func(r rune) rune {
		if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '-' {
			return r
		}
		return -1
	}, host)
	if host == "" {
		return "doyen"
	}
	return host
}

var quietLogger = log.New(io.Discard, "", 0)
