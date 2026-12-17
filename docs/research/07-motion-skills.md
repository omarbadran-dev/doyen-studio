# Two motion skills: reanimate and cinetic

Checked 2026-12-16 for #129 and #130, from each project's own README and LICENSE on GitHub.
Nothing was installed or copied. Figures marked "reported" are the authors' own.

## reanimate: carry a reference site's motion into the build (#129)

[NiazMorshed2007/reanimate](https://github.com/NiazMorshed2007/reanimate), MIT.

**What it does.** An agent skill that copies the motion of a section, widget or page from a live
URL, a screen recording, a GIF or a Lottie file. It films the reference in a headless browser,
writes a table of timing, easing and movement for each moving element, builds the motion in the
project's own stack (CSS, Framer Motion, GSAP or three.js), then films its copy and compares the
two frame by frame. It repeats that up to five rounds and lists anything still off. By default
it matches motion only, and fonts, colours and spacing only when asked.

**What it needs.** Bun 1.1 or newer, macOS or Linux (Windows is untested), and about 250 MB on
first run for Playwright's Chromium and a static ffmpeg. No API key. Installed with
`npx skills add NiazMorshed2007/reanimate`. Tested only with Claude Code.

**How it fits Doyen.** `doyen refs` already films each reference and names the motion libraries
it sees (GSAP, ScrollTrigger, Lenis, canvas or WebGL), but it doesn't measure timing or easing.
reanimate picks up where that stops: once the client keeps a reference, the Build stage could
hand one named motion from it, such as "the hero's scroll reveal", to reanimate. "Motion only"
by default suits Doyen's rule that a reference is evidence, never a template.

**What to watch.**

- Windows is untested, and Studio is built Windows-first. Try it there before Studio
  offers it (Thursday's device checks).
- Bun is one more runtime for the person to install.
- Its README says the copied site's fonts, images and code stay its owners'. Doyen should only
  carry motion over, and say so on the card.
- Up to five render-and-compare rounds per motion costs tokens. Offer it for one or two motions
  per site, not the whole page.

**Suggestion.** Offer it as an optional step in the Build stage for a kept reference's motion,
installed by the person like other skills, after a Windows trial. Nothing to vendor: MIT allows
it, but a skill that the person installs keeps its own updates.

## cinetic: launch films directed by the agent (#130)

[Leonxlnx/cinetic](https://github.com/Leonxlnx/cinetic), MIT.

**What it does.** An agent skill that makes short films from code: 16:9 launch films with 9:16
and 1:1 cuts, product and UI walkthroughs with captions, looping clips for landing pages, logo
stings and brand kits. The agent writes a brief and a treatment, picks techniques from a library
of 273, builds the film in Remotion or HyperFrames, adds sound, renders it and reviews its own
output.

**What it needs.** macOS or Linux (Windows only through WSL2, untested), Node 22+, ffmpeg 6+,
Python 3.11+ with numpy, scipy, librosa and others, and a headless Chromium.

**How it fits Doyen.** It is not a fit for Studio's own screen animations, which #130 asked
about: it renders video files, not interface motion. Those belong to #128's list of transitions,
built in CSS. It does fit the Marketing stage and #106's launch videos. Studio already makes a
promo video there with the HyperFrames plugin (`videoservice.go`), and cinetic can direct
HyperFrames too.

**What to watch.**

- Remotion, cinetic's default engine, is free only for individuals and companies of up to three
  people; larger companies need a paid licence. For client work, run cinetic on HyperFrames
  (Apache-2.0), as Studio already does.
- Reported cost: a run averaged 95 minutes and 626k tokens, about three times a run without it.
  That is far more than Studio's current 15 to 30 second promo.
- Its built-in bans on looks for invented brands (no serif type, italics, orange, purple, glows
  and more) give way to a brand the person supplies. Pass the client's direction every time, or
  it may steer away from Doyen's own warm palette.
- Windows only through WSL2, untested.

**Suggestion.** Keep Studio's current HyperFrames promo as the default. Offer cinetic later as an
opt-in "launch film" for #106, on HyperFrames, with its token cost shown before it starts.
