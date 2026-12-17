// The icons of the site kit's two libraries, Lucide and Tabler, as one SVG
// path each, so Studio can draw them and match them to a sketch (#136). Run
// when Studio is built; nothing here ships but the file it writes.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { icons as lucide } from 'lucide'

const require = createRequire(import.meta.url)
const n = (value) => Number(value ?? 0)
const NUMBER = /^\s*,?\s*(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/i

/**
 * A path that opens with a relative "m" starts at that point only on its own:
 * joined after another path it would start from where that one ends. So the
 * opening move is made absolute, and the points after it stay relative.
 */
export function absoluteStart(d) {
  const rest = d.trimStart()
  if (rest[0] !== 'm') return d
  let tail = rest.slice(1)
  const xy = []
  for (let i = 0; i < 2; i++) {
    const found = NUMBER.exec(tail)
    if (!found) return d
    xy.push(found[1])
    tail = tail.slice(found[0].length)
  }
  return `M${xy[0]} ${xy[1]}${NUMBER.test(tail) ? 'l' : ''}${tail.replace(/^\s*,?\s*/, '')}`
}

/** One SVG element of an icon, as path data. */
export function pathOf([tag, a]) {
  switch (tag) {
    case 'path':
      return absoluteStart(a.d)
    case 'line':
      return `M${n(a.x1)} ${n(a.y1)}L${n(a.x2)} ${n(a.y2)}`
    case 'polyline':
    case 'polygon': {
      const p = String(a.points).trim().split(/[\s,]+/).map(Number)
      const pairs = []
      for (let i = 0; i + 1 < p.length; i += 2) pairs.push(`${p[i]} ${p[i + 1]}`)
      return `M${pairs.join('L')}${tag === 'polygon' ? 'Z' : ''}`
    }
    case 'circle':
    case 'ellipse': {
      const rx = n(a.rx ?? a.r)
      const ry = n(a.ry ?? a.r)
      const cx = n(a.cx)
      const cy = n(a.cy)
      return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`
    }
    case 'rect': {
      const x = n(a.x)
      const y = n(a.y)
      const w = n(a.width)
      const h = n(a.height)
      const rx = Math.min(n(a.rx ?? a.ry), w / 2)
      const ry = Math.min(n(a.ry ?? a.rx), h / 2)
      if (!rx || !ry) return `M${x} ${y}h${w}v${h}h${-w}Z`
      return (
        `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}` +
        `h${-(w - 2 * rx)}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${-(h - 2 * ry)}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`
      )
    }
    default:
      return ''
  }
}

/** An icon's lines and, apart, the parts it fills, such as dots. */
export function shapeOf(nodes) {
  const lines = []
  const filled = []
  for (const node of nodes) {
    const fill = node[1].fill
    ;(fill && fill !== 'none' ? filled : lines).push(pathOf(node))
  }
  return [lines.join(''), filled.join('')]
}

/** "lucide" or "tabler", name, lines, filled: one icon a line, the same shape once. */
export function iconShapes() {
  const tabler = JSON.parse(readFileSync(require.resolve('@tabler/icons/tabler-nodes-outline.json'), 'utf8'))
  const rows = []
  for (const [library, set] of [
    ['lucide', lucide],
    ['tabler', tabler],
  ]) {
    const seen = new Set()
    for (const [name, nodes] of Object.entries(set)) {
      const [lines, filled] = shapeOf(nodes)
      const key = lines + '|' + filled
      if (!lines && !filled) continue
      if (seen.has(key)) continue
      seen.add(key)
      rows.push([library, name, lines, filled].join('\t'))
    }
  }
  return rows.join('\n') + '\n'
}
