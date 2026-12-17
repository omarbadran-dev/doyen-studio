// Run with: npm test  (Node 22.18 or newer reads the TypeScript itself)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shapeLine, forTerminal } from '../src/ui/arabic.ts'

const cp = (s) => [...s].map((c) => c.codePointAt(0).toString(16))

test('a word gets its joined letter forms, in the order the eye reads it on a grid', () => {
  // سلام: seen initial, lam medial, alef final, meem isolated (alef does not join forward); then reversed
  const out = shapeLine('سلام')
  assert.deepEqual(cp(out), ['fee1', 'fe8e', 'fee0', 'feb3'])
})

test('every letter keeps one cell, so programs that draw the screen stay in place', () => {
  for (const s of ['لا', 'مرحبا بالعالم', 'السلام عليكم ورحمة الله', 'أهلاً']) {
    assert.equal([...shapeLine(s)].length, [...s].length, s)
  }
})

test('Latin text is left alone, and an Arabic phrase next to it turns on its own', () => {
  const out = shapeLine('open مرحبا now')
  assert.ok(out.startsWith('open '))
  assert.ok(out.endsWith(' now'))
  assert.equal([...out].length, 'open مرحبا now'.length)
})

test('numbers inside Arabic keep their own order', () => {
  const out = shapeLine('عندي 12 ملف')
  assert.ok(out.includes('12'))
  assert.ok(!out.includes('21'))
})

test('a vowel mark stays after its letter', () => {
  const out = shapeLine('بَ')
  assert.deepEqual(cp(out), ['fe8f', '64e'])
})

test('brackets inside Arabic turn round', () => {
  const out = shapeLine('(نعم)')
  assert.equal(out[0], '(')
  assert.equal(out[out.length - 1], ')')
})

test('control sequences pass through untouched, and only the text between them changes', () => {
  const raw = '\x1b[31mمرحبا\x1b[0m\r\n\x1b]0;عنوان\x07ok'
  const out = forTerminal(raw)
  assert.ok(out.startsWith('\x1b[31m'))
  assert.ok(out.includes('\x1b[0m\r\n\x1b]0;'))
  assert.ok(out.endsWith('\x07ok'))
  assert.equal([...out].length, [...raw].length)
})

test('text with no Arabic comes back as the same string', () => {
  const s = '\x1b[2J\x1b[H$ ls -la\r\n'
  assert.equal(forTerminal(s), s)
})
