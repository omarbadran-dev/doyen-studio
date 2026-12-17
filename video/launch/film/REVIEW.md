# Review — draft 4 (17 Dec 2026)

Render: `renders/doyen-launch-draft4.mp4`, 1920x1080, 30 fps, 29.8 s. Built after Omar's notes on draft 3.

## What changed from draft 3
- Opening: softer pops; the tab bar with logos is gone.
- The button: no ring. The press sinks and springs back like a pulse, and the frame moves with it. No loading bar.
  "There's a calmer way." stays until the ink covers it; sparks and stars pour out and become "Meet Doyen Studio.".
- `gather`: tighter ring, smoother spiral, the line in fast and out early, no glow. The eye beats like a heart
  (lub 11.55, dub 11.74) and the beats run out through a dot field. The ring now shows only AIs Studio runs or
  connects to (Cursor and Windsurf out, GitHub Copilot in): eleven tiles.
- `make` (new): the brief, a blueprint that draws itself, glass layers in 3D, then one full-frame Fayum exhibition
  page (wax ground, arch, giant letters, gold pattern), which scrolls into the collection.
- `parade` (new): six live pieces on the beat grid (velocity type, ring of portraits, deck, diagram, dither,
  report), then a pull-back to all six, then a rush into the burst. No caption anywhere.
- `claim`: the band is gone. The wave is wordless; one word per painting, full frame: "Every" "AI." "One" "studio.".
- The dive: the word goes, we fall into her eye, Doyen's red pupil opens inside hers and the cut lands on it
  pixel for pixel; the logo settles around it.
- Sound: our own heartbeat, thump and sparkle (`tools/gen_sfx.py`); the rest is Mixkit.

## Checked
- `hyperframes check`: ok, 0 errors. Warnings are deliberate: fast flashes in the parade and the chaos windows
  are not meant to be read, and the small grey UI text inside the windows is decoration.
- Loudness −15.8 LUFS, peak −1.1 dBFS, no clipping. Opening SFX peak at −13.5 dBFS; the heartbeat about
  6 dB over the music on its beat.
- Exact frames from the MP4 at every join: the press, the ink, the BOOM, the gather and the heartbeat, the brief,
  the blueprint, the layers, the scroll, every parade cut, the pull-back and rush, each painting, the dive, the
  match cut (red pupil centred at (984.7, 531.1), r 239.8 before the cut and 239.7 after), both blinks.

## Not checked
- Listening with real ears (the sync is set from analysis of the music).
- Legal call for Omar: the AI tool names and icons in the opening's chaos sit next to error toasts.
