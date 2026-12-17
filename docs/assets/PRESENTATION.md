# README presentation

Direction: the approved Knowing Eye wordmark is the focal point. The palette follows the approved artwork: ink #211e1c, paper #fcfaf6, vermilion #be351c, warm gray #665e58, and solidarity green #168252. Noto Sans supplies readable panel text, DejaVu Sans Mono supplies command text, and Noto Naskh Arabic supplies the prayer. Fonts are rendered locally into images, not distributed as font files.

Layout: one wide identity banner; vertically composed benchmark and workflow panels; a distinct solidarity panel. Images supplement selectable Markdown, never replace setup instructions. Proposed views explicitly say they are concepts; no fabricated benchmark metrics.

Motion: a single four-second, non-looping sequence traces Discover → Decide → Build → Verify. The logo stays still. A static alternative is provided, including a reduced-motion picture source. This avoids persistent distraction while retaining the complete final frame. GitHub rendering itself must still be checked after publication.

Rebuild from the repository root with `node docs/assets/render-presentation.mjs`. Requires the existing benchmark Playwright installation, Chromium, ffmpeg and the listed system fonts. No additional npm dependencies. Temporary animation frames are placed in an OS temporary directory. Only final assets belong in the repository.
