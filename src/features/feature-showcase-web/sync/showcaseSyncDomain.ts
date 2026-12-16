import type { ShowcaseSyncOverviewState } from '@/contracts/showcase-ui/common'
import { hasUnsyncedDishChanges, type DemoDish } from '../showcaseModels'

export type PendingSyncStatus = 'pending' | 'syncing' | 'failed'

export type PendingSyncMetadata = {
  status?: PendingSyncStatus
  retryCount?: number
  lastError?: string | null
  nextRetryAt?: number | null
  updatedAt?: number
}

export type PendingSyncOperation =
  | ({
      id: string
      type: 'dish-upsert'
      dishId: string
      createdAt: number
    } & PendingSyncMetadata)
  | ({
      id: string
      type: 'dish-delete'
      dishId: string
      createdAt: number
    } & PendingSyncMetadata)
  | ({
      id: string
      type: 'store-profile-upsert'
      createdAt: number
    } & PendingSyncMetadata)
  | ({
      id: string
      type: 'announcement-upsert'
      announcementId: string
      createdAt: number
    } & PendingSyncMetadata)
  | ({
      id: string
      type: 'appointment-settings-upsert'
      createdAt: number
    } & PendingSyncMetadata)

export const SyncOverviewStates = {
  Idle: 'Idle',
  Syncing: 'Syncing',
  HasPending: 'HasPending',
  Failed: 'Failed'
} as const satisfies Record<ShowcaseSyncOverviewState, ShowcaseSyncOverviewState>

export function normalizePendingSyncStatus(value: unknown): PendingSyncStatus {
  const text = String(value || '').trim().toLowerCase()

  if (text === 'syncing') return 'syncing'
  if (text === 'failed') return 'failed'

  return 'pending'
}

export function normalizePendingSyncOperation<T extends PendingSyncOperation>(operation: T, nowMillis: () => number): T {
  const now = nowMillis()

  return {
    ...operation,
    status: normalizePendingSyncStatus(operation.status),
    retryCount: Math.max(0, Number(operation.retryCount || 0)),
    lastError: operation.lastError ? String(operation.lastError) : null,
    nextRetryAt: operation.nextRetryAt && Number.isFinite(operation.nextRetryAt)
      ? Number(operation.nextRetryAt)
      : null,
    updatedAt: operation.updatedAt && Number.isFinite(operation.updatedAt)
      ? Number(operation.updatedAt)
      : now
  }
}

export function nextPendingSyncRetryDelayMs(retryCountInput: number): number {
  const retryCount = Math.max(0, retryCountInput)
  const baseDelay = 1500
  const maxDelay = 60 * 1000
  const delay = baseDelay * Math.pow(2, Math.min(retryCount, 5))

  return Math.min(maxDelay, delay)
}

export function shouldAttemptPendingSyncOperation(operation: PendingSyncOperation, now: number): boolean {
  const status = normalizePendingSyncStatus(operation.status)

  if (status === 'syncing') return false
  if (status === 'pending') return true

  const nextRetryAt = Number(operation.nextRetryAt || 0)

  return !nextRetryAt || nextRetryAt <= now
}

export function buildPendingDishSyncOperations(items: DemoDish[], nowMillis: () => number): PendingSyncOperation[] {
  const operations = new Map<string, PendingSyncOperation>()

  items.forEach(item => {
    if (!item.id) return

    if (!hasUnsyncedDishChanges(item)) return

    operations.set(`dish-upsert:${item.id}`, normalizePendingSyncOperation({
      id: `dish-upsert:${item.id}`,
      type: 'dish-upsert',
      dishId: item.id,
      createdAt: item.updatedAt || nowMillis()
    }, nowMillis))
  })

  return Array.from(operations.values())
}

export function parsePendingSyncOperation(raw: unknown, nowMillis: () => number): PendingSyncOperation | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null

  const record = raw as Record<string, unknown>
  const id = String(record.id || '').trim()
  const type = String(record.type || '').trim()
  const createdAt = Number(record.createdAt || nowMillis())

  if (!id || !type) return null

  const metadata: PendingSyncMetadata = {
    status: normalizePendingSyncStatus(record.status),
    retryCount: Math.max(0, Number(record.retryCount || 0)),
    lastError: record.lastError ? String(record.lastError) : null,
    nextRetryAt: record.nextRetryAt && Number.isFinite(Number(record.nextRetryAt))
      ? Number(record.nextRetryAt)
      : null,
    updatedAt: record.updatedAt && Number.isFinite(Number(record.updatedAt))
      ? Number(record.updatedAt)
      : nowMillis()
  }

  if (type === 'dish-upsert') {
    const dishId = String(record.dishId || '').trim()
    if (!dishId) return null

    return normalizePendingSyncOperation({
      id,
      type,
      dishId,
      createdAt,
      ...metadata
    }, nowMillis)
  }

  if (type === 'dish-delete') {
    const dishId = String(record.dishId || '').trim()
    if (!dishId) return null

    return normalizePendingSyncOperation({
      id,
      type,
      dishId,
      createdAt,
      ...metadata
    }, nowMillis)
  }

  if (type === 'store-profile-upsert') {
    return normalizePendingSyncOperation({
      id,
      type,
      createdAt,
      ...metadata
    }, nowMillis)
  }

  if (type === 'announcement-upsert') {
    const announcementId = String(record.announcementId || '').trim()
    if (!announcementId) return null

    return normalizePendingSyncOperation({
      id,
      type,
      announcementId,
      createdAt,
      ...metadata
    }, nowMillis)
  }

  if (type === 'appointment-settings-upsert') {
    return normalizePendingSyncOperation({
      id,
      type,
      createdAt,
      ...metadata
    }, nowMillis)
  }

  return null
}

export function parsePendingSyncOperationsFromUnknownList(items: unknown[], nowMillis: () => number): PendingSyncOperation[] {
  return items
    .map(item => parsePendingSyncOperation(item, nowMillis))
    .filter((item): item is PendingSyncOperation => Boolean(item))
}

export function mergePendingSyncOperations(
  current: PendingSyncOperation[],
  incoming: PendingSyncOperation[],
  nowMillis: () => number
): PendingSyncOperation[] {
  const byId = new Map<string, PendingSyncOperation>()

  current.forEach(operation => {
    byId.set(operation.id, normalizePendingSyncOperation(operation, nowMillis))
  })

  incoming.forEach(operation => {
    const existing = byId.get(operation.id)

    byId.set(operation.id, normalizePendingSyncOperation({
      ...operation,
      status: existing?.status === 'syncing' ? 'pending' : existing?.status || operation.status || 'pending',
      retryCount: existing?.retryCount || operation.retryCount || 0,
      lastError: existing?.lastError || operation.lastError || null,
      nextRetryAt: existing?.nextRetryAt || operation.nextRetryAt || null,
      updatedAt: existing?.updatedAt || operation.updatedAt || nowMillis()
    }, nowMillis))
  })

  return Array.from(byId.values())
}

export function replaceDishPendingSyncOperationsInQueue(
  current: PendingSyncOperation[],
  dishesInput: DemoDish[],
  nowMillis: () => number
): PendingSyncOperation[] {
  const nextDishOperations = buildPendingDishSyncOperations(dishesInput, nowMillis)
  const nonDishOperations = current.filter(operation => {
    return operation.type !== 'dish-upsert'
  })

  return mergePendingSyncOperations(nonDishOperations, nextDishOperations, nowMillis)
}

export function enqueuePendingSyncOperation(
  current: PendingSyncOperation[],
  operation: PendingSyncOperation,
  nowMillis: () => number
): PendingSyncOperation[] {
  const normalized = normalizePendingSyncOperation({
    ...operation,
    status: 'pending',
    retryCount: 0,
    lastError: null,
    nextRetryAt: null,
    updatedAt: nowMillis()
  }, nowMillis)

  return current.some(item => item.id === normalized.id)
    ? current.map(item => item.id === normalized.id ? normalized : item)
    : [...current, normalized]
}

export function markPendingSyncOperationSyncing(
  current: PendingSyncOperation[],
  id: string,
  nowMillis: () => number
): PendingSyncOperation[] {
  return current.map(item => {
    if (item.id !== id) return item

    return normalizePendingSyncOperation({
      ...item,
      status: 'syncing',
      lastError: null,
      updatedAt: nowMillis()
    }, nowMillis)
  })
}

export function markPendingSyncOperationFailed(
  current: PendingSyncOperation[],
  id: string,
  errorMessage: string,
  nowMillis: () => number
): PendingSyncOperation[] {
  const now = nowMillis()

  return current.map(item => {
    if (item.id !== id) return item

    const retryCount = Math.max(0, Number(item.retryCount || 0)) + 1

    return normalizePendingSyncOperation({
      ...item,
      status: 'failed',
      retryCount,
      lastError: errorMessage,
      nextRetryAt: now + nextPendingSyncRetryDelayMs(retryCount),
      updatedAt: now
    }, nowMillis)
  })
}

export function removePendingSyncOperation(current: PendingSyncOperation[], id: string): PendingSyncOperation[] {
  return current.filter(item => item.id !== id)
}

export function restorePendingSyncQueue(
  indexedDbOperations: PendingSyncOperation[],
  legacyOperations: PendingSyncOperation[],
  dishes: DemoDish[],
  nowMillis: () => number
): PendingSyncOperation[] {
  const dishOperations = buildPendingDishSyncOperations(dishes, nowMillis)

  return mergePendingSyncOperations(
    mergePendingSyncOperations(indexedDbOperations, legacyOperations, nowMillis),
    dishOperations,
    nowMillis
  )
}

export function normalizePendingSyncOperationsForRestore(
  operations: PendingSyncOperation[],
  nowMillis: () => number
): PendingSyncOperation[] {
  return operations.map(operation => {
    if (operation.status === 'syncing') {
      return normalizePendingSyncOperation({
        ...operation,
        status: 'pending',
        updatedAt: nowMillis()
      }, nowMillis)
    }

    return normalizePendingSyncOperation(operation, nowMillis)
  })
}

export function selectRetryablePendingSyncOperations(
  operations: PendingSyncOperation[],
  now: number,
  nowMillis: () => number
): PendingSyncOperation[] {
  return operations
    .map(operation => normalizePendingSyncOperation(operation, nowMillis))
    .filter(operation => shouldAttemptPendingSyncOperation(operation, now))
}

export function pendingSyncOverviewState(operations: PendingSyncOperation[]): ShowcaseSyncOverviewState {
  if (!operations.length) return SyncOverviewStates.Idle
  if (operations.some(operation => operation.status === 'syncing')) return SyncOverviewStates.Syncing
  if (operations.some(operation => operation.status === 'failed')) return SyncOverviewStates.Failed

  return SyncOverviewStates.HasPending
}

export function dishSyncOverviewState(items: DemoDish[], pendingOperationCount: number): ShowcaseSyncOverviewState {
  const pendingCount = items.filter(item => item.dirty === true || item.syncState === 'Pending').length
  const failedCount = items.filter(item => item.syncState === 'Failed').length

  return failedCount > 0
    ? SyncOverviewStates.Failed
    : pendingOperationCount || pendingCount > 0
      ? SyncOverviewStates.HasPending
      : SyncOverviewStates.Idle
}

export function formatSyncNoticeLabel(
  state: ShowcaseSyncOverviewState,
  errorMessage: string | null,
  pendingCount: number
): string {
  return state === SyncOverviewStates.Syncing
    ? 'Syncing...'
    : state === SyncOverviewStates.Failed
      ? errorMessage
        ? `Sync failed: ${errorMessage}`
        : 'Sync failed'
      : pendingCount
        ? `Sync: ${pendingCount} changes pending`
        : ''
}