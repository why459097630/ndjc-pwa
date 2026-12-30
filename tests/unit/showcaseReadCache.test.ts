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

import { pagedReadAppend, pagedReadFirst, refreshPagedHead, refreshPagedRead } from '../../src/features/feature-showcase-web/view-model/showcasePagedRead'

test('paged reads deduplicate rows while preserving the server offset', () => {
  const first = pagedReadFirst([{ id: 'a' }, { id: 'b' }], 2)
  const next = pagedReadAppend(first, [{ id: 'b' }, { id: 'c' }], 2, row => row.id)
  assert.deepEqual(next.rows.map(row => row.id), ['a', 'b', 'c'])
  assert.equal(next.nextOffset, 4)
  assert.equal(next.hasMore, true)
})

test('refresh revalidates the expanded window and stops at the actual end', async () => {
  const previous = { rows: ['a', 'b', 'c', 'd'], nextOffset: 4, hasMore: true }
  const offsets: number[] = []
  const result = await refreshPagedRead(async offset => {
    offsets.push(offset)
    return offset === 0 ? ['x', 'a'] : ['b']
  }, 2, previous, row => row, () => true)
  assert.deepEqual(offsets, [0, 2])
  assert.deepEqual(result, { rows: ['x', 'a', 'b'], nextOffset: 3, hasMore: false })
})

test('a superseded refresh cannot publish an old page', async () => {
  let active = true
  const result = await refreshPagedRead(async () => {
    active = false
    return ['old']
  }, 2, undefined, row => row, () => active)
  assert.equal(result, null)
})

test('head polling keeps later pages and revalidates when ordering changes', async () => {
  const previous = { rows: ['a', 'b', 'c', 'd'], nextOffset: 4, hasMore: true }
  const unchanged = await refreshPagedHead(async () => ['a', 'b'], 2, previous, row => row, () => true, false)
  assert.deepEqual(unchanged, previous)
  const offsets: number[] = []
  const changed = await refreshPagedHead(async offset => {
    offsets.push(offset)
    return offset === 0 ? ['x', 'a'] : ['b', 'c']
  }, 2, previous, row => row, () => true, false)
  assert.deepEqual(offsets, [0, 2])
  assert.deepEqual(changed?.rows, ['x', 'a', 'b', 'c'])
})

import { ShowcaseBookingDateCache } from '../../src/features/feature-showcase-web/booking/showcaseBookingDateCache'

test('booking date cache reuses fresh scoped results and revalidates stale results', async () => {
  let now = 1000
  let calls = 0
  const cache = new ShowcaseBookingDateCache(() => now)
  const fetchDates = async () => [String(++calls)]
  assert.deepEqual(await cache.load('store:merchant:all', fetchDates), ['1'])
  now += 59_999
  assert.deepEqual(await cache.load('store:merchant:all', fetchDates), ['1'])
  assert.deepEqual(await cache.load('store:guest:one:all', fetchDates), ['2'])
  now += 1
  assert.deepEqual(cache.read('store:merchant:all')?.dates, ['1'])
  assert.deepEqual(await cache.load('store:merchant:all', fetchDates), ['3'])
  assert.deepEqual(await cache.load('store:merchant:all', fetchDates, true), ['4'])
})

test('booking date cache deduplicates requests and rejects stale writes after invalidation', async () => {
  const cache = new ShowcaseBookingDateCache()
  let release!: (dates: string[]) => void
  let calls = 0
  const old = () => { calls++; return new Promise<string[]>(resolve => { release = resolve }) }
  const a = cache.load('key', old)
  const b = cache.load('key', old)
  await Promise.resolve()
  assert.equal(calls, 1)
  let notifications = 0
  const unsubscribe = cache.subscribe(() => { notifications++ })
  cache.clear()
  assert.equal(notifications, 1)
  assert.deepEqual(await cache.load('key', async () => ['new']), ['new'])
  release(['old'])
  await Promise.all([a, b])
  assert.deepEqual(cache.read('key')?.dates, ['new'])
  await assert.rejects(cache.load('key', async () => { throw Error('offline') }, true), /offline/)
  assert.deepEqual(cache.read('key')?.dates, ['new'])
  unsubscribe()
})
