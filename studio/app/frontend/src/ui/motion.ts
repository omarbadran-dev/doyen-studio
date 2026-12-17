// Studio's motion: the lengths and easings of docs/design/studio-motion-and-sound.md, as the
// style sheet has them (--ease-out and the rest), for the few places that move with code.

export const EASE = {
  out: 'cubic-bezier(0.16, 1, 0.3, 1)',
  inOut: 'cubic-bezier(0.87, 0, 0.13, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const

export const TIME = { tap: 120, move: 320, settle: 420, screen: 620 } as const

export const calmNow = () => document.documentElement.dataset.motion === 'calm'

/**
 * FLIP: after items moved in the page, slide each from where it was to where it is. `before` was
 * taken with measure() before the change.
 */
export function measure(items: Iterable<HTMLElement | null | undefined>): Map<HTMLElement, DOMRect> {
  const rects = new Map<HTMLElement, DOMRect>()
  for (const item of items) if (item?.isConnected) rects.set(item, item.getBoundingClientRect())
  return rects
}

export function settle(before: Map<HTMLElement, DOMRect>, easing: string = EASE.spring, duration: number = TIME.settle) {
  if (calmNow()) return
  before.forEach((was, item) => {
    const now = item.getBoundingClientRect()
    const dx = was.left - now.left
    const dy = was.top - now.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
    item.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration, easing })
  })
}

const GLOW = '.panel-card, .block-tile, .recent-card, .tool-card, .ask'

/**
 * A soft light follows the pointer across a card (the style sheet paints it from --mx and --my).
 * One listener for the whole window; it does nothing under calm motion.
 */
export function listenForGlow(): () => void {
  let frame = 0
  const move = (event: PointerEvent) => {
    if (frame || calmNow()) return
    const card = (event.target as Element | null)?.closest<HTMLElement>(GLOW)
    if (!card) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const box = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${event.clientX - box.left}px`)
      card.style.setProperty('--my', `${event.clientY - box.top}px`)
    })
  }
  document.addEventListener('pointermove', move, { passive: true })
  return () => {
    document.removeEventListener('pointermove', move)
    cancelAnimationFrame(frame)
  }
}
