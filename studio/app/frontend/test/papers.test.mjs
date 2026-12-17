import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sums, money, dealMoves, quotationGateOpen } from '../src/papers.ts'

test('the sums match the Go side, line by rounded line', () => {
  // The same quotation as internal/documents/documents_test.go.
  const items = [
    { name: 'تصميم الموقع', quantity: 1, price: 12500 },
    { name: 'صفحة حجز', quantity: 3, price: 1999.995 },
    { name: 'ساعات دعم', quantity: 1.5, price: 0.1 },
  ]
  const s = sums(items, 14, false)
  assert.deepEqual(s.lines, [1250000, 600000, 15])
  assert.equal(s.subtotal, 1850015)
  assert.equal(s.tax, 259002)
  assert.equal(s.total, 2109017)
})

test('free work and empty numbers count as nothing', () => {
  assert.deepEqual(sums([{ name: 'a', quantity: 2, price: 10 }], 14, true), { lines: [0], subtotal: 0, tax: 0, total: 0 })
  assert.equal(sums([{ name: 'a', quantity: NaN, price: 10 }], 0, false).total, 0)
})

test('money reads like the printed page', () => {
  assert.equal(money(1250000, 'EGP', 'en'), 'EGP 12,500.00')
  assert.equal(money(1250000, 'EGP', 'ar'), '12,500.00 جنيه')
  assert.equal(money(5, 'USD', 'en'), 'USD 0.05')
  assert.equal(money(123456789, 'XYZ', 'ar'), 'XYZ 1,234,567.89')
})

test('the deal moves one step either way', () => {
  assert.deepEqual(dealMoves(''), { next: 'sent', back: undefined })
  assert.deepEqual(dealMoves('accepted'), { next: 'paid', back: 'sent' })
  assert.deepEqual(dealMoves('paid'), { next: undefined, back: 'accepted' })
})

test('the gate waits for acceptance, and for payment unless free', () => {
  assert.equal(quotationGateOpen('sent', true), false)
  assert.equal(quotationGateOpen('accepted', false), false)
  assert.equal(quotationGateOpen('accepted', true), true)
  assert.equal(quotationGateOpen('paid', false), true)
})
