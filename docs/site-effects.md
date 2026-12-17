# Site effects

Four bigger moments for a site built with Doyen (issue #131). They live in one kit file,
`studio/app/frontend/src/kit3d/effects.tsx`, and Studio adds it to the site from Files › 3D pieces ›
Site effects, where each one can be tried first.

| Effect          | What it does                                                                        |
| --------------- | ----------------------------------------------------------------------------------- |
| `useColorFlood` | A colour fills the screen from where the visitor clicked, then the next page shows. |
| `GrainDissolve` | Content appears out of fine grain the first time it comes on screen.                |
| `CursorReveal`  | A soft, trailing blob under the mouse or finger uncovers what is underneath.        |
| `ParticleText`  | A heading gathers from scattered specks.                                            |

Use them sparingly: one or two on a whole site.

## What every effect does

- **Keeps the real content in the page.** Screen readers and search see the heading text and the
  content. The specks and the layer underneath are drawn or marked as decoration.
- **Shows the finished page to visitors who asked for less motion.** The flood becomes a short fade.
- **Runs only while it is on screen, and stops when it is done.** Nothing keeps drawing in the
  background. The reveal draws only while the pointer moves.
- **Has a still fallback.** Without JavaScript, the content shows as it is.

## What they weigh

Minified and gzipped, with React left out because the site already has it (`npm run effects-weight`):

| Effect          | Weight  |
| --------------- | ------- |
| `useColorFlood` | 0.85 KB |
| `GrainDissolve` | 1.40 KB |
| `CursorReveal`  | 1.34 KB |
| `ParticleText`  | 1.53 KB |
| All four        | 2.87 KB |

They load no pictures, fonts or libraries of their own.

## How they ran on a slow phone

Chrome set up as a phone 390 px wide, with its processor four times slower, on a page with all four
effects and ordinary text around them (`npm run effects-phone`). Measured on 2026-12-16.

| Moment                     | Typical frame | Slowest frame | Pauses over 50 ms |
| -------------------------- | ------------- | ------------- | ----------------- |
| Page load with the heading | 17 ms         | 83 ms         | one, of 51 ms     |
| Scrolling into the grain   | 17 ms         | 17 ms         | none              |
| Moving over the reveal     | 17 ms         | 17 ms         | none              |
| The colour flood           | 17 ms         | 17 ms         | none              |

17 ms a frame is the screen's full 60 frames a second. The one pause comes as the heading's specks
start. The heading's text is in the page from the first moment, so nothing waits on it. With less
motion asked for, there were no pauses at all, and the page loaded in 126 ms against 197 ms.

The grain was also watched inside Studio's Linux window, which uses WebKit, the engine Safari uses
on iPhones. WebKit kept the first picture until the grain's filter line itself changed, so the
effect now changes that line each frame. It dissolves the same way in Chrome and in WebKit.

Limits: the slow-down covers the processor only, not the graphics chip, and Chrome on a desktop is
not a real phone. Thursday's checks on real phones are the test that counts.

## Left out

- **3D page flythrough.** It needs three.js, about 150 KB more, and Doyen's 3D pieces already cover
  3D scenes with a still frame for slow phones.
