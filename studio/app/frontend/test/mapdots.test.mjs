import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dots } from '../src/mapdots.ts'

const words = { running: 'running', ended: 'ended', states: { working: 'Working…', ready: 'Ready', failed: 'Failed' } }

test('terminals and chats share the map, and the one on screen is marked', () => {
  const list = dots(
    [{ id: 't1', tool: 'shell', name: 'Terminal', running: false }],
    [
      { id: 'chat-claude-1', ai: 'claude', name: 'Claude', state: 'working' },
      { id: 'chat-codex-1', ai: 'codex', name: 'Codex', state: 'ready', branch: 'doyen/chat-codex-1-x' },
      { id: 'chat-tiny-1', ai: 'tiny', name: 'Tiny', state: 'failed' },
    ],
    'chat-codex-1',
    words,
  )
  assert.deepEqual(
    list.map((d) => [d.id, d.tool, d.running, d.busy, d.here, d.note]),
    [
      ['t1', 'shell', false, false, false, 'ended'],
      ['chat-claude-1', 'claude', true, true, false, 'Working…'],
      ['chat-codex-1', 'codex', true, false, true, 'Ready · doyen/chat-codex-1-x'],
      ['chat-tiny-1', 'tiny', false, false, false, 'Failed'],
    ],
  )
})
