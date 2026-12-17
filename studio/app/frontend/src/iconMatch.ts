// Matching a sketch to icons (#136). Both are turned into the same small grid:
// the ink cropped, scaled to fit and centred. Two drawings are close when each
// one's ink lies near the other's, measured with a distance map of each grid.

export const SIZE = 32

export type Grid = {
  /** Where the ink is, as indexes into the SIZE × SIZE grid. */
  ink: Uint16Array
  /** How far each cell is from the nearest ink, in cells (capped at 255). */
  near: Uint8Array
}

/**
 * The ink of a width × height picture (any value above 0 is ink), cropped to
 * what was drawn, scaled to fit SIZE × SIZE with its shape kept, and centred.
 * Returns null when nothing was drawn.
 */
export function normalize(pixels: ArrayLike<number>, width: number, height: number, pad = 1): Uint8Array | null {
  let left = width
  let top = height
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (pixels[y * width + x] > 0) {
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        if (y > bottom) bottom = y
      }
  if (right < 0) return null
  const w = right - left + 1
  const h = bottom - top + 1
  const room = SIZE - 2 * pad
  const scale = room / Math.max(w, h)
  const offsetX = pad + (room - w * scale) / 2
  const offsetY = pad + (room - h * scale) / 2
  const grid = new Uint8Array(SIZE * SIZE)
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      if (pixels[y * width + x] <= 0) continue
      const gx = Math.min(SIZE - 1, Math.floor(offsetX + (x - left) * scale))
      const gy = Math.min(SIZE - 1, Math.floor(offsetY + (y - top) * scale))
      grid[gy * SIZE + gx] = 1
    }
  return grid
}

/** The distance map and ink list of a normalized grid. */
export function gridOf(cells: Uint8Array): Grid {
  // Two passes of a 3-4 chamfer map: 3 for a step across, 4 for a step corner to corner.
  const far = 255 * 3
  const map = new Uint16Array(SIZE * SIZE)
  const ink: number[] = []
  for (let i = 0; i < map.length; i++) {
    map[i] = cells[i] ? 0 : far
    if (cells[i]) ink.push(i)
  }
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= SIZE || y >= SIZE ? far : map[y * SIZE + x])
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x
      map[i] = Math.min(map[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4)
    }
  for (let y = SIZE - 1; y >= 0; y--)
    for (let x = SIZE - 1; x >= 0; x--) {
      const i = y * SIZE + x
      map[i] = Math.min(map[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4)
    }
  const near = new Uint8Array(SIZE * SIZE)
  for (let i = 0; i < map.length; i++) near[i] = Math.min(255, Math.round(map[i] / 3))
  return { ink: Uint16Array.from(ink), near }
}

/** How alike two drawings look, from 0 to 100. */
export function likeness(a: Grid, b: Grid): number {
  if (!a.ink.length || !b.ink.length) return 0
  let ab = 0
  for (const i of a.ink) ab += b.near[i]
  let ba = 0
  for (const i of b.ink) ba += a.near[i]
  // The worse of the two ways counts most: a sketch of a circle shouldn't
  // match a circle with ten more things inside it.
  const one = ab / a.ink.length
  const other = ba / b.ink.length
  const apart = 0.35 * Math.min(one, other) + 0.65 * Math.max(one, other)
  return Math.max(0, Math.round(100 * (1 - apart / 4)))
}

/** The line to paste into a site built with the kit. */
export function importOf(library: 'lucide' | 'tabler', name: string): string {
  if (library === 'lucide') return `import { ${name} } from 'lucide-react'`
  const component = 'Icon' + name.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('')
  return `import { ${component} } from '@tabler/icons-react'`
}
