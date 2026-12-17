package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// releasesURL is where Studio's releases are published.
const releasesURL = "https://api.github.com/repos/omarbadran-dev/doyen-studio/releases?per_page=20"

// Update says whether a newer Studio is out, and where to get it.
type Update struct {
	Current  string `json:"current"`
	Latest   string `json:"latest"`
	Newer    bool   `json:"newer"`
	Page     string `json:"page"`     // the release's page
	Download string `json:"download"` // the installer for this system, when the release has one
}

// UpdateService checks for a newer Studio. It never downloads or installs by
// itself: the person opens the download, which their system installs.
type UpdateService struct {
	url    string // releasesURL, or a stand-in in tests
	client *http.Client
	open   func(string) error
}

func newUpdateService() *UpdateService {
	url := releasesURL
	if stand := os.Getenv("DOYEN_RELEASES_URL"); stand != "" {
		url = stand // a stand-in, for trying the check
	}
	return &UpdateService{url: url, client: &http.Client{Timeout: 10 * time.Second}, open: func(u string) error {
		return application.Get().Browser.OpenURL(u)
	}}
}

type release struct {
	Tag        string `json:"tag_name"`
	Page       string `json:"html_url"`
	Draft      bool   `json:"draft"`
	Prerelease bool   `json:"prerelease"`
	Assets     []struct {
		Name string `json:"name"`
		URL  string `json:"browser_download_url"`
	} `json:"assets"`
}

// Studio's releases are tagged studio-v1.2.3; the plugin's have other tags.
var studioTag = regexp.MustCompile(`^studio-v(\d+)\.(\d+)\.(\d+)$`)

// Check asks GitHub for the newest Studio release.
func (s *UpdateService) Check() (Update, error) {
	out := Update{Current: version}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, s.url, nil)
	if err != nil {
		return out, err
	}
	request.Header.Set("Accept", "application/vnd.github+json")
	response, err := s.client.Do(request)
	if err != nil {
		return out, errors.New(lang.T("مش قادر أوصل لـGitHub دلوقتي", "Cannot reach GitHub right now"))
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return out, fmt.Errorf(lang.F("GitHub رد بـ %d، فمش عارف لو فيه نسخة أحدث", "GitHub answered %d, so it is not known whether there is a newer version"), response.StatusCode)
	}
	var list []release
	if err := json.NewDecoder(io.LimitReader(response.Body, 4<<20)).Decode(&list); err != nil {
		return out, errors.New(lang.T("رد GitHub مش مفهوم", "GitHub's answer could not be read"))
	}
	best := parseVersion(version)
	for _, r := range list {
		v := parseVersion(strings.TrimPrefix(r.Tag, "studio-"))
		if r.Draft || r.Prerelease || !studioTag.MatchString(r.Tag) || !newer(v, best) {
			continue
		}
		best = v
		out.Latest, out.Newer, out.Page, out.Download = strings.TrimPrefix(r.Tag, "studio-v"), true, r.Page, ""
		for _, a := range r.Assets {
			if installerFor(a.Name, runtime.GOOS) {
				out.Download = a.URL
				break
			}
		}
	}
	if !out.Newer {
		out.Latest = version
	}
	return out, nil
}

// Open opens the newest release's installer, or its page, in the browser.
func (s *UpdateService) Open() error {
	u, err := s.Check()
	if err != nil {
		return err
	}
	if !u.Newer {
		return errors.New(lang.T("دي أحدث نسخة", "This is the newest version"))
	}
	if u.Download != "" {
		return s.open(u.Download)
	}
	return s.open(u.Page)
}

func installerFor(name, goos string) bool {
	name = strings.ToLower(name)
	switch goos {
	case "windows":
		return strings.HasSuffix(name, ".exe") || strings.HasSuffix(name, ".msix")
	case "darwin":
		return strings.HasSuffix(name, ".dmg") || strings.HasSuffix(name, ".pkg")
	default:
		return strings.HasSuffix(name, ".appimage") || strings.HasSuffix(name, ".deb")
	}
}

func parseVersion(text string) [3]int {
	var v [3]int
	for i, part := range strings.SplitN(strings.TrimPrefix(text, "v"), ".", 3) {
		v[i], _ = strconv.Atoi(part)
	}
	return v
}

func newer(a, b [3]int) bool {
	for i := range a {
		if a[i] != b[i] {
			return a[i] > b[i]
		}
	}
	return false
}
