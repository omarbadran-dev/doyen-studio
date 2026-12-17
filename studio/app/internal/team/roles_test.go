package team

import "testing"

func TestTasksFindTheirPerson(t *testing.T) {
	var p People
	if _, ok := p.For("design", ""); ok {
		t.Fatal("an empty team has nobody to give a task to")
	}
	p.Add(Device{ID: "omar", Name: "Omar"}, true)
	p.Add(Device{ID: "sara", Name: "Sara"}, false)
	if err := p.SetRoles("sara", []string{"design", "flying"}); err != nil {
		t.Fatal(err)
	}
	if got := p.People[1].Roles; len(got) != 1 || got[0] != "design" {
		t.Fatalf("unknown roles should be dropped, got %v", got)
	}
	for _, c := range []struct{ role, id, want string }{
		{"design", "", "sara"},
		{"build", "", "omar"},
		{"", "", "omar"},
		{"design", "omar", "omar"},
	} {
		if got, _ := p.For(c.role, c.id); got.ID != c.want {
			t.Errorf("For(%q, %q) = %s, want %s", c.role, c.id, got.ID, c.want)
		}
	}
	if p.SetRoles("nobody", nil) == nil {
		t.Error("roles for someone not on the team should fail")
	}
	if p.Add(Device{ID: "sara", Name: "Sara"}, false) {
		t.Error("adding the same person again changes nothing")
	}
}
