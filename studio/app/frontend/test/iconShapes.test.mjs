// Run with: node --test test/
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { absoluteStart, iconShapes, pathOf, shapeOf } from '../iconShapes.mjs'

test('each kind of SVG element becomes path data', () => {
  assert.equal(pathOf(['line', { x1: 1, y1: 2, x2: 3, y2: 4 }]), 'M1 2L3 4')
  assert.equal(pathOf(['polyline', { points: '1 2 3 4 5 6' }]), 'M1 2L3 4L5 6')
  assert.equal(pathOf(['polygon', { points: '1,2 3,4' }]), 'M1 2L3 4Z')
  assert.equal(pathOf(['circle', { cx: 12, cy: 12, r: 10 }]), 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z')
  assert.equal(pathOf(['rect', { x: 2, y: 3, width: 4, height: 5 }]), 'M2 3h4v5h-4Z')
  assert.match(pathOf(['rect', { x: 2, y: 2, width: 20, height: 20, rx: 2 }]), /^M4 2h16a2 2 0 0 1 2 2v16/)
  assert.equal(pathOf(['path', { d: 'M0 0L1 1' }]), 'M0 0L1 1')
})

test('a path opening with a relative move still starts where it says when joined', () => {
  assert.equal(absoluteStart('m12 5 7 7-7 7'), 'M12 5l7 7-7 7')
  assert.equal(absoluteStart('m-1.5.5h3'), 'M-1.5 .5h3')
  assert.equal(absoluteStart('M5 12h14'), 'M5 12h14')
  const [lines] = shapeOf([
    ['path', { d: 'M5 12h14' }],
    ['path', { d: 'm12 5 7 7-7 7' }],
  ])
  assert.equal(lines, 'M5 12h14M12 5l7 7-7 7')
})

test('filled parts are kept apart from lines', () => {
  const [lines, filled] = shapeOf([
    ['path', { d: 'M0 0L1 1' }],
    ['circle', { cx: 5, cy: 5, r: 1, fill: 'currentColor' }],
  ])
  assert.equal(lines, 'M0 0L1 1')
  assert.match(filled, /^M4 5a1 1/)
})

test('both libraries are listed, each shape once', () => {
  const rows = iconShapes().trim().split('\n')
  const lucide = rows.filter((r) => r.startsWith('lucide\t'))
  const tabler = rows.filter((r) => r.startsWith('tabler\t'))
  assert.ok(lucide.length > 1500, `${lucide.length} Lucide icons`)
  assert.ok(tabler.length > 4000, `${tabler.length} Tabler icons`)
  assert.ok(rows.includes('lucide\tCircle\tM2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z\t'))
  const shapes = rows.map((r) => r.split('\t').slice(0, 1).concat(r.split('\t').slice(2)).join('\t'))
  assert.equal(new Set(shapes).size, rows.length)
})
