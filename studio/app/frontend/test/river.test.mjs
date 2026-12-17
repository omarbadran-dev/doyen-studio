import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stagePoints, riverPath, along, boatsOn, MAX_BOATS, TOOL_COLORS } from '../src/river.ts'

test('the river runs right to left in Arabic and left to right in English', () => {
  const rtl = stagePoints(10, true)
  const ltr = stagePoints(10, false)
  assert.equal(rtl.length, 10)
  assert.ok(rtl[0].x > rtl[9].x)
  assert.ok(ltr[0].x < ltr[9].x)
  assert.deepEqual(rtl.map((p) => p.y), ltr.map((p) => p.y))
  // The stages take turns above and below the middle.
  assert.notEqual(rtl[0].y, rtl[1].y)
  assert.equal(rtl[0].y, rtl[2].y)
})

test('the path starts at the first stage and passes through each one', () => {
  const points = stagePoints(4, false)
  const d = riverPath(points)
  assert.ok(d.startsWith(`M${points[0].x} ${points[0].y}`))
  for (const p of points.slice(1)) assert.ok(d.includes(`${p.x} ${p.y}`))
  assert.equal(riverPath([]), '')
})

test('a point on a bend stays between its two stages', () => {
  const [a, b] = stagePoints(2, false)
  assert.deepEqual(along(a, b, 0), a)
  assert.deepEqual(along(a, b, 1), b)
  const mid = along(a, b, 0.5)
  assert.ok(mid.x > a.x && mid.x < b.x)
  assert.ok(mid.y > Math.min(a.y, b.y) && mid.y < Math.max(a.y, b.y))
})

test('open sessions are boats near the current stage, ended ones are not', () => {
  const points = stagePoints(10, true)
  const chats = [
    { id: 'c1', ai: 'claude', name: 'Claude', title: 'Booking page', state: 'working' },
    { id: 'c2', ai: 'codex', name: 'Codex', title: '', state: 'waiting' },
    { id: 'c3', ai: 'claude', name: 'Claude', title: 'Old', state: 'closed' },
    { id: 'c4', ai: 'claude', name: 'Claude', title: 'Broken', state: 'failed' },
  ]
  const terminals = [
    { id: 't1', tool: 'shell', name: 'Terminal', running: true },
    { id: 't2', tool: 'claude', name: 'Claude Code', running: false },
  ]
  const { boats, crew } = boatsOn(points, 8, terminals, chats)
  assert.deepEqual(crew.map((b) => b.id), ['c1', 'c2', 't1'])
  assert.deepEqual(crew.map((b) => b.state), ['moving', 'waiting', 'moving'])
  assert.equal(crew[1].name, 'Codex')
  assert.equal(crew[0].color, TOOL_COLORS.claude)
  // The first sails after stage 8, the second before it, the third after stage 9.
  assert.deepEqual(boats[0].at, along(points[7], points[8], 0.5))
  assert.deepEqual(boats[1].at, along(points[6], points[7], 0.5))
  assert.deepEqual(boats[2].at, along(points[8], points[9], 0.5))
  // No two boats share a stretch, so they never pile up.
  assert.equal(new Set(boats.map((b) => b.at.x)).size, boats.length)
})

test('only a few boats are drawn, every open session is listed, and a finished river keeps them at its end', () => {
  const points = stagePoints(10, false)
  const terminals = Array.from({ length: MAX_BOATS + 2 }, (_, i) => ({ id: `t${i}`, tool: 'unknown', name: 'T', running: true }))
  const { boats, crew } = boatsOn(points, 11, terminals, [])
  assert.equal(boats.length, MAX_BOATS)
  assert.equal(crew.length, MAX_BOATS + 2)
  assert.equal(boats[0].color, TOOL_COLORS.shell)
  assert.deepEqual(boats[0].at, along(points[8], points[9], 0.5))
  // At the first stage there is nothing before it, so the boats go ahead.
  const first = boatsOn(points, 1, terminals, []).boats
  assert.deepEqual(first.map((b) => b.at), [along(points[0], points[1], 0.5), along(points[1], points[2], 0.5), along(points[2], points[3], 0.5)])
  assert.deepEqual(boatsOn([], 1, terminals, []).boats, [])
})
