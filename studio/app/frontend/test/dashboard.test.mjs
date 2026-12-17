// Run with: npm test  (Node 22.18 or newer reads the TypeScript itself)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrange, clampWidth, dropIndex, hide, justFinished, move, moveTo, show } from '../src/dashboard.ts'

const PARTS = ['progress', 'tasks', 'services', 'tokens', 'today']
const none = { order: [], hidden: [] }

test('with no arrangement the parts keep their usual order', () => {
  assert.deepEqual(arrange(PARTS, none).shown, PARTS)
})

test('parts can be moved, hidden and brought back', () => {
  let layout = move(PARTS, none, 'tokens', -1)
  assert.deepEqual(arrange(PARTS, layout).shown, ['progress', 'tasks', 'tokens', 'services', 'today'])

  layout = hide(layout, 'tasks')
  let view = arrange(PARTS, layout)
  assert.deepEqual(view.shown, ['progress', 'tokens', 'services', 'today'])
  assert.deepEqual(view.hidden, ['tasks'])

  // Moving skips the hidden part.
  layout = move(PARTS, layout, 'tokens', -1)
  assert.deepEqual(arrange(PARTS, layout).shown, ['tokens', 'progress', 'services', 'today'])

  layout = show(layout, 'tasks')
  view = arrange(PARTS, layout)
  assert.deepEqual(view.hidden, [])
  assert.equal(view.shown.length, PARTS.length)

  // Nothing past either end.
  assert.deepEqual(move(PARTS, layout, view.shown[0], -1), layout)
  assert.deepEqual(move(PARTS, layout, view.shown.at(-1), 1), layout)
})

test('a new part shows up in its usual place, and unknown ones are dropped', () => {
  const layout = { order: ['today', 'progress', 'tokens', 'gone'], hidden: ['gone'] }
  const view = arrange(PARTS, layout)
  assert.deepEqual(view.shown, ['today', 'progress', 'tasks', 'services', 'tokens'])
  assert.deepEqual(view.hidden, [])
})

test('tasks finishing between two reads are just finished', () => {
  const before = [
    { number: 1, title: 'Home page', done: true },
    { number: 2, title: 'Contact form', done: false },
    { number: 3, title: 'Gallery', done: false },
  ]
  const now = [
    { number: 1, title: 'Home page', done: true },
    { number: 2, title: 'Contact form', done: true },
    { number: 3, title: 'Gallery', done: false },
    { number: 4, title: 'New and done', done: true },
  ]
  assert.deepEqual(
    justFinished(before, now).map((t) => t.number),
    [2],
  )
  assert.deepEqual(justFinished(undefined, now), [], 'nothing on the first read')
})

test('a dragged part lands before the part it is dropped on, or last', () => {
  const parts = ['a', 'b', 'c', 'd']
  const empty = { order: [], hidden: [] }
  assert.deepEqual(arrange(parts, moveTo(parts, empty, 'd', 0)).shown, ['d', 'a', 'b', 'c'])
  assert.deepEqual(arrange(parts, moveTo(parts, empty, 'a', 4)).shown, ['b', 'c', 'd', 'a'])
  assert.deepEqual(arrange(parts, moveTo(parts, empty, 'a', 2)).shown, ['b', 'a', 'c', 'd'])
  // Dropped where it already is: nothing changes.
  assert.equal(moveTo(parts, empty, 'b', 1), empty)
  assert.equal(moveTo(parts, empty, 'b', 2), empty)
})

test('a drag skips hidden parts, and they keep their place', () => {
  const parts = ['a', 'b', 'c', 'd']
  const layout = { order: [], hidden: ['b'] }
  const next = moveTo(parts, layout, 'd', 1) // before c, among a, c, d
  assert.deepEqual(arrange(parts, next).shown, ['a', 'd', 'c'])
  assert.deepEqual(next.hidden, ['b'])
})

test('the pointer picks the first part whose middle is below it', () => {
  assert.equal(dropIndex([50, 150, 250], 10), 0)
  assert.equal(dropIndex([50, 150, 250], 120), 1)
  assert.equal(dropIndex([50, 150, 250], 400), 3)
})

test('a column keeps a width people can use', () => {
  assert.equal(clampWidth(undefined, 200, 400, 248), 248)
  assert.equal(clampWidth(90, 200, 400, 248), 200)
  assert.equal(clampWidth(999, 200, 400, 248), 400)
  assert.equal(clampWidth(301.6, 200, 400, 248), 302)
})
