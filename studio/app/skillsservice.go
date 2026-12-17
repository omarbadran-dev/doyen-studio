package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/execx"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

// skillPacks are the npm packages Studio offers. Only these can be installed
// from the interface.
var skillPacks = []struct{ name, ar, en string }{
	{
		"doyen-studio",
		"عادات مهندس ويب خبير: يفهم قبل ما يبني، ويسأل قبل التغييرات الكبيرة، ويتأكد على الموبايل",
		"Senior web-engineering habits: understands before building, asks before big changes, checks on a phone",
	},
}

// Skill is a pack of skills and its versions.
type Skill struct {
	Name      string   `json:"name"`
	About     string   `json:"about"`
	Installed string   `json:"installed"` // "" when not installed
	Latest    string   `json:"latest"`
	Versions  []string `json:"versions"` // newest first
}

// SkillsService installs and updates skill packs with npm. Nothing changes
// unless the person clicks.
type SkillsService struct {
	npm func(ctx context.Context, args ...string) ([]byte, error)
}

func newSkillsService() *SkillsService { return &SkillsService{npm: runNPM} }

// PonytailInstalled reports whether Claude Code has the Ponytail plugin.
func (s *SkillsService) PonytailInstalled() bool { return ponytailFolder() != "" }

func runNPM(ctx context.Context, args ...string) ([]byte, error) {
	npm, err := exec.LookPath("npm")
	if err != nil {
		return nil, errors.New(lang.T("محتاج Node.js و npm متسطبين", "Node.js and npm need to be installed"))
	}
	var problems execx.Tail
	cmd := execx.Command(ctx, npm, args...)
	cmd.Stderr = &problems
	cmd.WaitDelay = 2 * time.Second
	out, err := cmd.Output()
	if err != nil {
		if said := strings.TrimSpace(problems.String()); said != "" {
			err = errors.New(said)
		}
		return out, fmt.Errorf("npm: %w", err)
	}
	return out, nil
}

// List shows each pack with the installed version and the newest one.
func (s *SkillsService) List() ([]Skill, error) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	// npm ls exits with an error when anything global is odd, but still prints
	// the list.
	out, err := s.npm(ctx, "ls", "-g", "--depth=0", "--json")
	var global struct {
		Dependencies map[string]struct {
			Version string `json:"version"`
		} `json:"dependencies"`
	}
	if json.Unmarshal(out, &global) != nil && err != nil {
		return nil, err
	}
	list := []Skill{}
	for _, pack := range skillPacks {
		skill := Skill{Name: pack.name, About: lang.T(pack.ar, pack.en), Installed: global.Dependencies[pack.name].Version, Versions: []string{}}
		out, err := s.npm(ctx, "view", pack.name, "versions", "dist-tags", "--json")
		if err != nil {
			return nil, err
		}
		var published struct {
			Versions json.RawMessage   `json:"versions"`
			Tags     map[string]string `json:"dist-tags"`
		}
		if err := json.Unmarshal(out, &published); err != nil {
			return nil, err
		}
		// npm prints one version as text instead of a list.
		var one string
		if json.Unmarshal(published.Versions, &one) == nil && one != "" {
			skill.Versions = []string{one}
		} else {
			json.Unmarshal(published.Versions, &skill.Versions)
		}
		slices.Reverse(skill.Versions)
		skill.Latest = published.Tags["latest"]
		list = append(list, skill)
	}
	return list, nil
}

var versionNumber = regexp.MustCompile(`^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$`)

func checkPack(name string, versions ...string) error {
	if !slices.ContainsFunc(skillPacks, func(p struct{ name, ar, en string }) bool { return p.name == name }) {
		return errors.New(lang.T("الباكدج دي مش في القايمة", "That package is not on the list"))
	}
	for _, v := range versions {
		if !versionNumber.MatchString(v) {
			return fmt.Errorf(lang.F("رقم النسخة %q مش صح", "%q is not a version number"), v)
		}
	}
	return nil
}

// Changes shows what is different between two versions, before updating.
func (s *SkillsService) Changes(name, from, to string) (string, error) {
	if err := checkPack(name, from, to); err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	out, err := s.npm(ctx, "diff", "--diff="+name+"@"+from, "--diff="+name+"@"+to)
	if err != nil {
		return "", err
	}
	if len(out) > 60<<10 {
		return string(out[:60<<10]) + "\n…", nil
	}
	return string(out), nil
}

// Install puts one version of a pack on this computer: to install, update or go
// back.
func (s *SkillsService) Install(name, version string) error {
	if err := checkPack(name, version); err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	_, err := s.npm(ctx, "install", "-g", name+"@"+version)
	return err
}
