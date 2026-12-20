import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_KEYS, clash, comboOf, keysFor, shortcutKey, show } from '../src/keys.ts'

const press = (code, mods = {}) => ({ code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods })

test('a key press is written the same way on every system', () => {
  assert.equal(comboOf(press('KeyN', { ctrlKey: true }), false), 'Mod+N')
  assert.equal(comboOf(press('KeyN', { metaKey: true }), true), 'Mod+N')
  assert.equal(comboOf(press('KeyK', { ctrlKey: true, altKey: true, shiftKey: true }), false), 'Mod+Alt+Shift+K')
  assert.equal(comboOf(press('Comma', { ctrlKey: true }), false), 'Mod+,')
  assert.equal(comboOf(press('F2'), false), 'F2')
  assert.equal(comboOf(press('Digit3', { altKey: true }), false), 'Alt+3')
})

test('plain typing and lone modifiers are never a shortcut', () => {
  assert.equal(comboOf(press('KeyN'), false), null)
  assert.equal(comboOf(press('KeyF'), false), null)
  assert.equal(comboOf(press('ShiftLeft', { shiftKey: true }), false), null)
  assert.equal(comboOf(press('KeyN', { metaKey: true }), false), null) // Cmd means nothing off a Mac
})

test('a combo reads as Ctrl on Windows and Linux, and as symbols on a Mac', () => {
  assert.equal(show('Mod+Shift+N', false), 'Ctrl+Shift+N')
  assert.equal(show('Mod+Shift+N', true), '⌘⇧N')
  assert.equal(show('Mod+,', false), 'Ctrl+,')
  assert.equal(show('off', false), '')
})

test("the person's own keys win, and two actions can't share keys", () => {
  const keys = keysFor({ panel: 'Mod+J', nonsense: 'F1' })
  assert.equal(keys.panel, 'Mod+J')
  assert.equal(keys.settings, DEFAULT_KEYS.settings)
  assert.equal(clash(keys, 'settings', 'Mod+J'), 'panel')
  assert.equal(clash(keys, 'panel', 'Mod+J'), null)
  assert.equal(clash(keys, 'panel', 'off'), null)
})

test('copy and paste keys work with an Arabic keyboard layout', () => {
  // The key marked C types "ؤ" and the key marked V types "ر" on an Arabic layout.
  assert.equal(shortcutKey({ key: 'ؤ', code: 'KeyC' }), 'c')
  assert.equal(shortcutKey({ key: 'ر', code: 'KeyV' }), 'v')
  assert.equal(shortcutKey({ key: 'C', code: 'KeyC' }), 'c')
  assert.equal(shortcutKey({ key: 'Insert', code: 'Insert' }), 'insert')
  assert.equal(shortcutKey({ key: 'v' }), 'v')
})
