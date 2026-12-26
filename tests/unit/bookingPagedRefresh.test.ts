import { test } from 'node:test'
import assert from 'node:assert/strict'
import { refreshCustomerBookingWindow } from '../../src/features/feature-showcase-web/view-model/showcaseCustomerBookingRefresh'

test('booking refresh reads the head first and reassembles concurrent pages in order', async () => {
  const offsets: number[] = []
  let active = 0
  let maximum = 0
  const result = await refreshCustomerBookingWindow(async offset => {
    offsets.push(offset)
    active++
    maximum = Math.max(maximum, active)
    await new Promise(resolve => setTimeout(resolve, (8 - offset) * 2))
    active--
    return [String(offset), String(offset + 1)]
  }, 2, { rows: [], nextOffset: 8, hasMore: true }, row => row, () => true)
  assert.deepEqual(offsets, [0, 2, 4, 6])
  assert.equal(maximum, 3)
  assert.deepEqual(result?.rows, ['0', '1', '2', '3', '4', '5', '6', '7'])
  assert.equal(result?.nextOffset, 8)
})

test('booking refresh truncates at a short page and deduplicates IDs', async () => {
  const result = await refreshCustomerBookingWindow(async offset =>
    offset === 0 ? ['a', 'b'] : offset === 2 ? ['b'] : ['ignored'], 2,
  { rows: [], nextOffset: 6, hasMore: true }, row => row, () => true)
  assert.deepEqual(result, { rows: ['a', 'b'], nextOffset: 3, hasMore: false })
})

test('booking refresh rejects failures and discards superseded results', async () => {
  const previous = { rows: ['old'], nextOffset: 4, hasMore: true }
  await assert.rejects(refreshCustomerBookingWindow(async offset => {
    if (offset) throw new Error('offline')
    return ['a', 'b']
  }, 2, previous, row => row, () => true), /offline/)
  let current = true
  const result = await refreshCustomerBookingWindow(async offset => {
    if (offset) current = false
    return ['a', 'b']
  }, 2, previous, row => row, () => current)
  assert.equal(result, null)
})
