package settings

// Columns are how the person arranged the side columns: the widths, in pixels,
// they dragged them to (zero means the usual width), whether the sidebar sits
// on the other side with the project status across from it, and whether the
// sidebar is hidden.
type Columns struct {
	Sidebar     int  `json:"sidebar"`
	Panel       int  `json:"panel"`
	Swap        bool `json:"swap,omitempty"`
	HideSidebar bool `json:"hideSidebar,omitempty"`
}

// The narrowest and widest each column may be, so nothing is lost off screen.
const (
	SidebarLeast, SidebarMost = 200, 420
	PanelLeast, PanelMost     = 232, 460
)

// FixColumns keeps each width inside its limits, or back at the usual width.
func FixColumns(c Columns) Columns {
	keep := func(w, least, most int) int {
		switch {
		case w <= 0:
			return 0
		case w < least:
			return least
		case w > most:
			return most
		}
		return w
	}
	return Columns{
		Sidebar:     keep(c.Sidebar, SidebarLeast, SidebarMost),
		Panel:       keep(c.Panel, PanelLeast, PanelMost),
		Swap:        c.Swap,
		HideSidebar: c.HideSidebar,
	}
}
