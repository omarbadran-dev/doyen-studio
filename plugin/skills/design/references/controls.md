# Controls: professional and very simple

A user should know in one second what a control does and whether it worked. Plain beats clever.
`doyen check` and `doyen audit` measure the rules marked **(checked)**.

## Every control

- **One clear primary action per screen.** Everything else is visibly secondary. If two actions
  compete, the screen is doing two jobs: split it or ask.
- **Say what it does, in the user's words.** "Book appointment", not "Submit"; "Download for
  Excel", not an icon alone. An icon-only control needs an accessible name and a common meaning
  (close, search, menu).
- **Big enough to hit:** at least 44 × 44 px on phones, padding counts **(checked)**, and at least
  8 px between neighbours.
- **Within thumb reach on phones:** the main action in the lower half or in a bottom bar when the
  screen scrolls; destructive actions away from the main one.
- **Every state designed**, using the same visual language everywhere:

  | State    | What the user sees                                                        |
  | -------- | ------------------------------------------------------------------------- |
  | default  | looks pressable (buttons) or editable (fields) without hovering           |
  | focus    | a visible ring, 3:1 against its surroundings, never removed **(checked)** |
  | pressed  | changes at once (under 100 ms)                                            |
  | disabled | looks unavailable, and the screen says why or what to do first            |
  | loading  | keeps its size, shows progress, cannot be pressed twice                   |
  | error    | says what went wrong and how to fix it, next to the control               |
  | success  | only after the thing really happened                                      |

- **Review them in one place:** `doyen audit` puts one of each kind of control in the report,
  photographed in every state. Look at that sheet before you finish.
- **Contrast:** text 4.5:1 and large text 3:1 **(checked)**; control outlines and icons 3:1.
- **Keyboard:** reachable with Tab in reading order, works with Enter/Space, Escape closes.
- **Motion:** under 200 ms for feedback, never blocking the next tap, and nothing that only
  makes sense when animated (`motion.md`).
- **Both languages:** labels fit in English and Arabic without truncating; controls mirror in RTL;
  icons that point a direction flip, others do not (`arabic.md`).

## Per control

| Control            | Keep it simple by                                                                                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button             | a verb label; primary filled, secondary outlined or plain; one primary per view; never a link styled as a button for an action, or a button for navigation                          |
| Link               | looks like a link in text (underline or clear colour); goes somewhere; external links say so                                                                                        |
| Text field         | a visible label above it (never a placeholder as the label); the right `type`, `inputmode` and `autocomplete`; 16 px text so phones do not zoom; the error under the field in words |
| Select / options   | 2–5 choices shown as buttons or radios; a select only for long lists; a sensible default where there is one                                                                         |
| Checkbox / switch  | a switch takes effect at once; a checkbox waits for a save; the whole row is the tap target                                                                                         |
| Tabs               | 2–5 short labels; the current one obvious; content changes without moving the page                                                                                                  |
| Dialog / sheet     | only for something that needs an answer now; a title that asks the question; buttons that name the outcomes ("Delete booking" / "Keep it"); focus returns to where it was           |
| Toast / message    | confirms what happened in a few words; stays long enough to read (5 s or more) or until closed; never the only place an error appears                                               |
| Date and time      | the platform picker on phones unless the brief needs a custom one; show the format; respect the locale and RTL                                                                      |
| Destructive action | named for what is lost; asks once with the consequence, or offers undo instead                                                                                                      |
| Forms as a whole   | one column on phones; only the fields really needed; nothing typed is lost on an error; the submit button says what happens next                                                    |

## When in doubt

Choose the control users already know from their phone, label it plainly, and make its result
visible. A design is finished when nothing is left to explain.
