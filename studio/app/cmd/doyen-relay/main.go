// Command doyen-relay is a libp2p circuit relay for Doyen teams on different
// networks. Studios meet through it and then try to connect directly; when
// they can't, it carries their connection, which it cannot read. It keeps its
// key in a file, so its address stays the same from run to run.
//
//	doyen-relay -port 7447 -key relay.key -public relay.example.com
//
// It prints the address to put in Studio's Team card. -public is the server's
// address on the internet, when the server doesn't see it itself, as on most
// cloud servers. docs/relay.md has the steps to run one.
package main

import (
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"os"
	"os/signal"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/team"
)

func main() {
	listen := flag.String("listen", "0.0.0.0", "the IPv4 address to listen on")
	port := flag.Int("port", 7447, "the TCP and UDP port")
	keyFile := flag.String("key", "doyen-relay.key", "where the relay keeps its key")
	public := flag.String("public", "", "the server's address on the internet, an IP or a domain name, if the server doesn't see it itself")
	flag.Parse()

	key, err := os.ReadFile(*keyFile)
	if errors.Is(err, fs.ErrNotExist) {
		if key, err = team.NewIdentity(); err == nil {
			err = os.WriteFile(*keyFile, key, 0o600)
		}
	}
	if err != nil {
		log.Fatal(err)
	}
	node, err := team.StartRelay(*listen, *port, key, *public)
	if err != nil {
		log.Fatal(err)
	}
	defer node.Close()
	fmt.Println("doyen-relay is running. Put the first of these in Studio's Team card:")
	for _, addr := range team.RelayAddrs(node, *public) {
		fmt.Println("  " + addr)
	}
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt)
	<-stop
}
