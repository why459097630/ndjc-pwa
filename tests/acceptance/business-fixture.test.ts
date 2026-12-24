import test from 'node:test'
import assert from 'node:assert/strict'
import { filterRows } from '../e2e/business-fixture.ts'

const rows = [
  { id: 'b', store_id: 'a', name: 'Facial', price: 40 },
  { id: 'a', store_id: 'a', name: 'Hair', price: 25 },
  { id: 'c', store_id: 'b', name: 'Hair Other', price: 10 }
]
test('fixture filters by store, name, order and page', () => {
  const q = new URLSearchParams({ store_id: 'eq.a', or: '(name.ilike.*hair*)', order: 'price.desc', limit: '1' })
  assert.deepEqual(filterRows(rows, q).map((r) => r.id), ['a'])
  assert.equal(rows.length, 3)
})
test('fixture supports stable pagination and id membership', () => {
  const q = new URLSearchParams({ id: 'in.("a","b")', order: 'id.asc', offset: '1', limit: '1' })
  assert.deepEqual(filterRows(rows, q).map((r) => r.id), ['b'])
})
