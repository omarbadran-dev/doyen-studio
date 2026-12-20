package team

import (
	"errors"
	"os"
	"path/filepath"
	"slices"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/jsonfile"
)

// Roles are the kinds of work a person on the team takes. A task with a role
// goes to the person who has it.
var Roles = []string{"design", "pdfs", "meetings", "build"}

// Person is someone on the team: a computer, named after its owner.
type Person struct {
	ID    string   `json:"id"` // the device's id
	Name  string   `json:"name"`
	Roles []string `json:"roles"`
	Owner bool     `json:"owner,omitempty"`
}

// People is the team, kept in the project as team.json so every copy has it.
type People struct {
	People []Person `json:"people"`
}

// PeopleFile is where a project keeps its team.
func PeopleFile(dir string) string { return filepath.Join(dir, "team.json") }

// ReadPeople reads a project's team, empty when it has none.
func ReadPeople(dir string) (People, error) {
	var p People
	err := jsonfile.Read(PeopleFile(dir), &p)
	if errors.Is(err, os.ErrNotExist) {
		err = nil
	}
	return p, err
}

// WritePeople keeps a project's team.
func WritePeople(dir string, p People) error { return jsonfile.Write(PeopleFile(dir), p) }

// Add puts a device on the team, or renames it, keeping its roles.
func (p *People) Add(d Device, owner bool) bool {
	for i, person := range p.People {
		if person.ID == d.ID {
			changed := person.Name != d.Name || person.Owner != owner
			p.People[i].Name, p.People[i].Owner = d.Name, owner
			return changed
		}
	}
	p.People = append(p.People, Person{ID: d.ID, Name: d.Name, Roles: []string{}, Owner: owner})
	return true
}

// SetRoles gives a person their roles, keeping only known ones.
// Remove takes a person off the team, but never the owner. It says whether
// anything changed.
func (p *People) Remove(id string) bool {
	before := len(p.People)
	p.People = slices.DeleteFunc(p.People, func(person Person) bool { return person.ID == id && !person.Owner })
	return len(p.People) != before
}

func (p *People) SetRoles(id string, roles []string) error {
	for i, person := range p.People {
		if person.ID == id {
			kept := []string{}
			for _, role := range Roles {
				if slices.Contains(roles, role) {
					kept = append(kept, role)
				}
			}
			p.People[i].Roles = kept
			return nil
		}
	}
	return errors.New("no such person on the team")
}

// For says whose a task is: the person it names, else the first person with
// its role, else the owner. ok is false when the team has nobody.
func (p People) For(role, id string) (Person, bool) {
	for _, person := range p.People {
		if id != "" && person.ID == id {
			return person, true
		}
	}
	for _, person := range p.People {
		if role != "" && slices.Contains(person.Roles, role) {
			return person, true
		}
	}
	for _, person := range p.People {
		if person.Owner {
			return person, true
		}
	}
	return Person{}, false
}
