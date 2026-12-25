import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ShowcaseReadCache, showcaseReadKey } from '../../src/features/feature-showcase-web/view-model/showcaseReadCache'

test('read cache separates scope and query, including empty results', () => {
  const cache = new ShowcaseReadCache<string[]>(2)
  const key = showcaseReadKey('store', 'guest', { sort: 'name', price: 1 })
  assert.equal(key, showcaseReadKey('store', 'guest', { price: 1, sort: 'name' }))
  cache.set(key, [], cache.version())
  assert.deepEqual(cache.get(key), [])
  assert.equal(cache.get(showcaseReadKey('store', 'merchant', { sort: 'name', price: 1 })), undefined)
})

test('invalidation rejects older in-flight writes and bounds entries', () => {
  const cache = new ShowcaseReadCache<number>(2)
  const old = cache.version()
  cache.set('a', 1, old)
  cache.set('b', 2, old)
  cache.get('a')
  cache.set('c', 3, old)
  assert.equal(cache.get('b'), undefined)
  cache.clear()
  cache.set('a', 4, old)
  assert.equal(cache.get('a'), undefined)
})
