# Motion contract

Motion explains, reveals hierarchy or gives feedback. It never stands between a visitor and the
content or the action they came for.

- **Readable without it.** Text starts readable. An effect may decorate it; it may not be the only
  way it becomes visible. Hide content for an animation only from a script that has already
  started, never from the stylesheet alone: a failed or blocked script must leave the page whole.
- **Reduced motion is a real version**, not a switch that breaks things: under
  `prefers-reduced-motion: reduce`, show content in its final state, no scrubbing, no pinning, no
  parallax, no intro.
- **Reveals finish where people read.** A word-by-word or scroll-scrubbed reveal must be complete
  by the time the text reaches the middle of the screen.
- **No blocking intros.** An opening animation may not cover the page for more than a moment, and
  never on a repeat visit. A tap must get through.
- **No scroll-jacking** that stops people reaching prices, forms or the booking action. Pinned and
  sideways sections are for wide screens; on phones the same content stacks and scrolls normally.
- **Layers that overlap while scrolling need an opaque background**, or text from the layer below
  shows through.
- **One owner per property.** If GSAP animates a transform, CSS transitions must not touch it; one
  smooth-scroll controller at most.
- **Weight.** Load 3D, canvases and heavy plug-ins only where they are used, after the first
  screen. Real HTML (headings, text, buttons) stays outside any canvas.
- **Say what it is.** A 2.5D illusion is not 3D; report which one you built.

`doyen audit` checks the measurable parts: text over text while scrolling, text that never becomes
readable, reveals that finish too late, intros that block, reduced motion and scripts off.
