# Studio's motion and sound

The same feel as the launch film: heavy, slow to start and soft to land, everything that can move
does, and every move answers something the person did. This page is the rule; the
[prototype](studio-motion-prototype.html) is the same rule you can drag and hear (open it in a
browser).

## What the film taught us

| In the film | In Studio |
| --- | --- |
| The press sinks, springs back, and the background moves with it | Every button: press in to 94%, spring back, soft tick |
| The heartbeat as the logos go into the eye | The progress ring and the token count beat once when they change |
| The red cover that opens from an edge and the next scene is already under it | Going to another screen: a red wipe, and the content swaps while it covers |
| Depth, not glow | Shadow and scale show what is lifted. No glow, no blur halos |
| One thing moves, the rest waits | While one card is dragged the others only make room |
| Soft, quiet sound; the loud moments are few | Sound sits well under the music of the day: quiet ticks, one low thud, one heartbeat |

## Motion tokens

One place, `styles.css`, as variables; no screen invents its own.

| Token | Value | Used for |
| --- | --- | --- |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` (expo out) | Things arriving, making room, hover |
| `--ease-in-out` | `cubic-bezier(0.87, 0, 0.13, 1)` | Wipes and screen changes |
| `--ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Dropping, pressing back, popping in |
| `--t-tap` | 120 ms | Press |
| `--t-move` | 320 ms | Making room, sliding, hover |
| `--t-settle` | 420 ms | A dropped card settling |
| `--t-screen` | 620 ms | The wipe between screens |

Rules:

1. Animate `transform` and `opacity` only (and `clip-path` for the wipe). Never `width`, `height`,
   `top` or `left`, except the dragged item, which is fixed to the pointer.
2. Sort by moving the elements that stay (FLIP), so a list of fifty is as smooth as a list of
   three.
3. The person's pointer is never late: the dragged item follows it on the same frame.
4. **Calm motion** (Settings) and the computer's own *reduce motion* turn every move into a plain
   fade of 1 ms to 150 ms, and the sounds stay as the person set them.
5. Arabic: motion uses logical directions, so a wipe opens from the start edge and a card slides
   toward the end edge in either language. Bars and controls do not move between languages.

## Drag and drop, everywhere it makes sense

| Where | Drag | Drop lands | State |
| --- | --- | --- | --- |
| Sidebar sessions | reorder | a tick on every place it passes, a thud when it lands | built |
| Side panel cards | rearrange, with or without Arrange | same, and the card beats | built |
| A file from the Files screen | onto a chat in the sidebar | the chat opens and the file chip pops in | built |
| Settings blocks | the order of the tiles | thud | later: the tiles are a grid, and the reorder hook does lists |
| Tasks between *to do / doing / done* | needs a board first | the ring beats | later: there is no task board yet |
| The river's boats | reorder the open sessions | the boat settles | later |
| Keyboard | arrow keys on the handle do every reorder above | same sounds | built |

## Sound

All of it is made in the app with Web Audio. No sound file is shipped, so there is nothing to
license and nothing to download. Volume is far below speech, every sound is under 0.6 s, and one
switch in Settings turns all of it off.

| Moment | Sound | Recipe |
| --- | --- | --- |
| Pick up | soft rising tick | triangle 520 → 700 Hz, 70 ms |
| Passing a place | tiny tick | square 1250 Hz, 35 ms, very quiet |
| Drop | low thud with a click | sine 150 → 70 Hz, 160 ms, plus a 900 Hz tick |
| Press a button | short low pop | sine 240 → 150 Hz, 90 ms |
| Screen change | a breath under the wipe | filtered noise 300 → 2600 Hz, 550 ms |
| Progress ring changes | heartbeat (lub-dub) | sine 78 → 52 Hz, then 66 → 46 Hz, 170 ms apart. The token count only pops its digits: it changes too often to have a sound |
| Done, sent, saved | two-note pulse | the heartbeat at half volume |
| Error | one low note, no buzz | sine 110 Hz, 220 ms |

Browsers start audio only after a click, which a first press always is. Sounds never play from a
background session, only from what the person is doing.

## Where it goes in the app

1. `ui/motion.ts`: the tokens in code, `measure()` and `settle()` (FLIP), and the calm-motion check; `ui/reorder.ts` for dragging.
2. `ui/cues.ts` and `ui/sound.ts`: the eight sounds above as data, one `play(name)`, and the on/off setting (kept on this computer).
3. `styles.css`: the variables, `:active` press for every button, the wipe layer in the shell.
4. Each screen then calls `sortable()` and `play()`; nothing else per screen.
5. The heartbeat and wipe are in the `Ring` and the shell, once.

## What is not decided

- Whether the wipe is red on every screen change or only between the ten stages. Start with
  stages, and the sidebar and tab switches use a plain slide.
- A background pattern behind the wipe (the film's mashrabiya lattice). It costs weight; try it after
  the base is in.
