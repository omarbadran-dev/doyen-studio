import type { Look } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/settings'
import type { Mood } from '../assistant'
import { useSettings } from '../settings'

// The falcon's own pixels: . empty, b body, l belly, s scarf, a accent, w white, d dark.
export const FALCON_PIXELS = [
  '....bbbb....',
  '...bbbbbb...',
  '..bwdbbdwb..',
  '..bdbaabdb..',
  '...ssssss...',
  '..bssssssb..',
  '.bblllllssb.',
  '.bbllllllsb.',
  '.bbllllllbb.',
  '..bbllllbb..',
  '...b.bb.b...',
  '...aa..aa...',
]

// Accessories drawn over the pixels, on the same 12 by 12 grid.
const ACCESSORIES: Record<string, { fill: 'dark' | 'accent' | 'scarf' | 'white'; d: string }[]> = {
  glasses: [{ fill: 'dark', d: 'M2 2h3v1H2zM7 2h3v1H7zM5 2h2v1H5z' }],
  cap: [
    { fill: 'scarf', d: 'M3 0h6v1H3zM2 1h8v1H2z' },
    { fill: 'dark', d: 'M8 1h3v1H8z' },
  ],
  flower: [
    { fill: 'white', d: 'M9 0h1v1H9zM8 1h1v1H8zM10 1h1v1H10zM9 2h1v1H9z' },
    { fill: 'accent', d: 'M9 1h1v1H9z' },
  ],
}

// pixelsPath turns the rows into one path for each letter.
function pixelsPath(rows: string[], letter: string) {
  let d = ''
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === letter) d += `M${x} ${y}h1v1H${x}z`
  })
  return d
}

// The assistant: a small pixel falcon with a scarf by default, drawn on a 12 by
// 12 grid as the person chose it in Settings. With a mood it moves a little and
// holds a sign of what it is doing.
export function Falcon({ size = 56, label, mood, look }: { size?: number; label?: string; mood?: Mood; look?: Look }) {
  const { settings } = useSettings()
  const l = look ?? settings.look
  const rows = l?.pixels?.length === 12 ? l.pixels : FALCON_PIXELS
  const colours: Record<string, string> = {
    b: l?.body || '#8a5a2b',
    l: l?.belly || '#ecd9b0',
    s: l?.scarf || '#2e7a4f',
    a: l?.accent || '#f2b134',
    w: '#ffffff',
    d: '#1b1612',
  }
  const named = { dark: colours.d, accent: colours.a, scarf: colours.s, white: colours.w }
  const name = label ?? (l?.name || undefined)
  const bird = (
    <svg
      className={mood ? `falcon falcon-${mood}` : 'falcon'}
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      role={name ? 'img' : undefined}
      aria-label={name}
      aria-hidden={name ? undefined : true}
    >
      {Object.keys(colours).map((letter) => {
        const d = pixelsPath(rows, letter)
        return d ? <path key={letter} fill={colours[letter]} d={d} /> : null
      })}
      {(ACCESSORIES[l?.accessory ?? ''] ?? []).map((part, i) => (
        <path key={`x${i}`} fill={named[part.fill]} d={part.d} />
      ))}
    </svg>
  )
  if (!mood || mood === 'idle') return bird
  return (
    <span className="falcon-with" style={{ width: size * 1.5, height: size }}>
      {bird}
      <Sign mood={mood} size={size / 2} />
    </span>
  )
}
// A small pixel sign beside the falcon, on an 8 by 8 grid, in the page's colours.
function Sign({ mood, size }: { mood: Exclude<Mood, 'idle'>; size: number }) {
  const shapes: Record<typeof mood, string> = {
    reading: 'M0 1h3v1H0zM5 1h3v1H5zM0 2h1v5H0zM7 2h1v5H7zM3 2h2v5H3zM1 6h2v1H1zM5 6h2v1H5z', // an open book
    thinking: 'M0 5h2v2H0zM3 5h2v2H3zM6 5h2v2H6z', // three dots
    writing: 'M6 0h2v2H6zM5 2h2v1H5zM4 3h2v1H4zM3 4h2v1H3zM2 5h2v1H2zM1 6h2v1H1zM0 7h1v1H0z', // a pencil
    testing: 'M7 1h1v1H7zM6 2h1v1H6zM5 3h1v1H5zM0 4h1v1H0zM4 4h1v1H4zM1 5h1v1H1zM3 5h1v1H3zM2 6h1v1H2z', // a tick
    waiting: 'M2 0h4v1H2zM1 1h1v2H1zM6 1h1v2H6zM5 3h1v1H5zM4 4h1v1H4zM3 4h1v2H3zM3 7h1v1H3z', // a question mark
    done: 'M3 0h2v2H3zM2 2h4v1H2zM0 3h8v1H0zM1 4h6v1H1zM2 5h4v1H2zM1 6h2v1H1zM5 6h2v1H5zM0 7h2v1H0zM6 7h2v1H6z', // a star
  }
  return (
    <svg className={`falcon-sign sign-${mood}`} width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden>
      <path fill="currentColor" d={shapes[mood]} />
    </svg>
  )
}
