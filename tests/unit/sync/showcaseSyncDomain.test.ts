import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  SyncOverviewStates,
  buildPendingDishSyncOperations,
  dishSyncOverviewState,
  enqueuePendingSyncOperation,
  formatSyncNoticeLabel,
  markPendingSyncOperationFailed,
  markPendingSyncOperationSyncing,
  mergePendingSyncOperations,
  nextPendingSyncRetryDelayMs,
  normalizePendingSyncOperation,
  normalizePendingSyncOperationsForRestore,
  normalizePendingSyncStatus,
  parsePendingSyncOperation,
  parsePendingSyncOperationsFromUnknownList,
  pendingSyncOverviewState,
  removePendingSyncOperation,
  replaceDishPendingSyncOperationsInQueue,
  restorePendingSyncQueue,
  selectRetryablePendingSyncOperations,
  shouldAttemptPendingSyncOperation,
  type PendingSyncMetadata,
  type PendingSyncOperation
} from '../../../src/features/feature-showcase-web/sync/showcaseSyncDomain'
import {
  clearLegacyPendingSyncOperationsFromStorage,
  legacyPendingSyncStorageKey,
  loadLegacyPendingSyncOperationsFromStorage
} from '../../../src/features/feature-showcase-web/sync/showcasePendingSyncIndexedDb'
import { createDefaultDemoDish, hasUnsyncedDishChanges } from '../../../src/features/feature-showcase-web/showcaseModels'
import { mergeRemoteAndLocal } from '../../../src/features/feature-showcase-web/catalog/showcaseCatalogDomain'

const clock = () => 1000
const operation = (id: string, metadata: PendingSyncMetadata = {}): PendingSyncOperation => ({
  id, type: 'dish-upsert', dishId: id, createdAt: 10, ...metadata
})

test('normalization preserves valid metadata and defaults invalid fields', () => {
  const original = operation('a', {
    status: 'failed', retryCount: -5, lastError: '', nextRetryAt: Infinity, updatedAt: 0
  })
  assert.deepEqual(normalizePendingSyncOperation(original, clock), {
    ...original, status: 'failed', retryCount: 0, lastError: null, nextRetryAt: null, updatedAt: 1000
  })
  const valid = operation('b', {
    status: 'syncing', retryCount: 2.5, lastError: 'offline', nextRetryAt: -3, updatedAt: 17
  })
  assert.deepEqual(normalizePendingSyncOperation(valid, clock), valid)
  assert.equal(original.retryCount, -5)
  assert.equal(normalizePendingSyncStatus(' SYNCING '), 'syncing')
  assert.equal(normalizePendingSyncStatus('FAILED'), 'failed')
  assert.equal(normalizePendingSyncStatus('unknown'), 'pending')
  assert.equal(normalizePendingSyncStatus(null), 'pending')
})

test('legacy and IndexedDB parsing retain supported operations and discard retired profile writes', () => {
  const common = { createdAt: '12', status: ' FAILED ', retryCount: '2', lastError: 9, nextRetryAt: '30', updatedAt: '20' }
  const rows = [
    { ...common, id: ' u ', type: ' dish-upsert ', dishId: ' d ' },
    { ...common, id: 'del', type: 'dish-delete', dishId: 'd' },
    { ...common, id: 'store', type: 'store-profile-upsert' },
    { ...common, id: 'a', type: 'announcement-upsert', announcementId: ' ann ' },
    { ...common, id: 'settings', type: 'appointment-settings-upsert' }
  ]
  assert.equal(parsePendingSyncOperation(rows[2], clock), null)
  const metadata = { createdAt: 12, status: 'failed', retryCount: 2, lastError: '9', nextRetryAt: 30, updatedAt: 20 }
  assert.deepEqual(parsePendingSyncOperationsFromUnknownList(rows, clock), [
    { ...metadata, id: 'u', type: 'dish-upsert', dishId: 'd' },
    { ...metadata, id: 'del', type: 'dish-delete', dishId: 'd' },
    { ...metadata, id: 'a', type: 'announcement-upsert', announcementId: 'ann' },
    { ...metadata, id: 'settings', type: 'appointment-settings-upsert' }
  ])
})

test('malformed queue records are rejected with the existing timestamp fallback', () => {
  const invalid = [null, [], false, {}, { id: ' ', type: 'dish-upsert', dishId: 'd' },
    { id: 'a', type: 'dish-delete', dishId: ' ' }, { id: 'a', type: 'unknown' },
    { id: 'a', type: 'announcement-upsert' }]
  assert.deepEqual(parsePendingSyncOperationsFromUnknownList(invalid, clock), [])
  const parsed = parsePendingSyncOperation({ id: 'a', type: 'appointment-settings-upsert', updatedAt: 'bad', nextRetryAt: 'bad' }, clock)
  assert.deepEqual(parsed, {
    id: 'a', type: 'appointment-settings-upsert', createdAt: 1000, status: 'pending',
    retryCount: 0, lastError: null, nextRetryAt: null, updatedAt: 1000
  })
})

test('dish queue reconstruction uses the existing pending/failed/dirty predicate and stable ID order', () => {
  const rows = [
    createDefaultDemoDish({ id: 'clean', updatedAt: 1 }),
    createDefaultDemoDish({ id: 'a', dirty: true, updatedAt: 2 }),
    createDefaultDemoDish({ id: 'b', syncState: 'Failed', updatedAt: 0 }),
    createDefaultDemoDish({ id: 'c', syncState: 'Pending', updatedAt: 4 }),
    createDefaultDemoDish({ id: 'a', syncState: 'Pending', updatedAt: 5 }),
    createDefaultDemoDish({ id: '', dirty: true, updatedAt: 6 })
  ]
  assert.deepEqual(rows.map(hasUnsyncedDishChanges), [false, true, true, true, true, true])
  const queue = buildPendingDishSyncOperations(rows, clock)
  assert.deepEqual(queue.map(row => [row.id, row.createdAt, row.updatedAt, row.status]), [
    ['dish-upsert:a', 5, 1000, 'pending'],
    ['dish-upsert:b', 1000, 1000, 'pending'],
    ['dish-upsert:c', 4, 1000, 'pending']
  ])
  assert.equal(rows[1].updatedAt, 2)
})

test('queue merge retains existing recovery metadata but takes incoming data and order', () => {
  const old = operation('a', { status: 'failed', retryCount: 3, lastError: 'offline', nextRetryAt: 8000, updatedAt: 99 })
  const current = [old, operation('b', { status: 'syncing', updatedAt: 40 }), operation('c')]
  const incoming: PendingSyncOperation[] = [
    { ...old, type: 'dish-delete', dishId: 'changed', createdAt: 40, status: 'pending', retryCount: 0, lastError: null, nextRetryAt: null, updatedAt: 200 },
    operation('b', { status: 'failed', retryCount: 2, lastError: 'retry', nextRetryAt: 3000 }),
    operation('d')
  ]
  const next = mergePendingSyncOperations(current, incoming, clock)
  assert.deepEqual(next.map(row => row.id), ['a', 'b', 'c', 'd'])
  assert.deepEqual(next[0], { ...incoming[0], status: 'failed', retryCount: 3, lastError: 'offline', nextRetryAt: 8000, updatedAt: 99 })
  assert.deepEqual(next[1], { ...incoming[1], status: 'pending', updatedAt: 40 })
  assert.equal(old.type, 'dish-upsert')
  assert.equal(current[1].status, 'syncing')
})

test('queue merge preserves last current duplicates and falls back from falsy metadata to incoming values', () => {
  const current = [operation('a', { retryCount: 9 }), operation('a', { retryCount: 0, updatedAt: 12 })]
  const incoming = [operation('a', { retryCount: 4, lastError: 'incoming', nextRetryAt: 7, updatedAt: 18 })]
  const merged = mergePendingSyncOperations(current, incoming, clock)
  assert.deepEqual(merged, [{ ...incoming[0], status: 'pending', updatedAt: 12 }])
  assert.equal(current[0].retryCount, 9)
})

test('dish replacement drops only upserts and preserves delete and other domain operations', () => {
  const old: PendingSyncOperation[] = [
    operation('dish-upsert:a', { status: 'failed', retryCount: 4 }),
    { id: 'dish-delete:a', type: 'dish-delete', dishId: 'a', createdAt: 1 },
    { id: 'store-profile-upsert', type: 'store-profile-upsert', createdAt: 2 },
    { id: 'appointment-settings-upsert', type: 'appointment-settings-upsert', createdAt: 3 }
  ]
  const rows = [createDefaultDemoDish({ id: 'a', dirty: true, updatedAt: 5 })]
  const result = replaceDishPendingSyncOperationsInQueue(old, rows, clock)
  assert.deepEqual(result.map(row => row.id), ['dish-delete:a', 'store-profile-upsert', 'appointment-settings-upsert', 'dish-upsert:a'])
  assert.equal(result[3].retryCount, 0)
  assert.equal(result[3].status, 'pending')
  assert.equal(old[0].retryCount, 4)
})

test('restore preserves IndexedDB, legacy and reconstructed dish merge precedence', () => {
  const idb = [operation('dish-upsert:a', { status: 'failed', retryCount: 3, updatedAt: 21, nextRetryAt: 4000 })]
  const legacy: PendingSyncOperation[] = [
    operation('dish-upsert:a', { retryCount: 1 }),
    { id: 'announcement-upsert:n', type: 'announcement-upsert', announcementId: 'n', createdAt: 10 }
  ]
  const dishes = [createDefaultDemoDish({ id: 'a', dirty: true, updatedAt: 15 }), createDefaultDemoDish({ id: 'b', syncState: 'Pending' })]
  const restored = restorePendingSyncQueue(idb, legacy, dishes, clock)
  assert.deepEqual(restored.map(row => row.id), ['dish-upsert:a', 'announcement-upsert:n', 'dish-upsert:b'])
  assert.deepEqual(restored[0], {
    id: 'dish-upsert:a', type: 'dish-upsert', dishId: 'a', createdAt: 15,
    status: 'failed', retryCount: 3, lastError: null, nextRetryAt: 4000, updatedAt: 21
  })
})

test('re-enqueue resets retry metadata, preserves position, and appends only new IDs', () => {
  const a = operation('a', { status: 'failed', retryCount: 6, lastError: 'error', nextRetryAt: 9999, updatedAt: 9 })
  const b = operation('b')
  const replacement = { ...a, createdAt: 30 }
  const current = [a, b, a]
  const enqueued = enqueuePendingSyncOperation(current, replacement, clock)
  const expected = { ...replacement, status: 'pending', retryCount: 0, lastError: null, nextRetryAt: null, updatedAt: 1000 }
  assert.deepEqual(enqueued, [expected, b, expected])
  assert.equal(enqueued[1], b)
  assert.equal(enqueuePendingSyncOperation(current, operation('c'), clock).length, 4)
  assert.equal(a.retryCount, 6)
})

test('syncing, failed and removal updates affect matching IDs only', () => {
  const a = operation('a', { status: 'failed', retryCount: 1, lastError: 'old', nextRetryAt: 5, updatedAt: 8 })
  const b = operation('b')
  const current = [a, b]
  const syncing = markPendingSyncOperationSyncing(current, 'a', clock)
  assert.deepEqual(syncing[0], { ...a, status: 'syncing', lastError: null, updatedAt: 1000 })
  const failed = markPendingSyncOperationFailed(syncing, 'a', 'new', clock)
  assert.deepEqual(failed[0], { ...a, status: 'failed', retryCount: 2, lastError: 'new', nextRetryAt: 7000, updatedAt: 1000 })
  assert.equal(failed[1], b)
  assert.deepEqual(removePendingSyncOperation(failed, 'a'), [b])
  assert.deepEqual(markPendingSyncOperationFailed(current, 'missing', 'error', clock), current)
  assert.deepEqual(removePendingSyncOperation(current, 'missing'), current)
  assert.equal(a.lastError, 'old')
})

test('backoff and retry selection retain the original timing boundary @SYNC-01', () => {
  assert.deepEqual([-1, 0, 1, 2, 3, 4, 5, 6, 100].map(nextPendingSyncRetryDelayMs),
    [1500, 1500, 3000, 6000, 12000, 24000, 48000, 48000, 48000])
  const rows = [
    operation('a', { status: 'pending', nextRetryAt: 2000 }),
    operation('b', { status: 'syncing' }),
    operation('c', { status: 'failed', nextRetryAt: 1000 }),
    operation('d', { status: 'failed', nextRetryAt: 1001 }),
    operation('e', { status: 'failed', nextRetryAt: null }),
    operation('f')
  ]
  assert.deepEqual(rows.map(row => shouldAttemptPendingSyncOperation(row, 1000)), [true, false, true, false, true, true])
  assert.deepEqual(selectRetryablePendingSyncOperations(rows, 1000, clock).map(row => row.id), ['a', 'c', 'e', 'f'])
  assert.equal(rows[5].status, undefined)
})

test('restore normalization resets interrupted operations only and retains timestamp call order', () => {
  const rows = [operation('a', { status: 'syncing', retryCount: 2, nextRetryAt: 800 }), operation('b'), operation('c', { status: 'failed', updatedAt: 12 })]
  let ticks = 100
  const restored = normalizePendingSyncOperationsForRestore(rows, () => ++ticks)
  assert.deepEqual(restored.map(row => [row.status, row.updatedAt]), [['pending', 101], ['pending', 103], ['failed', 12]])
  assert.equal(ticks, 104)
  assert.equal(restored[0].retryCount, 2)
  assert.equal(restored[0].nextRetryAt, 800)
  assert.equal(rows[0].status, 'syncing')
})

test('queue overview and cloud dish overview preserve their distinct state precedence', () => {
  assert.equal(pendingSyncOverviewState([]), SyncOverviewStates.Idle)
  assert.equal(pendingSyncOverviewState([operation('a')]), SyncOverviewStates.HasPending)
  assert.equal(pendingSyncOverviewState([operation('a'), operation('b', { status: 'failed' })]), SyncOverviewStates.Failed)
  assert.equal(pendingSyncOverviewState([operation('a', { status: 'failed' }), operation('b', { status: 'syncing' })]), SyncOverviewStates.Syncing)
  const clean = createDefaultDemoDish({ id: 'clean' })
  const dirty = createDefaultDemoDish({ id: 'dirty', dirty: true })
  const failed = createDefaultDemoDish({ id: 'failed', syncState: 'Failed' })
  assert.equal(dishSyncOverviewState([clean], 0), SyncOverviewStates.Idle)
  assert.equal(dishSyncOverviewState([clean], 1), SyncOverviewStates.HasPending)
  assert.equal(dishSyncOverviewState([dirty], 0), SyncOverviewStates.HasPending)
  assert.equal(dishSyncOverviewState([dirty, failed], 5), SyncOverviewStates.Failed)
})

test('sync notice keeps original wording and pending counts', () => {
  assert.equal(formatSyncNoticeLabel('Syncing', 'error', 1), 'Syncing...')
  assert.equal(formatSyncNoticeLabel('Failed', 'offline', 5), 'Sync failed: offline')
  assert.equal(formatSyncNoticeLabel('Failed', null, 0), 'Sync failed')
  assert.equal(formatSyncNoticeLabel('Idle', null, 3), 'Sync: 3 changes pending')
  assert.equal(formatSyncNoticeLabel('HasPending', null, 0), '')
})

test('catalog merge keeps pending local edits, clean remote values, and pending-first time sort @SYNC-02', () => {
  const remote = [createDefaultDemoDish({ id: 'a', name: 'remote A', dirty: true, syncState: 'Pending', updatedAt: 100 }),
    createDefaultDemoDish({ id: 'b', name: 'remote B', updatedAt: 90 })]
  const local = [createDefaultDemoDish({ id: 'a', name: 'local A', updatedAt: 200 }),
    createDefaultDemoDish({ id: 'b', name: 'local B', syncState: 'Failed', updatedAt: 10 }),
    createDefaultDemoDish({ id: 'c', name: 'local C', dirty: true, updatedAt: 20 }),
    createDefaultDemoDish({ id: 'd', name: 'local D', updatedAt: 5 })]
  const merged = mergeRemoteAndLocal(remote, local)
  assert.deepEqual(merged.map(dish => [dish.id, dish.name, dish.syncState, dish.dirty]), [
    ['c', 'local C', 'Synced', true], ['b', 'local B', 'Failed', false],
    ['a', 'remote A', 'Synced', false], ['d', 'local D', 'Synced', false]
  ])
  assert.equal(remote[0].dirty, true)
})

test('legacy queue storage retains exact keys, store isolation, parse fallback and removal', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const map = new Map<string, string>()
  const localStorage: Pick<Storage, 'getItem' | 'removeItem'> = {
    getItem: key => map.get(key) ?? null,
    removeItem: key => { map.delete(key) }
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } })
  try {
    assert.equal(legacyPendingSyncStorageKey(' shop '), 'ndjc:pending-sync: shop ')
    const valid = operation('a', { status: 'failed', retryCount: 3, lastError: 'x', nextRetryAt: 800, updatedAt: 20 })
    map.set(legacyPendingSyncStorageKey('shop'), JSON.stringify([null, valid, { id: 'bad' }]))
    map.set(legacyPendingSyncStorageKey('other'), JSON.stringify([valid]))
    assert.deepEqual(loadLegacyPendingSyncOperationsFromStorage('shop'), [valid])
    assert.deepEqual(loadLegacyPendingSyncOperationsFromStorage('missing'), [])
    map.set(legacyPendingSyncStorageKey('invalid'), '{bad')
    assert.deepEqual(loadLegacyPendingSyncOperationsFromStorage('invalid'), [])
    clearLegacyPendingSyncOperationsFromStorage('shop')
    assert.equal(map.has(legacyPendingSyncStorageKey('shop')), false)
    assert.deepEqual(loadLegacyPendingSyncOperationsFromStorage('other'), [valid])
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})
test('G-X64 G-X74 restored interrupted operations retry only when due', () => {
  const a = operation('a', { status: 'syncing', retryCount: 1 })
  const b = operation('b', { status: 'failed', retryCount: 2, nextRetryAt: 9000 })
  const restored = normalizePendingSyncOperationsForRestore([a, b], clock)
  assert.equal(restored[0].status, 'pending')
  assert.deepEqual(selectRetryablePendingSyncOperations(restored, 1000, clock).map(x => x.id), ['a'])
  const failed = markPendingSyncOperationFailed(restored, 'a', 'offline', clock)
  const next = Number(failed[0].nextRetryAt)
  assert.equal(failed[0].retryCount, 2)
  assert.deepEqual(selectRetryablePendingSyncOperations(failed, next - 1, clock).map(x => x.id), [])
  assert.deepEqual(selectRetryablePendingSyncOperations(failed, next, clock).map(x => x.id), ['a'])
  assert.deepEqual(selectRetryablePendingSyncOperations(failed, 9000, clock).map(x => x.id), ['a', 'b'])
  assert.deepEqual(removePendingSyncOperation(failed, 'a').map(x => x.id), ['b'])
})
