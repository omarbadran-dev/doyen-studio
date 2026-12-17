package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestANewerStudioIsFoundAndOpened(t *testing.T) {
	answer, status := "", http.StatusOK
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(status)
		fmt.Fprint(w, answer)
	}))
	defer server.Close()
	var opened string
	s := &UpdateService{url: server.URL, client: server.Client(), open: func(u string) error { opened = u; return nil }}

	answer = `[
	  {"tag_name":"v9.0.0","html_url":"https://x/plugin"},
	  {"tag_name":"studio-v0.3.0","html_url":"https://x/beta","prerelease":true},
	  {"tag_name":"studio-v0.2.0","html_url":"https://x/0.2.0","assets":[
	    {"name":"doyen-studio-0.2.0.exe","browser_download_url":"https://x/s.exe"},
	    {"name":"doyen-studio-0.2.0.deb","browser_download_url":"https://x/s.deb"},
	    {"name":"Doyen Studio 0.2.0.dmg","browser_download_url":"https://x/s.dmg"}]},
	  {"tag_name":"studio-v0.1.0","html_url":"https://x/0.1.0"}]`
	u, err := s.Check()
	must(t, err)
	if !u.Newer || u.Latest != "0.2.0" || u.Page != "https://x/0.2.0" || u.Current != version {
		t.Fatalf("update: %+v", u)
	}
	if u.Download == "" {
		t.Error("no installer for this system")
	}
	must(t, s.Open())
	if opened != u.Download {
		t.Errorf("opened %q", opened)
	}

	answer = `[{"tag_name":"studio-v0.1.0","html_url":"https://x/0.1.0"}]`
	if u, err := s.Check(); err != nil || u.Newer || u.Latest != version {
		t.Errorf("same version: %+v %v", u, err)
	}
	if s.Open() == nil {
		t.Error("opened a release that is not newer")
	}

	status = http.StatusNotFound
	if _, err := s.Check(); err == nil {
		t.Error("a private or missing repository looked like no update")
	}
}

func TestEachSystemGetsItsOwnInstaller(t *testing.T) {
	cases := map[string][2]string{"windows": {"a.exe", "a.deb"}, "darwin": {"a.dmg", "a.exe"}, "linux": {"a.AppImage", "a.dmg"}}
	for goos, c := range cases {
		if !installerFor(c[0], goos) || installerFor(c[1], goos) {
			t.Errorf("%s: %v", goos, c)
		}
	}
	if newer(parseVersion("0.10.0"), parseVersion("0.9.9")) != true || newer(parseVersion("1.0.0"), parseVersion("1.0.0")) {
		t.Error("versions compare wrongly")
	}
}
