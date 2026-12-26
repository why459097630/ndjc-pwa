import type { CloudAppointmentRequest } from '../repositories/showcaseRepositoryCommon'
import type { ShowcasePagedRead } from './showcasePagedRead'

type BookingStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Snapshot = ShowcasePagedRead<CloudAppointmentRequest>
type Entry = { query: string; savedAt: number; snapshot: Snapshot }
const maxQueries = 8
const maxOffset = 200
const lifetime = 24 * 60 * 60 * 1000
const revisions = new Map<string, number>()

function browserStorage(): BookingStorage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage } catch { return null }
}

function storageKey(storeId: string, clientId: string): string {
  return 'ndjc_customer_booking_queries_v1_' + encodeURIComponent(storeId) + ':' + encodeURIComponent(clientId)
}

export function customerBookingCacheRevision(storeId: string, clientId: string): number {
  return revisions.get(storageKey(storeId, clientId)) ?? 0
}

function validEntry(value: Entry, storeId: string, clientId: string, now: number): boolean {
  if (!value || typeof value.query !== 'string' || !Number.isFinite(value.savedAt) ||
      value.savedAt > now || now - value.savedAt > lifetime) return false
  const snapshot = value.snapshot
  if (!snapshot || !Array.isArray(snapshot.rows) || !Number.isInteger(snapshot.nextOffset) ||
      snapshot.nextOffset < snapshot.rows.length || snapshot.nextOffset > maxOffset ||
      typeof snapshot.hasMore !== 'boolean' || (snapshot.hasMore && !snapshot.nextOffset)) return false
  const ids = new Set<string>()
  return snapshot.rows.every(row => {
    if (!row || typeof row.id !== 'string' || !row.id || row.storeId !== storeId ||
        row.clientId !== clientId || ids.has(row.id)) return false
    ids.add(row.id)
    return true
  })
}

function entries(storage: BookingStorage, storeId: string, clientId: string, now: number): Entry[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(storageKey(storeId, clientId)) || '[]')
    return Array.isArray(parsed) ? parsed.filter((item: Entry) => validEntry(item, storeId, clientId, now)) : []
  } catch { return [] }
}

export function loadCustomerBookingSnapshot(
  storeId: string, clientId: string, query: string, storage = browserStorage(), now = Date.now()
): Snapshot | undefined {
  if (!storage || !storeId || !clientId) return undefined
  return entries(storage, storeId, clientId, now).find(item => item.query === query)?.snapshot
}

export function saveCustomerBookingSnapshot(
  storeId: string, clientId: string, query: string, snapshot: Snapshot,
  storage = browserStorage(), now = Date.now()
): void {
  if (!storage || !storeId || !clientId) return
  const next = { query, savedAt: now, snapshot }
  const remaining = entries(storage, storeId, clientId, now).filter(item => item.query !== query)
  const values = (validEntry(next, storeId, clientId, now) ? [next, ...remaining] : remaining).slice(0, maxQueries)
  // Storage quotas vary by browser. Drop older queries before giving up.
  for (let count = values.length; count > 0; count--) {
    try {
      storage.setItem(storageKey(storeId, clientId), JSON.stringify(values.slice(0, count)))
      return
    } catch { /* Try a smaller cache. */ }
  }
  clearCustomerBookingSnapshots(storeId, clientId, storage)
}

export function clearCustomerBookingSnapshots(storeId: string, clientId: string, storage = browserStorage()): void {
  if (!storeId || !clientId) return
  const key = storageKey(storeId, clientId)
  revisions.set(key, customerBookingCacheRevision(storeId, clientId) + 1)
  if (!storage) return
  try { storage.removeItem(key) } catch { /* Storage may be unavailable. */ }
}
