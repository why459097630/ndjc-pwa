'use client'

import { useEffect, useRef, useState } from 'react'
import {
  loadDishesFromStorage,
  type DemoDish
} from '../showcaseModels'
import {
  loadLegacyPendingSyncOperationsFromStorage,
  loadShowcasePendingSyncQueue,
  savePendingSyncOperationsToIndexedDb
} from '../sync/showcasePendingSyncIndexedDb'
import {
  buildPendingDishSyncOperations,
  enqueuePendingSyncOperation,
  markPendingSyncOperationFailed,
  markPendingSyncOperationSyncing,
  mergePendingSyncOperations,
  normalizePendingSyncOperationsForRestore,
  parsePendingSyncOperationsFromUnknownList,
  pendingSyncOverviewState,
  removePendingSyncOperation,
  replaceDishPendingSyncOperationsInQueue,
  restorePendingSyncQueue,
  type PendingSyncOperation
} from '../sync/showcaseSyncDomain'
import {
  ShowcaseRetryOps
} from '../ui-wiring/showcaseUiState'
import type {
  ShowcaseRetryOp,
  ShowcaseSyncOverviewState
} from '../showcaseUiContract'
import {
  nowMillis
} from './showcaseViewModelUtils'
import type { ShowcaseUiState } from '../showcaseUiContract'

export function useShowcaseSyncState(storeId: string, defaultUiState: ShowcaseUiState) {
  const [syncOverviewState, setSyncOverviewState] = useState<ShowcaseSyncOverviewState>(defaultUiState.syncOverviewState)

  const [lastSyncAt, setLastSyncAt] = useState<number | null>(defaultUiState.lastSyncAt)

  const [pendingSyncOperations, setPendingSyncOperations] = useState<PendingSyncOperation[]>(() => {
    const legacyOperations = loadLegacyPendingSyncOperationsFromStorage(storeId)
    const dishOperations = buildPendingDishSyncOperations(loadDishesFromStorage(storeId), nowMillis)

    return mergePendingSyncOperations(legacyOperations, dishOperations, nowMillis)
  })

  const pendingSyncIndexedDbHydratedRef = useRef(false)

  const pendingSyncRetryInFlightRef = useRef(false)

  const pendingSyncOperationsRef = useRef<PendingSyncOperation[]>(pendingSyncOperations)

  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(defaultUiState.syncErrorMessage)

  const [lastRetryOp, setLastRetryOp] = useState<ShowcaseRetryOp | null>(defaultUiState.lastRetryOp)

  function applySyncOverviewFromPendingOperations(operations: PendingSyncOperation[]): void {
    setSyncOverviewState(pendingSyncOverviewState(operations))

    if (!operations.length) {
      setSyncErrorMessage(null)
    }
  }

  function pushPendingSync(op: PendingSyncOperation): void {
    setPendingSyncOperations(current => {
      const next = enqueuePendingSyncOperation(current, op, nowMillis)

      savePendingSyncOperationsToIndexedDb(storeId, next)
      applySyncOverviewFromPendingOperations(next)

      return next
    })

    setLastRetryOp(ShowcaseRetryOps.RetryPendingSync)
  }

  function markPendingSyncing(id: string): void {
    setPendingSyncOperations(current => {
      const next = markPendingSyncOperationSyncing(current, id, nowMillis)

      savePendingSyncOperationsToIndexedDb(storeId, next)
      applySyncOverviewFromPendingOperations(next)

      return next
    })
  }

  function markPendingSyncFailed(id: string, errorMessage: string): void {
    setPendingSyncOperations(current => {
      const next = markPendingSyncOperationFailed(current, id, errorMessage, nowMillis)

      savePendingSyncOperationsToIndexedDb(storeId, next)
      applySyncOverviewFromPendingOperations(next)

      return next
    })
  }

  function removePendingSync(id: string): void {
    setPendingSyncOperations(current => {
      const next = removePendingSyncOperation(current, id)

      savePendingSyncOperationsToIndexedDb(storeId, next)
      applySyncOverviewFromPendingOperations(next)

      return next
    })
  }

  function replaceDishPendingSyncOperations(dishesInput: DemoDish[]): void {
    setPendingSyncOperations(current => {
      const next = replaceDishPendingSyncOperationsInQueue(current, dishesInput, nowMillis)

      savePendingSyncOperationsToIndexedDb(storeId, next)
      applySyncOverviewFromPendingOperations(next)

      return next
    })
  }

  useEffect(() => {
    let cancelled = false

    async function hydratePendingSyncQueueFromIndexedDb(): Promise<void> {
      const [
        indexedDbOperationsRaw,
        legacyOperations
      ] = await Promise.all([
        loadShowcasePendingSyncQueue(storeId),
        Promise.resolve(loadLegacyPendingSyncOperationsFromStorage(storeId))
      ])

      if (cancelled) return

      const indexedDbOperations = parsePendingSyncOperationsFromUnknownList(indexedDbOperationsRaw, nowMillis)
      const mergedOperations = restorePendingSyncQueue(
        indexedDbOperations,
        legacyOperations,
        loadDishesFromStorage(storeId),
        nowMillis
      )

      pendingSyncIndexedDbHydratedRef.current = true
      pendingSyncOperationsRef.current = mergedOperations
      savePendingSyncOperationsToIndexedDb(storeId, mergedOperations)
      applySyncOverviewFromPendingOperations(mergedOperations)
      setPendingSyncOperations(mergedOperations)
    }

    void hydratePendingSyncQueueFromIndexedDb()

    return () => {
      cancelled = true
    }
  }, [storeId])

  useEffect(() => {
    const normalized = normalizePendingSyncOperationsForRestore(pendingSyncOperations, nowMillis)

    pendingSyncOperationsRef.current = normalized

    if (pendingSyncIndexedDbHydratedRef.current) {
      savePendingSyncOperationsToIndexedDb(storeId, normalized)
    }
  }, [pendingSyncOperations, storeId])

  useEffect(() => {
    applySyncOverviewFromPendingOperations(pendingSyncOperations)
  }, [pendingSyncOperations])

  return {
    syncOverviewState,
    setSyncOverviewState,
    lastSyncAt,
    setLastSyncAt,
    pendingSyncOperations,
    setPendingSyncOperations,
    pendingSyncRetryInFlightRef,
    pendingSyncOperationsRef,
    syncErrorMessage,
    setSyncErrorMessage,
    lastRetryOp,
    setLastRetryOp,
    applySyncOverviewFromPendingOperations,
    pushPendingSync,
    markPendingSyncing,
    markPendingSyncFailed,
    removePendingSync,
    replaceDishPendingSyncOperations
  }
}