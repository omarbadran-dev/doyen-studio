---
name: motion-asset
description: Make an animation or short video for a site or app in EffectCraft (Lottie JSON, WebM with transparency, MP4), when the effectcraft MCP tools (mcp__effectcraft__*) are available. Use for a loading animation, an onboarding illustration in motion, a hero loop or a product clip. Without the tools, skip this skill and use CSS motion per the design skill.
---

# Motion assets with EffectCraft

Only when the `effectcraft` tools exist in this session. If they do not, do nothing here; the user
can connect EffectCraft with `doyen craft install effectcraft` in their own terminal.

First ask whether the motion should exist at all (`../design/references/motion.md`). Most
interface motion is better as a few lines of CSS. Use EffectCraft for an asset: something drawn
and timed, that CSS would make hard.

## Steps

1. **Agree on what it is for**, in one sentence, before animating: what it shows, where it plays,
   how long, and whether it loops. Use only the project's colours and the brief's content.
2. **Build the composition** at the size it will be shown (for example 390 px wide for a phone
   hero), at 30 fps, as short as it can be (1–3 s for interface motion).
3. **Look at it**: `render_frame` at the start, the middle and the end. The first and the last
   frame must each work as a still image on their own.
4. **Export the right format:**
   - shapes and icons that should stay sharp → Lottie (`file.exportLottie`), and read the list of
     anything Lottie could not express;
   - footage or effects → WebM (VP9, with alpha if it sits over the page) plus an MP4 fallback.
5. **Ship it responsibly:**
   - a still poster image (the last frame) for `prefers-reduced-motion: reduce` and before load;
   - under 300 KB for Lottie and under 1.5 MB for a loop (say so if it cannot be);
   - no sound unless the user starts it; nothing important that is only in the animation;
   - load it only where it is used, not on every page.
6. **Run `doyen audit`** and check its reduced-motion and weight results for the page.

## Files

EffectCraft's Flatpak sandbox reads and writes `~/Documents`, `~/Pictures` and `~/Videos` only.
Work in `~/Documents/doyen-craft/<project-name>/` and copy the exports into the project.

## Never

Install effect plug-ins or download models without the user's approval; the guard asks.
