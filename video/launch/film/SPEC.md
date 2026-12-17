# Doyen Studio — launch film (16:9, 29.8 s)

## The one thing
Doyen Studio puts the AI tools you already use in one calm studio, and makes real things with them.
Remember: "one place for all my AIs, and it makes real things."

## Music edits the picture
Music: Mozart, *Le nozze di Figaro* overture K.492 (CC0 recording), our edit `assets/audio/music.wav`
(29.79 s: the opening 0–22.97 s, one bar-aligned splice, then Mozart's own final cadence).
Presto in 2/2: one bar = 0.79 s. Every cut sits on a downbeat or a stab.

| Cue (s) | In the music | On screen (scene file) |
|---|---|---|
| 0.19 … 3.30 | quiet strings, downbeats | `noise`: "Every week, a new AI tool."; one AI window lands per downbeat |
| 4.07 | downbeat | "Too many tools." slams in; errors and toasts pile up |
| 5.67 | winds | calm: "There's a calmer way." and the "Download Doyen Studio" button |
| 7.97 · 8.03 | upbeat | the cursor presses: the button sinks, the frame sinks with it, then both spring back red |
| 8.0–8.8 | build to the BOOM | `reveal`: sparks and a halftone ink wave pour out of the button and cover the line, then the whole frame |
| 8.81 | tutti BOOM | stars gather into "Meet Doyen Studio." |
| 10.76 | stab | `gather`: "Every AI you use, in one place." in and out; eleven AI tiles orbit Doyen's eye |
| 11.55 · 11.74 | stab, then the off-beat | the tiles spiral into the pupil; the eye beats like a heart (lub, dub); rings run out through the dot field |
| 12.31 · 12.71 · 13.09 | three stabs | `verbs`: "Ask." "Build." "Check." — one hard cut each |
| 14.30 | quiet section | `make`: the brief types in word by word, then rises like a prompt |
| 15.0–15.85 | quiet | the page draws itself as a blueprint: letters traced, the arch set out with a compass |
| 15.85 | accent | glass layers fly in from the camera and stack in 3D over the blueprint |
| 16.66 | phrase | the layers close into one full-frame page: wax ground, Fayum portrait in an arch, giant FAYUM |
| 18.5–19.6 | quiet | the page scrolls: the portrait zooms away, the collection rises, paintings bend with the speed |
| 19.78 · 20.175 · 20.57 · 20.965 · 21.36 · 21.56 | beat grid | `parade`: velocity type, ring of portraits, deck, the diagram of how Doyen works, dithered portrait, report |
| 21.755 | beat | the camera pulls back: all six pieces live at once |
| 21.95–22.15 | into the burst | the camera rushes in, a paper flash |
| 22.15 | burst | `claim`: the red wave of dots, no words |
| 23.80 · 24.20 · 24.62 · 25.05 | "tit tit tit tit" | four painted faces, full frame, one word each: "Every" "AI." "One" "studio." |
| 25.34–25.87 | breath | the word goes; we fall into the Fayum eye; Doyen's red pupil opens inside hers |
| 25.90 | "taa" | match cut, pixel-exact: her red pupil is Doyen's pupil; the logo settles around it |
| 26.84 | final chord "taaam" | the eye blinks; the wordmark "doyen Studio" rises |
| 28.9 | ring-out | a second, quieter blink. Held to 29.79 |

## LOOK
- Ground: paper `#fbf6ee`; ink `#1d1a17`; accent `#c8391a` (the flood, the check, the claim wave); pupil `#e4481f`.
  The website's own world: umber `#2a1a12`, wax, gold `#b0843e`, cream `#f2e4c6`.
- Type: EB Garamond for every title; Inter for UI text; League Gothic ("Fayum Gothic") and Playfair Display italic
  ("Fayum Italic") only inside the Fayum website and the parade.
- Materials: public-domain paintings and Fayum portraits, Doyen's own logo and pattern, our own coded effects.
- BANNED: app screens from inside Studio, a caption band, glow, fade-and-slide-up on everything, camera tours,
  nudity of any kind, CTA or "Made in Egypt" on the end card, a logo of an AI Studio cannot run in the "in one place" ring.

## Motion
Arrivals `expo.out`/`power4.out` (0.35–0.6 s), camera `power2.inOut`, exits `power3.in` at ~half the entrance.
A move that lands on a hit starts 40–190 ms early. Titles are dead still once landed.

## Sound
Music at full level. Soft SFX under it: small pops on the windows, a thump and a click on the press,
sparkle on the stars, a heartbeat on the gather, a tok per verb and per painting, whooshes on the parade cuts,
a zoom hit into the burst, a thump on the match cut, a tok on each blink.
Mix target −16…−14 LUFS, true peak ≤ −1 dBTP.

## Editable
Each scene's copy is a variable in its own file (`compositions/*.html`, `data-composition-variables`):
the claim words are `claim-w1`…`claim-w4`, the brief is `mk-brief`. `make` and `parade` are generated:
edit `tools/gen_make.py` / `tools/gen_parade.py` and run them. Our SFX come from `tools/gen_sfx.py`.

## Sources and licences
See `SOURCES.csv`. The sound effects (`assets/sfx/`) and stock photos (`assets/photos/`) are not in Git:
their licences allow them in the film but not passing the files on, so download them again from the pages listed there. Paintings: Wikimedia Commons public domain / CC0 (The Met).
Fonts: SIL OFL. SFX: Mixkit free licence, plus our own synthesized ones. Logos: Simple Icons paths (CC0 files;
the marks belong to their owners), nominative "works with" use only.
