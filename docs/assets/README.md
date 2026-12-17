# Doyen identity assets

**Selected direction: The Knowing Eye**, approved by Omar on 14 November 2026.

`doyen-banner.png` is the README banner: an organic black wordmark, an eye within the o,
and a vermilion pupil on an ivory background. This is AI-assisted raster artwork,
not a font file or a production vector logo. The generation prompt is in `banner-prompt.md`.

The Egyptian credit and Palestinian solidarity message remain explicit text in the README,
separate from the core logo. The optional runtime messages are documented in
[runtime-message-proposal.md](runtime-message-proposal.md); they are not implemented.

The banner has descriptive alternative text in the README. Core information also appears
as selectable text, so it remains accessible without the image.

Do not imply trademark clearance or exclusivity. No third-party logos are bundled in this
README identity. A repository-wide software license remains a separate project decision.

## README presentation

The README now uses `doyen-hero.gif` (four seconds, plays once), with
`doyen-hero-static.png` as a reduced-motion alternative and a direct static link.
The source Knowing Eye banner remains unchanged.

`benchmark-screen.png`, `workflow-screen.png`, and `solidarity-panel.png` have
separate `-mobile.png` compositions selected through picture sources. The benchmark
panel is an illustrative view, not a captured application screen. The workflow and
runtime messaging remain proposed, clearly labeled in the artwork and README.

See [PRESENTATION.md](PRESENTATION.md) for design decisions and rebuild instructions.
`render-presentation.mjs` renders the final images using the existing Playwright setup
and ffmpeg. `check-presentation.mjs` checks the local Markdown preview at
`output/doyen-visuals/readme-review/preview.html`; this preview is review material,
not a published site or an exact GitHub renderer.

Local checks passed at 360, 390, 430 and 1280 px, including image loading, absence of
page overflow and the reduced-motion static source. Live GitHub rendering has not
been checked; the changes have not been published.
