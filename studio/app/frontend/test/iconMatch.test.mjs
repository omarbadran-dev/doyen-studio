// Run with: node --test test/
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SIZE, gridOf, importOf, likeness, normalize } from '../src/iconMatch.ts'

// A picture of `size` × `size` with ink wherever draw(x, y) says so.
function picture(size, draw) {
  const pixels = new Uint8Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) pixels[y * size + x] = draw(x, y) ? 255 : 0
  return pixels
}
const ring = (size, r, cx = size / 2, cy = size / 2) =>
  picture(size, (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) < 1.2)
const box = (size, a, b) => picture(size, (x, y) => x >= a && x <= b && y >= a && y <= b && (x === a || x === b || y === a || y === b))
const cross = (size) => picture(size, (x, y) => Math.abs(x - y) < 1 || Math.abs(x + y - size + 1) < 1)
const shape = (pixels, size) => gridOf(normalize(pixels, size, size))

test('nothing drawn gives nothing to match', () => {
  assert.equal(normalize(new Uint8Array(100), 10, 10), null)
})

test('where and how big a drawing is does not matter', () => {
  const small = normalize(ring(200, 20, 40, 150), 200, 200)
  const big = normalize(ring(200, 90), 200, 200)
  assert.equal(small.length, SIZE * SIZE)
  const a = gridOf(small)
  const b = gridOf(big)
  assert.ok(likeness(a, b) >= 85, `a small and a big circle are ${likeness(a, b)}% alike`)
})

test('a drawing matches its own shape best', () => {
  const circle = shape(ring(120, 50), 120)
  const square = shape(box(120, 10, 110), 120)
  const x = shape(cross(120), 120)
  const sketch = shape(ring(300, 100), 300)
  assert.ok(likeness(sketch, circle) > likeness(sketch, square))
  assert.ok(likeness(sketch, square) > likeness(sketch, x))
  assert.equal(likeness(circle, circle), 100)
})

test('the import line for each library', () => {
  assert.equal(importOf('lucide', 'ArrowRight'), "import { ArrowRight } from 'lucide-react'")
  assert.equal(importOf('tabler', 'arrow-right'), "import { IconArrowRight } from '@tabler/icons-react'")
  assert.equal(importOf('tabler', 'a-b-2'), "import { IconAB2 } from '@tabler/icons-react'")
})
