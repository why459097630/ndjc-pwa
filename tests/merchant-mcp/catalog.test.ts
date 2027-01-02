import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogOperations as ops } from '../../src/server/merchant-mcp/catalog-operations'
const a = '11111111-1111-4111-8111-111111111111'
const b = '22222222-2222-4222-8222-222222222222'
test('category reorder requires an exact permutation', () => {
  assert.equal(ops.category_reorder.schema.safeParse({ expectedIds: [a,b], orderedIds: [b,a] }).success, true)
  assert.equal(ops.category_reorder.schema.safeParse({ expectedIds: [a,b], orderedIds: [b,b] }).success, false)
})
test('deposit and item versions are validated', () => {
  assert.equal(ops.deposit_settings_save.schema.safeParse({ expectedUpdatedAt: null, enabled: true,
    currency: 'usd', cancelNoticeHours: 24, mode: 'percent', value: 101 }).success, false)
  assert.equal(ops.item_delete.schema.safeParse({ id: a }).success, false)
  assert.equal(ops.category_change.schema.safeParse({ action: 'rename', id: a, expectedName: null, name: 'New' }).success, false)
})
