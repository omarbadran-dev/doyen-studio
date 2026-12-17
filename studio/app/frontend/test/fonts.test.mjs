import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FONTS, MONO_FONTS, fontsFor, monoStack, stackFor } from '../src/fonts.ts'

test('Arabic only offers fonts with Arabic letters', () => {
  assert.ok(fontsFor('ar').every((f) => f.arabic))
  assert.ok(fontsFor('en').some((f) => !f.arabic))
})

test('a font without Arabic falls back to the default in Arabic', () => {
  assert.equal(stackFor('georgia', 'ar'), FONTS[0].stack)
  assert.match(stackFor('georgia', 'en'), /Georgia/)
})

test('an unknown key gets the default stack', () => {
  assert.equal(stackFor('nope', 'en'), FONTS[0].stack)
  assert.equal(monoStack('nope'), MONO_FONTS[0].stack)
})
