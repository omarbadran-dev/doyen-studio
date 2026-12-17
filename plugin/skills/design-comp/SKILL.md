---
name: design-comp
description: Design a screen in FigCraft before coding it, and get the user's approval on a real render. Use for a new screen, a redesign, or a change of direction, when the figcraft MCP tools (mcp__figcraft__*) are available. Without them, skip this skill and follow the design skill as usual.
---

# A screen in FigCraft before code

Only when the `figcraft` tools exist in this session. If they do not, do nothing here; the user can
connect FigCraft with `doyen craft install figcraft` in their own terminal. Never install it yourself.

The design skill's rules still apply: facts before pixels, invent nothing, the project's own
colours and fonts. FigCraft is where the screen is decided, not where the rules change.

## Steps

1. **Start from the project, not a blank page.** Read its colours, fonts, spacing and existing
   components first. Create them in FigCraft as colour variables and text styles with the
   project's names, so the design and the code share one vocabulary.
2. **Phone first.** Make the 390 × 844 frame before any desktop frame. Use auto layout for every
   stack and row, so spacing is real and the code can follow it.
3. **Controls from `../design/references/controls.md`.** Every button, field and link the screen
   needs, in the states it can be in (at least default, focus, disabled, error where it applies).
   Keep it simple: one primary action per screen, plain labels, nothing decorative that the brief
   did not ask for.
4. **Look at it.** Use `screenshot` and judge the render the way a user would: can they tell in a
   second what the screen is for and what to press? Fix what fails before showing it.
5. **Show the user the PNG, and wait.** Export the frames at 2× (`export`, format png) into a
   folder the user can open, save the `.figcraft` file next to them, and ask for approval. Present
   it as in `../design/references/decision.md`. Code starts only after a yes.
6. **Then build it in code** from the approved frames. FigCraft's generated React or CSS is a
   reference for structure and values, not code to paste in: write it the project's way.
7. **Check the result against the approved render** with `doyen audit` and its phone storyboard,
   and say where the built screen differs from the design and why.

## Files

FigCraft runs in a Flatpak sandbox that can read and write only `~/Documents` and `~/Pictures`.
Work in `~/Documents/doyen-craft/<project-name>/` and copy the exported images you need into the
project yourself. Never ask for the sandbox to be widened.

## Never

Share online, publish libraries or plugins, install plugins or download fonts without the user's
approval; the guard will stop these and ask. A font the project does not already use is the
user's decision.
