// Run with: node --test test/  (Node 22.18 or newer reads the TypeScript itself)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { moodOf } from '../src/assistant.ts'

const act = (kind, title, status = 'running') => ({ kind: 'action', act: { kind, title, status } })

test('each kind of work has its mood', () => {
  assert.equal(moodOf('working', [act('read', 'src/App.tsx')]), 'reading')
  assert.equal(moodOf('working', [act('search', 'Button')]), 'reading')
  assert.equal(moodOf('working', [act('web', 'https://example.com')]), 'reading')
  assert.equal(moodOf('working', [act('edit', 'src/App.tsx')]), 'writing')
  assert.equal(moodOf('working', [act('run', 'npm test')]), 'testing')
  assert.equal(moodOf('working', [act('run', 'doyen-check --paths=/')]), 'testing')
  assert.equal(moodOf('working', [act('run', 'npx playwright test')]), 'testing')
  assert.equal(moodOf('working', [act('run', 'ls -la')]), 'thinking')
  assert.equal(moodOf('working', [{ kind: 'thought', text: '…' }]), 'thinking')
  assert.equal(moodOf('working', [{ kind: 'you', text: 'hi' }]), 'thinking')
})

test('a finished action is no longer what it is doing', () => {
  assert.equal(moodOf('working', [act('edit', 'a.ts', 'done')]), 'thinking')
  // Tokens and notices do not change the mood; the action before them does.
  assert.equal(moodOf('working', [act('edit', 'a.ts'), { kind: 'tokens' }, { kind: 'notice' }]), 'writing')
})

test('waiting for the person, done, and nothing to show', () => {
  assert.equal(moodOf('waiting', [act('run', 'rm -rf dist')]), 'waiting')
  assert.equal(moodOf('ready', [act('edit', 'a.ts', 'done'), { kind: 'done', text: 'ok' }]), 'done')
  assert.equal(moodOf('ready', [{ kind: 'done', text: 'failed' }]), 'idle')
  assert.equal(moodOf('ready', [{ kind: 'done', text: 'stopped' }]), 'idle')
  assert.equal(moodOf(undefined, []), 'idle')
})
