import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHARACTERS, characterOf } from '../src/characters.ts'

test('every character is drawn on the 12 by 12 grid in the letters Studio keeps', () => {
  for (const c of CHARACTERS) {
    if (c.id === 'falcon') {
      assert.deepEqual(c.pixels, [], 'the falcon is drawn from its own pixels')
      continue
    }
    assert.equal(c.pixels.length, 12, c.id)
    let filled = 0
    for (const row of c.pixels) {
      assert.match(row, /^[.blsawd]{12}$/, `${c.id}: ${row}`)
      filled += row.replace(/\./g, '').length
    }
    assert.ok(filled >= 12, `${c.id} is barely drawn`)
    for (const colour of [c.body, c.belly, c.scarf, c.accent]) assert.match(colour, /^#[0-9a-f]{6}$/, c.id)
  }
})

test('each character has its own id, picture and a name in both languages', () => {
  assert.equal(new Set(CHARACTERS.map((c) => c.id)).size, CHARACTERS.length)
  assert.equal(new Set(CHARACTERS.map((c) => c.pixels.join('/'))).size, CHARACTERS.length)
  for (const c of CHARACTERS) assert.ok(c.name.ar && c.name.en, c.id)
})

test('a look is traced back to the character it came from', () => {
  assert.equal(characterOf({ pixels: [] })?.id, 'falcon')
  assert.equal(characterOf({ pixels: null })?.id, 'falcon')
  const owl = CHARACTERS.find((c) => c.id === 'owl')
  assert.equal(characterOf({ pixels: [...owl.pixels] })?.id, 'owl')
  assert.equal(characterOf({ pixels: owl.pixels.map((r, i) => (i ? r : 'b'.repeat(12))) }), undefined)
})
