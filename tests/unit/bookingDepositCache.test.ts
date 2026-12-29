import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDefaultDemoDish, loadDishesFromStorage, saveDishesToStorage } from '../../src/features/feature-showcase-web/showcaseModels'
import { readBookingDepositQuote } from '../../src/contracts/showcase-ui/bookingPayments'

test('deposit quotes survive catalog cache round trips and remain scoped to the store', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map<string, string>()
  const localStorage = { getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) } }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } })
  const quote = { required: true as const, amount_minor: 1500, currency: 'usd' as const, cancel_notice_hours: 24, available: true }
  try {
    saveDishesToStorage('a', [
      createDefaultDemoDish({ id: 'paid', bookingDepositQuote: quote }),
      createDefaultDemoDish({ id: 'free', bookingDepositQuote: { required: false } }),
      createDefaultDemoDish({ id: 'legacy' })
    ])
    saveDishesToStorage('b', [createDefaultDemoDish({ id: 'other', bookingDepositQuote: { required: false } })])
    assert.deepEqual(loadDishesFromStorage('a').map(d => d.bookingDepositQuote), [quote, { required: false }, undefined])
    assert.deepEqual(loadDishesFromStorage('b').map(d => d.id), ['other'])
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})

test('missing and malformed cached quotes never become a free booking', () => {
  for (const value of [undefined, null, {}, { required: 'false' }, { required: true, available: true }]) {
    assert.equal(readBookingDepositQuote(value), undefined)
  }
  assert.deepEqual(readBookingDepositQuote({ required: false }), { required: false })
  assert.deepEqual(readBookingDepositQuote({ required: true, available: false, amount_minor: null,
    currency: 'usd', cancel_notice_hours: 0 }), { required: true, available: false, amount_minor: null,
    currency: 'usd', cancel_notice_hours: 0 })
})
