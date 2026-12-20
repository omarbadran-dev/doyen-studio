package team

import (
	"context"
	"errors"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// ErrDenied is the owner turning the device away, or not answering in time.
var ErrDenied = errors.New("the owner did not let this device in")

// ErrUnreachable is an invite whose owner could not be reached.
var ErrUnreachable = errors.New("could not reach the owner's computer")

// Joined is what a device has once it is in.
type Joined struct {
	Folder string // the project's new folder
	Hashes Hashes // the files both had then, the base for the first sync
	Invite Invite // the invite to sync with, its key the members' key
}

// Join asks the owner in the invite to let this device in, and once they do,
// copies the project into a new folder under parent. waiting is called when
// the owner has been asked.
func Join(ctx context.Context, invite Invite, device Device, parent string, waiting func()) (Joined, error) {
	conn, err := dial(ctx, invite)
	if err != nil {
		return Joined{}, err
	}
	defer conn.Close()
	stop := context.AfterFunc(ctx, func() { conn.Close() })
	defer stop()

	c := newChannel(conn, invite.Key)
	nonce, err := c.start()
	if err != nil {
		return Joined{}, err
	}
	hello := message{Kind: kindHello, Device: &device, Nonce: nonce}
	if len(invite.Pass) == 32 {
		hello.Proof = proofOf(invite.Pass, c.session, "device")
	}
	if err := c.send(hello); err != nil {
		return Joined{}, err
	}
	answer, err := c.receive(30 * time.Second)
	if err == nil && answer.Kind == kindWait {
		waiting()
		answer, err = c.receive(approvalWait + time.Minute)
	}
	switch {
	case err != nil && ctx.Err() != nil:
		return Joined{}, ctx.Err()
	case err != nil:
		return Joined{}, err
	case answer.Kind == kindDenied:
		return Joined{}, ErrDenied
	case answer.Kind != kindWelcome:
		return Joined{}, errors.New("the owner's computer answered something unexpected")
	}

	folder, err := newFolder(parent, answer.Project)
	if err != nil {
		return Joined{}, err
	}
	for {
		m, err := c.receive(2 * time.Minute)
		if err != nil {
			return Joined{}, err
		}
		switch m.Kind {
		case kindDone:
			if len(m.Key) == 32 {
				invite.Key = m.Key
			}
			invite.Pass = m.Pass
			return Joined{Folder: folder, Hashes: m.Hashes, Invite: invite}, nil
		case kindFile:
			target, ok := inside(folder, m.Path)
			if !ok {
				continue // never outside the new folder
			}
			if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
				return Joined{}, err
			}
			if err := os.WriteFile(target, m.Data, 0o644); err != nil {
				return Joined{}, err
			}
		}
	}
}

// newFolder makes a folder for the project under parent, named after it, and
// numbered when that name is taken.
func newFolder(parent, project string) (string, error) {
	name := strings.Map(func(r rune) rune {
		if strings.ContainsRune(`<>:"/\|?*`, r) || r < ' ' {
			return '-'
		}
		return r
	}, clean(project, 60))
	name = strings.Trim(name, ". ")
	if name == "" {
		name = "project"
	}
	for n := 1; n < 100; n++ {
		folder := filepath.Join(parent, name)
		if n > 1 {
			folder = filepath.Join(parent, name+" "+strconv.Itoa(n))
		}
		err := os.Mkdir(folder, 0o755)
		if err == nil {
			return folder, nil
		}
		if !os.IsExist(err) {
			return "", err
		}
	}
	return "", errors.New("no free folder name")
}

// shortName is a Windows 8.3 short name, such as GIT~1 for .git.
var shortName = regexp.MustCompile(`~[0-9]`)

// windowsAlias says whether Windows would read a path part as another name: it drops a trailing
// dot or space (".git." is .git), and it answers to short names (GIT~1 is .git). A teammate's
// device could otherwise write into the owner's .git folder on Windows, and git runs its hooks.
func windowsAlias(part string) bool {
	return strings.HasSuffix(part, ".") || strings.HasSuffix(part, " ") || shortName.MatchString(part)
}

// inside turns a shared path into a path in folder, refusing any that would
// land outside it, or in a folder that is never shared (in any letter case).
func inside(folder, shared string) (string, bool) {
	if shared == "" || strings.Contains(shared, "\\") || strings.Contains(shared, ":") || path.IsAbs(shared) {
		return "", false
	}
	clean := path.Clean(shared)
	if clean == "." || clean == ".." || strings.HasPrefix(clean, "../") {
		return "", false
	}
	for _, part := range strings.Split(clean, "/") {
		if skipped[strings.ToLower(part)] || windowsAlias(part) {
			return "", false
		}
	}
	return filepath.Join(folder, filepath.FromSlash(clean)), true
}
