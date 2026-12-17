import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PALETTES, accentFor, contrast, lowContrast, onAccent } from '../src/colours.ts'

test("Studio's own palette leaves the style sheet alone", () => {
  assert.equal(accentFor({ palette: 'cairo', accent: '' }, false), null)
  assert.equal(accentFor(undefined, true), null)
})

test('a palette gives its light or dark accent, and a custom one only a plain colour', () => {
  const nile = PALETTES.find((p) => p.key === 'nile')
  assert.equal(accentFor({ palette: 'nile', accent: '' }, false), nile.light)
  assert.equal(accentFor({ palette: 'nile', accent: '' }, true), nile.dark)
  assert.equal(accentFor({ palette: 'custom', accent: '#2266aa' }, false), '#2266aa')
  assert.equal(accentFor({ palette: 'custom', accent: 'red; x: y' }, false), null)
})

test('text on the accent is whichever of white or dark reads better', () => {
  assert.equal(onAccent('#1f6f8b'), '#ffffff')
  assert.equal(onAccent('#f2e94e'), '#1c0f0a')
})

test('every ready-made palette reads well on its own page', () => {
  for (const p of PALETTES) {
    assert.ok(!lowContrast(p.light, false), `${p.key} light`)
    assert.ok(!lowContrast(p.dark, true), `${p.key} dark`)
    assert.ok(contrast(p.light, onAccent(p.light)) >= 4.5, `${p.key} button text`)
  }
  assert.ok(lowContrast('#fff8e0', false))
})
