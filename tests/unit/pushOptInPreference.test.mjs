import test from 'node:test'
import assert from 'node:assert/strict'
import { hasPushOptIn, savePushOptIn } from '../../src/features/feature-showcase-web/push/pushOptInPreference.ts'

test('consent is isolated by store, role and merchant identity', () => {
  const values = new Map()
  globalThis.window = { localStorage: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  } }
  savePushOptIn('store_1', 'customer')
  assert.equal(hasPushOptIn('store_1', 'customer'), true)
  assert.equal(hasPushOptIn('store_2', 'customer'), false)
  assert.equal(hasPushOptIn('store_1', 'merchant', 'a'), false)
  savePushOptIn('store_1', 'merchant', 'a')
  assert.equal(hasPushOptIn('store_1', 'merchant', 'a'), true)
  assert.equal(hasPushOptIn('store_1', 'merchant', 'b'), false)
  assert.equal(hasPushOptIn('store_2', 'merchant', 'a'), false)
  savePushOptIn('store_2', 'merchant', null)
  assert.equal(hasPushOptIn('store_2', 'merchant', null), false)
})
