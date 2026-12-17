// Run with: npm test  (Node 22.18 or newer reads the TypeScript itself)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CUES, length } from '../src/ui/cues.ts'

test('every cue is short and quiet, so a press never talks over the work', () => {
  for (const [name, voices] of Object.entries(CUES)) {
    assert.ok(voices.length > 0, `${name} has a voice`)
    assert.ok(length(name) <= 0.6, `${name} is ${length(name)} s`)
    for (const v of voices) assert.ok(v.gain > 0 && v.gain <= 0.2, `${name} gain ${v.gain}`)
  }
})

test('done is the heartbeat at half its volume', () => {
  CUES.done.forEach((v, i) => assert.equal(v.gain, CUES.heart[i].gain / 2))
})

test('every pitch slide stays above zero, which a ramp needs', () => {
  for (const voices of Object.values(CUES)) for (const v of voices) assert.ok(v.from > 0 && (v.to ?? 1) > 0)
})
