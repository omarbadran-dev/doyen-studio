// Doyen small moves: little animations for buttons, numbers, text and forms.
// MIT licence, part of Doyen.
//
// Each move is short and does one thing. All of them stand still for visitors
// who asked their system for less motion, and all of them read right to left
// as well as left to right. They need React and nothing else.
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'

const CSS = `
.dm-number { display: inline-block; direction: ltr; unicode-bidi: isolate; font-variant-numeric: tabular-nums; }
.dm-pop { display: inline-block; animation: dm-pop .42s cubic-bezier(.3,1.6,.5,1) both; }
@keyframes dm-pop { from { opacity: 0; transform: translateY(.45em) scale(.6); } to { opacity: 1; transform: none; } }
.dm-swap { display: inline-grid; }
.dm-swap > * { grid-area: 1 / 1; }
.dm-swap-in { animation: dm-in .32s ease-out both; }
.dm-swap-out { animation: dm-out .32s ease-in both; pointer-events: none; }
@keyframes dm-in { from { opacity: 0; transform: translateY(.6em); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes dm-out { to { opacity: 0; transform: translateY(-.6em); filter: blur(3px); } }
.dm-check circle { stroke-dasharray: 160; stroke-dashoffset: 160; animation: dm-draw .5s ease-out forwards; }
.dm-check path { stroke-dasharray: 40; stroke-dashoffset: 40; animation: dm-draw .3s .42s ease-out forwards; }
@keyframes dm-draw { to { stroke-dashoffset: 0; } }
.dm-shake { animation: dm-shake .42s cubic-bezier(.36,.07,.19,.97) both; }
@keyframes dm-shake { 20%, 60% { transform: translateX(-6px); } 40%, 80% { transform: translateX(6px); } }
.dm-box { position: relative; display: inline-flex; align-items: center; gap: .55em; cursor: pointer; }
.dm-box input { position: absolute; inset-inline-start: 0; top: 50%; margin: 0; opacity: 0; width: 1px; height: 1px; }
.dm-box svg { flex: none; border-radius: 6px; }
.dm-box rect { fill: none; stroke: currentColor; stroke-width: 2; opacity: .55; transition: opacity .2s; }
.dm-box path { fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 22; stroke-dashoffset: 22; transition: stroke-dashoffset .28s ease-out; }
.dm-box input:checked + svg rect { opacity: 1; }
.dm-box input:checked + svg path { stroke-dashoffset: 0; }
.dm-box input:focus-visible + svg { outline: 2px solid currentColor; outline-offset: 2px; }
.dm-shimmer { background: linear-gradient(100deg, currentColor 40%, color-mix(in srgb, currentColor 35%, transparent) 50%, currentColor 60%) 0 0 / 300% 100%; -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; animation: dm-sweep 2.4s linear infinite; }
.dm-shimmer:dir(rtl) { animation-direction: reverse; }
@keyframes dm-sweep { from { background-position: 100% 0; } to { background-position: 0 0; } }
.dm-skeleton { border-radius: 10px; background: linear-gradient(100deg, rgba(127,127,127,.14) 40%, rgba(127,127,127,.28) 50%, rgba(127,127,127,.14) 60%) 0 0 / 300% 100%; animation: dm-sweep 1.4s linear infinite; }
.dm-skeleton:dir(rtl) { animation-direction: reverse; }
.dm-reveal { animation: dm-in .4s ease-out both; }
.dm-icon { display: inline-grid; }
.dm-icon > * { grid-area: 1 / 1; transition: opacity .25s, transform .3s cubic-bezier(.3,1.4,.5,1); }
.dm-icon > [data-on="false"] { opacity: 0; transform: rotate(-90deg) scale(.4); }
.dm-like { display: inline-grid; place-items: center; padding: 6px; border: 0; background: none; color: inherit; cursor: pointer; border-radius: 999px; }
.dm-like > * { grid-area: 1 / 1; }
.dm-like svg { transition: transform .15s; }
.dm-like[aria-pressed="true"] svg { animation: dm-heart .45s cubic-bezier(.3,1.6,.5,1); }
.dm-like[aria-pressed="true"] .dm-burst { animation: dm-burst .5s ease-out forwards; }
.dm-burst { width: 100%; height: 100%; border-radius: 999px; border: 2px solid currentColor; opacity: 0; }
@keyframes dm-heart { 0% { transform: scale(.6); } 60% { transform: scale(1.25); } 100% { transform: scale(1); } }
@keyframes dm-burst { from { opacity: .7; transform: scale(.5); } to { opacity: 0; transform: scale(1.5); } }
.dm-tilt { transition: transform .2s ease-out; transform-style: preserve-3d; will-change: transform; }
.dm-confetti { position: relative; display: inline-block; }
.dm-confetti i { position: absolute; inset-inline-start: 50%; top: 50%; width: 7px; height: 11px; border-radius: 2px; pointer-events: none; opacity: 0; animation: dm-fly .9s cubic-bezier(.2,.7,.3,1) forwards; }
@keyframes dm-fly { 0% { opacity: 1; transform: translate(-50%, -50%) rotate(0); } 100% { opacity: 0; transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))) rotate(var(--r)); } }
.dm-plus { position: relative; display: inline-flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.dm-plus > button { width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 999px; background: currentColor; cursor: pointer; }
.dm-plus > button svg { color: Canvas; transition: transform .3s cubic-bezier(.3,1.4,.5,1); }
.dm-plus > button[aria-expanded="true"] svg { transform: rotate(135deg); }
.dm-plus-panel { clip-path: circle(0 at 22px 0); transition: clip-path .45s cubic-bezier(.4,0,.2,1); }
.dm-plus-panel:dir(rtl) { clip-path: circle(0 at calc(100% - 22px) 0); }
.dm-plus-panel[data-open="true"] { clip-path: circle(150% at 22px 0); }
.dm-plus-panel[data-open="true"]:dir(rtl) { clip-path: circle(150% at calc(100% - 22px) 0); }
.dm-avatars { display: inline-flex; padding: 0; margin: 0; list-style: none; }
.dm-avatars li { width: 40px; height: 40px; margin-inline-start: -12px; display: grid; place-items: center; overflow: hidden; border-radius: 999px; border: 2px solid Canvas; background: color-mix(in srgb, currentColor 18%, Canvas); font: 600 14px/1 system-ui, sans-serif; transition: margin .25s ease, transform .25s ease; }
.dm-avatars li:first-child { margin-inline-start: 0; }
.dm-avatars li img { width: 100%; height: 100%; object-fit: cover; }
.dm-avatars:hover li, .dm-avatars:focus-within li { margin-inline-start: 4px; }
.dm-avatars:hover li:first-child, .dm-avatars:focus-within li:first-child { margin-inline-start: 0; }
.dm-avatars li:hover { transform: translateY(-4px); }
.dm-stack { position: relative; display: grid; }
.dm-stack > * { grid-area: 1 / 1; transition: transform .35s cubic-bezier(.3,1.3,.5,1); }
.dm-stack > :nth-last-child(2) { transform: rotate(-4deg) translateY(4px); }
.dm-stack > :nth-last-child(3) { transform: rotate(4deg) translateY(8px); }
.dm-stack:hover > :nth-last-child(2), .dm-stack:focus-within > :nth-last-child(2) { transform: rotate(-9deg) translate(-22%, 6px); }
.dm-stack:hover > :nth-last-child(3), .dm-stack:focus-within > :nth-last-child(3) { transform: rotate(9deg) translate(22%, 10px); }
.dm-clear { position: relative; display: inline-flex; align-items: center; }
.dm-clear input { font: inherit; padding-inline-end: 2em; }
.dm-clear > button { position: absolute; inset-inline-end: .35em; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; opacity: .6; }
.dm-clear-ghost { position: absolute; inset-inline-start: 0; top: 50%; padding-inline-start: inherit; white-space: pre; pointer-events: none; transform: translateY(-50%); animation: dm-dissolve .5s ease-out forwards; }
@keyframes dm-dissolve { to { opacity: 0; filter: blur(6px); letter-spacing: .3em; } }
.dm-words > span { display: inline-block; opacity: 0; transform: translateY(.5em); transition: opacity .5s ease, transform .5s ease; }
.dm-words[data-seen="true"] > span { opacity: 1; transform: none; }
.dm-organic { position: relative; isolation: isolate; overflow: hidden; border-radius: 16px; }
.dm-organic::before { content: ""; position: absolute; inset: -40%; z-index: -1; background: radial-gradient(closest-side, color-mix(in srgb, currentColor 22%, transparent), transparent) 20% 30% / 50% 50% no-repeat, radial-gradient(closest-side, color-mix(in srgb, currentColor 16%, transparent), transparent) 70% 60% / 60% 60% no-repeat; animation: dm-drift 9s ease-in-out infinite alternate; }
@keyframes dm-drift { 0% { transform: translate(0, 0) rotate(0); } 50% { transform: translate(8%, -6%) rotate(20deg); } 100% { transform: translate(-6%, 5%) rotate(-15deg); } }
.dm-drop { position: relative; display: inline-block; }
.dm-drop-panel { position: absolute; inset-inline-start: 0; top: calc(100% + 6px); min-width: 100%; z-index: 10; transform-origin: top left; transform: scale(.9, .6); opacity: 0; visibility: hidden; transition: transform .22s cubic-bezier(.3,1.3,.5,1), opacity .15s, visibility 0s .22s; }
.dm-drop-panel:dir(rtl) { transform-origin: top right; }
.dm-drop-panel[data-open="true"] { transform: none; opacity: 1; visibility: visible; transition-delay: 0s; }
.dm-toast { position: fixed; inset-inline-end: 20px; bottom: 20px; z-index: 50; transform: translateY(140%); opacity: 0; transition: transform .35s cubic-bezier(.3,1.3,.5,1), opacity .25s; }
.dm-toast[data-open="true"] { transform: none; opacity: 1; }
.dm-more { display: inline-flex; align-items: center; gap: .35em; color: inherit; text-decoration: none; background: linear-gradient(currentColor, currentColor) 0 100% / 0 1px no-repeat; transition: background-size .3s ease; }
.dm-more:dir(rtl) { background-position: 100% 100%; }
.dm-more:hover, .dm-more:focus-visible { background-size: 100% 1px; }
.dm-more svg { transition: transform .3s ease; }
.dm-more:dir(rtl) svg { transform: scaleX(-1); }
.dm-more:hover svg, .dm-more:focus-visible svg { transform: translateX(4px); }
.dm-more:dir(rtl):hover svg, .dm-more:dir(rtl):focus-visible svg { transform: scaleX(-1) translateX(4px); }
@media (prefers-reduced-motion: reduce) {
  .dm-pop, .dm-swap-in, .dm-reveal, .dm-shake, .dm-shimmer, .dm-skeleton, .dm-like svg, .dm-like .dm-burst, .dm-check circle, .dm-check path { animation: none !important; }
  .dm-check circle, .dm-check path, .dm-box path { stroke-dashoffset: 0; transition: none; }
  .dm-box input:not(:checked) + svg path { stroke-dashoffset: 22; }
  .dm-swap-out { display: none; }
  .dm-icon > * { transition: none; }
  .dm-confetti i, .dm-clear-ghost { display: none; }
  .dm-organic::before { animation: none; }
  .dm-plus-panel, .dm-plus > button svg, .dm-avatars li, .dm-stack > *, .dm-words > span, .dm-drop-panel, .dm-toast, .dm-more, .dm-more svg { transition: none; }
}
`

// The styles go into the page once, the first time any move is shown.
function useStyles() {
  useEffect(() => {
    if (document.getElementById('doyen-moves')) return
    const style = document.createElement('style')
    style.id = 'doyen-moves'
    style.textContent = CSS
    document.head.appendChild(style)
  }, [])
}

/** True when the visitor asked for less motion; kept up to date. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

/** A number whose changed digits pop in, for counters, prices and scores. */
export function NumberPop({ value, format, quiet }: { value: number; format?: (value: number) => string; /** Not read aloud on each change, for a number that changes often. */ quiet?: boolean }) {
  useStyles()
  const text = format ? format(value) : value.toLocaleString()
  const before = useRef(text)
  const old = before.current
  useEffect(() => {
    before.current = text
  })
  // Only the characters that changed pop, counted from the end, where digits change.
  const offset = text.length - old.length
  // Digits read left to right in Arabic pages too, so the number is kept apart from the page's direction.
  return (
    <span className="dm-number" aria-live={quiet ? undefined : 'polite'}>
      {[...text].map((char, i) => (
        <span key={`${i}-${char}-${old[i - offset] === char ? 'same' : value}`} className={old[i - offset] === char ? undefined : 'dm-pop'}>
          {char}
        </span>
      ))}
    </span>
  )
}

/** Text that slides out as its new wording slides in, for a button's state or a status. */
export function TextSwap({ text }: { text: string }) {
  useStyles()
  const [shown, setShown] = useState({ now: text, was: '', turn: 0 })
  if (shown.now !== text) setShown({ now: text, was: shown.now, turn: shown.turn + 1 })
  return (
    <span className="dm-swap" aria-live="polite">
      {shown.was && (
        <span key={`was-${shown.turn}`} className="dm-swap-out" aria-hidden="true">
          {shown.was}
        </span>
      )}
      <span key={`now-${shown.turn}`} className={shown.turn ? 'dm-swap-in' : undefined}>
        {shown.now}
      </span>
    </span>
  )
}

/** A circle and a tick that draw themselves, for "done" and "sent". */
export function SuccessCheck({ size = 56, label = 'Done' }: { size?: number; label?: string }) {
  useStyles()
  return (
    <svg className="dm-check" width={size} height={size} viewBox="0 0 52 52" role="img" aria-label={label}>
      <circle cx="26" cy="26" r="24" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M15 27l7 7 15-16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Shakes its content once each time `times` goes up, for a wrong password or a missing field. */
export function Shake({ times, children }: { times: number; children: ReactNode }) {
  useStyles()
  const box = useRef<HTMLDivElement>(null)
  // The class is taken off and put back, so the shake runs again without
  // remounting what is inside, which would empty a field the person typed in.
  useEffect(() => {
    const el = box.current
    if (!el || !times) return
    el.classList.remove('dm-shake')
    void el.offsetWidth
    el.classList.add('dm-shake')
  }, [times])
  return <div ref={box}>{children}</div>
}

/** A checkbox whose tick draws itself. It is a real checkbox, so keyboards and screen readers work. */
export function CheckboxDraw({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  useStyles()
  return (
    <label className="dm-box">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <rect x="1" y="1" width="18" height="18" rx="5" />
        <path d="M5.5 10.5l3 3 6-7" />
      </svg>
      <span>{children}</span>
    </label>
  )
}

/** Text with light passing over it, for "Thinking…" or a headline that waits. */
export function ShimmerText({ children }: { children: ReactNode }) {
  useStyles()
  return <span className="dm-shimmer">{children}</span>
}

/** A soft placeholder while something loads, then the content fades in. */
export function Skeleton({ loading, height = 120, children }: { loading: boolean; height?: number | string; children: ReactNode }) {
  useStyles()
  if (loading) return <div className="dm-skeleton" style={{ height }} aria-busy="true" />
  return <div className="dm-reveal">{children}</div>
}

/** Two icons in one place, turning from one to the other, as menu and close, or play and pause. */
export function IconSwap({ on, off, showing }: { on: ReactNode; off: ReactNode; showing: 'on' | 'off' }) {
  useStyles()
  return (
    <span className="dm-icon">
      <span data-on={showing === 'on'} aria-hidden={showing !== 'on'}>
        {on}
      </span>
      <span data-on={showing === 'off'} aria-hidden={showing !== 'off'}>
        {off}
      </span>
    </span>
  )
}

/** A heart that pops, with a ring, when liked. */
export function LikeButton({ liked, onChange, label = 'Like', size = 26 }: { liked: boolean; onChange: (liked: boolean) => void; label?: string; size?: number }) {
  useStyles()
  return (
    <button type="button" className="dm-like" aria-pressed={liked} aria-label={label} onClick={() => onChange(!liked)}>
      <span className="dm-burst" key={String(liked)} />
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-4 5 5 0 0 1 9 4c-2 4.6-9 9-9 9z"
          fill={liked ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}

/** A card that leans toward the pointer. Flat for touch screens and for less motion. */
export function Tilt({ children, max = 8, style }: { children: ReactNode; max?: number; style?: CSSProperties }) {
  useStyles()
  const reduced = useReducedMotion()
  const [lean, setLean] = useState('')
  function move(e: PointerEvent<HTMLDivElement>) {
    if (reduced || e.pointerType !== 'mouse') return
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width - 0.5
    const y = (e.clientY - box.top) / box.height - 0.5
    setLean(`perspective(800px) rotateX(${(-y * max).toFixed(2)}deg) rotateY(${(x * max).toFixed(2)}deg)`)
  }
  return (
    <div className="dm-tilt" style={{ ...style, transform: lean || undefined }} onPointerMove={move} onPointerLeave={() => setLean('')}>
      {children}
    </div>
  )
}

// A closed panel can't be reached by Tab or a screen reader. Set on the element,
// since React only knows the inert attribute from version 19.
function useInert(closed: boolean) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (panel.current) panel.current.inert = closed
  }, [closed])
  return panel
}

/** A burst of confetti around its content each time `times` goes up, for a finished order or a win. */
export function Confetti({ times, colors = ['#c8391a', '#e9a23b', '#2f7d4f', '#3b6fd4'], children }: { times: number; colors?: string[]; children: ReactNode }) {
  useStyles()
  const pieces = Array.from({ length: times ? 24 : 0 }, (_, i) => {
    const angle = (i / 24) * Math.PI * 2 + ((times * 7) % 10) / 10
    const far = 60 + ((i * 37 + times * 13) % 50)
    return {
      '--x': `${Math.round(Math.cos(angle) * far)}px`,
      '--y': `${Math.round(Math.sin(angle) * far - 20)}px`,
      '--r': `${(i * 53) % 360}deg`,
      background: colors[i % colors.length],
    } as CSSProperties
  })
  return (
    <span className="dm-confetti">
      {children}
      <span key={times} aria-hidden="true">
        {pieces.map((style, i) => (
          <i key={i} style={style} />
        ))}
      </span>
    </span>
  )
}

/** A round plus that turns into a close sign, and a panel that grows out of it. */
export function PlusReveal({ open, onChange, label, children }: { open: boolean; onChange: (open: boolean) => void; label: string; children: ReactNode }) {
  useStyles()
  const id = useId()
  const panel = useInert(!open)
  return (
    <div className="dm-plus">
      <button type="button" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => onChange(!open)}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 3v14M3 10h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </button>
      <div ref={panel} id={id} className="dm-plus-panel" data-open={open}>
        {children}
      </div>
    </div>
  )
}

/** Faces that overlap, and spread apart when the pointer or the keyboard reaches them. */
export function AvatarGroup({ people }: { people: { name: string; picture?: string }[] }) {
  useStyles()
  return (
    <ul className="dm-avatars">
      {people.map((person) => (
        <li key={person.name} title={person.name} tabIndex={0} aria-label={person.name}>
          {person.picture ? <img src={person.picture} alt="" /> : [...person.name][0]}
        </li>
      ))}
    </ul>
  )
}

/** Up to three cards in a pile that fan out on hover. The last child is on top. */
export function CardStack({ children }: { children: ReactNode }) {
  useStyles()
  return (
    <div className="dm-stack" tabIndex={0}>
      {children}
    </div>
  )
}

/** A text field whose words dissolve when it is cleared. */
export function ClearableInput({ value, onChange, label, clearLabel = 'Clear' }: { value: string; onChange: (value: string) => void; label: string; clearLabel?: string }) {
  useStyles()
  const [ghost, setGhost] = useState({ text: '', turn: 0 })
  return (
    <span className="dm-clear">
      <input value={value} aria-label={label} onChange={(e) => onChange(e.target.value)} />
      {ghost.text && (
        <span key={ghost.turn} className="dm-clear-ghost" aria-hidden="true">
          {ghost.text}
        </span>
      )}
      {value && (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={() => {
            setGhost({ text: value, turn: ghost.turn + 1 })
            onChange('')
          }}
        >
          ×
        </button>
      )}
    </span>
  )
}

/** A line whose words rise in, one after another, when it scrolls into view. */
export function TextReveal({ text, step = 0.06 }: { text: string; step?: number }) {
  useStyles()
  const line = useRef<HTMLSpanElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = line.current
    if (!el) return
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { threshold: 0.4 })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return (
    <span ref={line} className="dm-words" data-seen={seen} aria-label={text}>
      {text.split(/(\s+)/).map((word, i) =>
        /^\s+$/.test(word) ? word : (
          <span key={i} aria-hidden="true" style={{ transitionDelay: `${(i / 2) * step}s` }}>
            {word}
          </span>
        ),
      )}
    </span>
  )
}

/** Soft light drifting slowly behind its content, for a hero or a highlighted card. */
export function OrganicShimmer({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  useStyles()
  return (
    <div className="dm-organic" style={style}>
      {children}
    </div>
  )
}

/** A button whose menu grows out of it. Escape and a click outside close it. */
export function DropdownMorph({ label, children }: { label: ReactNode; children: ReactNode }) {
  useStyles()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  const panel = useInert(!open)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div ref={box} className="dm-drop">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {label}
      </button>
      <div ref={panel} id={id} className="dm-drop-panel" data-open={open}>
        {children}
      </div>
    </div>
  )
}

/** A message that slides in at the page's bottom corner, and away again. */
export function Toast({ open, children }: { open: boolean; children: ReactNode }) {
  useStyles()
  return (
    <div className="dm-toast" data-open={open} role="status" aria-hidden={!open}>
      {children}
    </div>
  )
}

/** A "learn more" link whose arrow slides on and a line that draws under it. The arrow turns for right to left. */
export function LearnMore({ href, children }: { href: string; children: ReactNode }) {
  useStyles()
  return (
    <a className="dm-more" href={href}>
      {children}
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </a>
  )
}
