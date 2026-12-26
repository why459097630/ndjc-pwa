import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { CloudAppointmentRequest } from '../../src/features/feature-showcase-web/repositories/showcaseRepositoryCommon'
import {
  clearCustomerBookingSnapshots, customerBookingCacheRevision,
  loadCustomerBookingSnapshot, saveCustomerBookingSnapshot
} from '../../src/features/feature-showcase-web/view-model/showcaseCustomerBookingCache'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) }
  }
}
const row = (storeId: string, clientId: string, id: string) =>
  ({ storeId, clientId, id } as CloudAppointmentRequest)

test('customer booking snapshots survive reload by query and isolate identities', () => {
  const storage = memoryStorage()
  const snapshot = { rows: [row('store', 'guest', 'a')], nextOffset: 1, hasMore: false }
  saveCustomerBookingSnapshot('store', 'guest', 'confirmed', snapshot, storage, 100)
  saveCustomerBookingSnapshot('store', 'guest', 'pending', { rows: [], nextOffset: 0, hasMore: false }, storage, 101)
  assert.deepEqual(loadCustomerBookingSnapshot('store', 'guest', 'confirmed', storage, 102), snapshot)
  assert.deepEqual(loadCustomerBookingSnapshot('store', 'guest', 'pending', storage, 102)?.rows, [])
  assert.equal(loadCustomerBookingSnapshot('store', 'other', 'confirmed', storage, 102), undefined)
  assert.equal(loadCustomerBookingSnapshot('other', 'guest', 'confirmed', storage, 102), undefined)
  assert.equal(loadCustomerBookingSnapshot('store', 'guest', 'confirmed', storage, 100 + 86400001), undefined)
  const revision = customerBookingCacheRevision('store', 'guest')
  clearCustomerBookingSnapshots('store', 'guest', storage)
  assert.equal(customerBookingCacheRevision('store', 'guest'), revision + 1)
  assert.equal(loadCustomerBookingSnapshot('store', 'guest', 'confirmed', storage, 102), undefined)
})

test('customer booking cache rejects damaged or cross-identity data and bounds queries', () => {
  const storage = memoryStorage()
  for (let i = 0; i < 10; i++) {
    saveCustomerBookingSnapshot('store', 'guest', String(i),
      { rows: [row('store', 'guest', String(i))], nextOffset: 1, hasMore: false }, storage, 100)
  }
  assert.equal(loadCustomerBookingSnapshot('store', 'guest', '0', storage, 101), undefined)
  assert.ok(loadCustomerBookingSnapshot('store', 'guest', '9', storage, 101))
  saveCustomerBookingSnapshot('store', 'guest', 'wrong',
    { rows: [row('store', 'other', 'x')], nextOffset: 1, hasMore: false }, storage, 100)
  assert.equal(loadCustomerBookingSnapshot('store', 'guest', 'wrong', storage, 101), undefined)
  for (const key of storage.data.keys()) storage.data.set(key, '{broken')
  assert.equal(loadCustomerBookingSnapshot('store', 'guest', '9', storage, 101), undefined)
})
