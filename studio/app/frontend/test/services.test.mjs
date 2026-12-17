import { test } from 'node:test'
import assert from 'node:assert/strict'
import { colourOf, initials } from '../src/services.ts'

test('a mark shows the first letters of a service name', () => {
  assert.equal(initials('GitHub Copilot'), 'GC')
  assert.equal(initials('LM Studio'), 'LS')
  assert.equal(initials('Ollama'), 'Ol')
  assert.equal(initials('Codex'), 'Co')
})

test('the same name always gets the same colour', () => {
  assert.equal(colourOf('Ollama'), colourOf('Ollama'))
  assert.match(colourOf('Codex'), /^#[0-9a-f]{6}$/)
})
