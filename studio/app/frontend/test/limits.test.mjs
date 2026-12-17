// Run with: npm test  (Node 22.18 or newer reads the TypeScript itself)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { levelOf, newAlerts, resetLabel } from '../src/limits.ts'

const use = (used, resets = 1790003600) => ({ ai: 'claude', name: 'Claude', at: 1790000000, windows: [{ name: 'five_hour', used, resets }] })

test('a window is near from 80 percent and full at 100', () => {
  assert.equal(levelOf({ name: 'five_hour', used: 79.9 }), null)
  assert.equal(levelOf({ name: 'five_hour', used: 80 }), 'near')
  assert.equal(levelOf({ name: 'five_hour', used: 100 }), 'full')
})

test('the person is told once when a window nears its limit, and once when it is reached', () => {
  let told = new Set()
  let news = newAlerts([use(50)], told)
  assert.deepEqual(news.alerts, [])

  news = newAlerts([use(83)], news.told)
  assert.equal(news.alerts.length, 1)
  assert.equal(news.alerts[0].level, 'near')
  assert.equal(news.alerts[0].ai, 'Claude')
  told = news.told

  assert.deepEqual(newAlerts([use(90)], told).alerts, [], 'not again while it stays near')
  news = newAlerts([use(100)], told)
  assert.equal(news.alerts.length, 1)
  assert.equal(news.alerts[0].level, 'full')

  // The next five hours start over.
  assert.equal(newAlerts([use(85, 1790021600)], news.told).alerts.length, 1)
})

test('the reset shows the time when it is soon and the day when it is later', () => {
  const now = new Date(Date.UTC(2026, 11, 12, 10, 0))
  const soon = Date.UTC(2026, 11, 12, 13, 45) / 1000
  const later = Date.UTC(2026, 11, 16, 13, 45) / 1000
  assert.doesNotMatch(resetLabel(soon, 'en', now), /day/)
  assert.match(resetLabel(later, 'en', now), /day/)
})
