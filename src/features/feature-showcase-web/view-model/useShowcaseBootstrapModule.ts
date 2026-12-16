'use client'

import { ShowcaseScreens, ShowcaseRetryOps, SyncOverviewStates } from '../showcaseUiState'
import { cleanupShowcaseBusinessCache } from '../showcaseBusinessIndexedDb'
import { isBrowser, nowMillis } from './showcaseViewModelUtils'
import type { ShowcaseRetryOp, ShowcaseScreenName, ShowcaseSyncOverviewState } from '../showcaseUiContract'
import type { Dispatch, SetStateAction } from 'react'
import type { ChatThreadSummary, CloudAnnouncement, CloudAppointmentRequest, CloudCategory, CloudStoreServiceStatus, MerchantAuthSession, ShowcaseCloudRepository } from '../showcaseCloudRepository'
import type { ShowcaseChatRepository } from '../chat/showcaseChatRepository'
import type { DemoDish } from '../showcaseModels'
import type { PendingSyncOperation } from '../sync/showcaseSyncDomain'
import type { DishCloudQueryFilters } from './showcaseViewModelUtils'

type ShowcaseLifecycleRecoveryContext = {
  lifecycleRecoveryInFlightRef: { current: boolean }
  lastLifecycleRecoveryAtRef: { current: number }
  storeId: string
  pendingSyncOperationsRef: { current: PendingSyncOperation[] }
  setSyncOverviewState: Dispatch<SetStateAction<ShowcaseSyncOverviewState>>
  setSyncErrorMessage: Dispatch<SetStateAction<string | null>>
  setLastRetryOp: Dispatch<SetStateAction<ShowcaseRetryOp | null>>
  currentScreenRef: { current: ShowcaseScreenName }
  refreshHomeDishesFilteredFirstPage: (filtersInput?: DishCloudQueryFilters, requestSeq?: number) => Promise<void>
  currentHomeDishCloudFilters: (input?: Partial<DishCloudQueryFilters>) => DishCloudQueryFilters
  refreshHomeBadgeData: () => Promise<void>
  refreshAdminItemsFilteredFirstPage: (filtersInput?: DishCloudQueryFilters, requestSeq?: number) => Promise<void>
  currentAdminItemsCloudFilters: (input?: Partial<DishCloudQueryFilters>) => DishCloudQueryFilters
  customerAppointmentsRefreshRef: { current: (() => Promise<void>) | null }
  adminAppointmentsRefreshRef: { current: (() => Promise<void>) | null }
  tryLoadFromCloud: (reason?: ShowcaseRetryOp) => Promise<void>
}

export async function recoverShowcaseAfterLifecycleResume(
  source: 'app-start' | 'foreground' | 'online' | 'manual',
  context: ShowcaseLifecycleRecoveryContext
): Promise<void> {
  const {
    lifecycleRecoveryInFlightRef,
    lastLifecycleRecoveryAtRef,
    storeId,
    pendingSyncOperationsRef,
    setSyncOverviewState,
    setSyncErrorMessage,
    setLastRetryOp,
    currentScreenRef,
    refreshHomeDishesFilteredFirstPage,
    currentHomeDishCloudFilters,
    refreshHomeBadgeData,
    refreshAdminItemsFilteredFirstPage,
    currentAdminItemsCloudFilters,
    customerAppointmentsRefreshRef,
    adminAppointmentsRefreshRef,
    tryLoadFromCloud,
  } = context

  if (!isBrowser()) return
  if (lifecycleRecoveryInFlightRef.current) return

  const now = nowMillis()
  const minIntervalMs = source === 'manual' ? 0 : 5000

  if (minIntervalMs > 0 && now - lastLifecycleRecoveryAtRef.current < minIntervalMs) {
    return
  }

  lifecycleRecoveryInFlightRef.current = true
  lastLifecycleRecoveryAtRef.current = now

  try {
    await cleanupShowcaseBusinessCache(storeId)

    if (window.navigator.onLine === false) {
      if (pendingSyncOperationsRef.current.length) {
        setSyncOverviewState(SyncOverviewStates.HasPending)
        setSyncErrorMessage('You are offline. Pending changes will sync when the network is available.')
      }

      return
    }

    if (pendingSyncOperationsRef.current.length) {
      setLastRetryOp(ShowcaseRetryOps.RetryPendingSync)
    }

    if (currentScreenRef.current === ShowcaseScreens.Home) {
      await refreshHomeDishesFilteredFirstPage(currentHomeDishCloudFilters())
      void refreshHomeBadgeData()
      return
    }

    if (currentScreenRef.current === ShowcaseScreens.AdminItems) {
      await refreshAdminItemsFilteredFirstPage(currentAdminItemsCloudFilters())
      return
    }

    if (currentScreenRef.current === ShowcaseScreens.CustomerBookings) {
      const refreshCustomerAppointments = customerAppointmentsRefreshRef.current

      if (refreshCustomerAppointments) {
        await refreshCustomerAppointments()
        return
      }
    }

    if (currentScreenRef.current === ShowcaseScreens.AdminAppointmentManager) {
      const refreshAdminAppointments = adminAppointmentsRefreshRef.current

      if (refreshAdminAppointments) {
        await refreshAdminAppointments()
        return
      }
    }

    await tryLoadFromCloud(ShowcaseRetryOps.LoadFromCloud)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || 'Recovery failed.')

    if (window.navigator.onLine === false) {
      setSyncOverviewState(SyncOverviewStates.HasPending)
      setSyncErrorMessage('You are offline. Cached data is available and changes will sync later.')
      return
    }

    setSyncOverviewState(SyncOverviewStates.Failed)
    setSyncErrorMessage(message)
    setLastRetryOp(ShowcaseRetryOps.LoadFromCloud)
  } finally {
    lifecycleRecoveryInFlightRef.current = false
  }
}

type ShowcaseBootstrapContext = {
  adminHomeRefreshInFlightRef: { current: boolean }
  bindMerchantSessionToRepository: (repository: ShowcaseCloudRepository) => void
  chatRepository: ShowcaseChatRepository
  dishIdsFromItems: (itemsInput: DemoDish[]) => string[]
  fetchLatestMerchantThreadsForMerge: (traceId: string) => Promise<ChatThreadSummary[]>
  handleMerchantAuthExpiredIfNeeded: (errorInput?: unknown) => Promise<boolean>
  ensureValidMerchantSessionLoadedForCloud: () => Promise<MerchantAuthSession | null>
  isAdminLoggedIn: boolean
  isMerchantLoggedInInStoreSession: () => boolean
  lastRetryOp: ShowcaseRetryOp | null
  loadAdminCredentials: () => Promise<void>
  loadDishesFromStorage: (storeId: string) => DemoDish[]
  loadFromCloud: (reason?: ShowcaseRetryOp) => Promise<void>
  loadManualCategoriesFromStorage: (storeId: string) => string[]
  loadPublishedAnnouncementsLocally: (storeId: string) => CloudAnnouncement[]
  manualCategoryNamesToCloudCategories: (categories: string[]) => CloudCategory[]
  merchantChatThreads: ChatThreadSummary[]
  merchantSession: MerchantAuthSession | null
  merchantSessionEnsureFailureMessage: () => string
  mergeDishEntities: (itemsInput: DemoDish[]) => void
  mergeMerchantThreadSummariesByConversationId: (currentThreads: ChatThreadSummary[], nextThreads: ChatThreadSummary[]) => ChatThreadSummary[]
  ndjcTrace: (label: string, payload?: Record<string, unknown>) => void
  ndjcTraceError: (label: string, errorInput: unknown, payload?: Record<string, unknown>) => void
  nowMillis: () => number
  pendingSyncOperations: PendingSyncOperation[]
  refreshFavoritesList: (sourceDishes?: DemoDish[]) => void
  refreshStoreProfile: () => Promise<void>
  replaceDishPendingSyncOperations: (dishesInput: DemoDish[]) => void
  repository: ShowcaseCloudRepository
  retryPendingSync: () => Promise<void>
  screen: ShowcaseScreenName
  sortedDishesForStorage: (items: DemoDish[]) => DemoDish[]
  selectedCategory: string | null
  setAdminItemIds: Dispatch<SetStateAction<string[]>>
  setAnnouncements: Dispatch<SetStateAction<CloudAnnouncement[]>>
  setAppointmentRequests: Dispatch<SetStateAction<CloudAppointmentRequest[]>>
  setCategories: Dispatch<SetStateAction<CloudCategory[]>>
  setCloudStatus: Dispatch<SetStateAction<CloudStoreServiceStatus | null>>
  setDishes: Dispatch<SetStateAction<DemoDish[]>>
  setHomeDishIds: Dispatch<SetStateAction<string[]>>
  setIsWriteAllowed: Dispatch<SetStateAction<boolean>>
  setLastRetryOp: Dispatch<SetStateAction<ShowcaseRetryOp | null>>
  setLastSyncAt: Dispatch<SetStateAction<number | null>>
  setMerchantChatThreads: Dispatch<SetStateAction<ChatThreadSummary[]>>
  setSelectedCategory: Dispatch<SetStateAction<string | null>>
  setStatusMessage: Dispatch<SetStateAction<string | null>>
  setStoreMerchantSessionFromAuthSession: (session: MerchantAuthSession | null) => void
  setSyncErrorMessage: Dispatch<SetStateAction<string | null>>
  setSyncOverviewState: Dispatch<SetStateAction<ShowcaseSyncOverviewState>>
  storeId: string
}

export function useShowcaseBootstrapModule(context: ShowcaseBootstrapContext, lifecycle: {
  hasLoadedInitialCloudRef: { current: boolean }
  currentScreenRef: { current: ShowcaseScreenName }
  refreshHomeMainData: () => Promise<void>
  refreshHomeBadgeData: () => Promise<void>
}) {
  const {
    adminHomeRefreshInFlightRef,
    bindMerchantSessionToRepository,
    chatRepository,
    dishIdsFromItems,
    fetchLatestMerchantThreadsForMerge,
    handleMerchantAuthExpiredIfNeeded,
    ensureValidMerchantSessionLoadedForCloud,
    isAdminLoggedIn,
    isMerchantLoggedInInStoreSession,
    lastRetryOp,
    loadAdminCredentials,
    loadDishesFromStorage,
    loadFromCloud,
    loadManualCategoriesFromStorage,
    loadPublishedAnnouncementsLocally,
    manualCategoryNamesToCloudCategories,
    merchantChatThreads,
    merchantSession,
    merchantSessionEnsureFailureMessage,
    mergeDishEntities,
    mergeMerchantThreadSummariesByConversationId,
    ndjcTrace,
    ndjcTraceError,
    nowMillis,
    pendingSyncOperations,
    refreshFavoritesList,
    refreshStoreProfile,
    replaceDishPendingSyncOperations,
    repository,
    retryPendingSync,
    screen,
    selectedCategory,
    sortedDishesForStorage,
    setAdminItemIds,
    setAnnouncements,
    setAppointmentRequests,
    setCategories,
    setCloudStatus,
    setDishes,
    setHomeDishIds,
    setIsWriteAllowed,
    setLastRetryOp,
    setLastSyncAt,
    setMerchantChatThreads,
    setSelectedCategory,
    setStatusMessage,
    setStoreMerchantSessionFromAuthSession,
    setSyncErrorMessage,
    setSyncOverviewState,
    storeId,
  } = context

  async function ensureLoaded(): Promise<void> {
    if (lifecycle.hasLoadedInitialCloudRef.current) {
      if (lifecycle.currentScreenRef.current === ShowcaseScreens.Home) {
        await lifecycle.refreshHomeMainData()
        void lifecycle.refreshHomeBadgeData()
        return
      }

      await tryLoadFromCloud(ShowcaseRetryOps.LoadFromCloud)
      return
    }

    lifecycle.hasLoadedInitialCloudRef.current = true
    await loadFromSources()
  }

  async function refreshCloudServiceStatus() {
    const status = await repository.fetchStoreServiceStatus(storeId)
    setCloudStatus(status)
    setIsWriteAllowed(status ? status.isWriteAllowed : await repository.isStoreWriteAllowed(storeId))
    return status
  }

  async function refreshAdminHomeCloudState(showStatusMessage = false): Promise<void> {
    if (!isAdminLoggedIn && !isMerchantLoggedInInStoreSession()) return
    if (adminHomeRefreshInFlightRef.current) return

    adminHomeRefreshInFlightRef.current = true
    setSyncOverviewState(SyncOverviewStates.Syncing)
    setSyncErrorMessage(null)

    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (!validSession) {
        setSyncOverviewState(SyncOverviewStates.Failed)
        setSyncErrorMessage(merchantSessionEnsureFailureMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const traceId = `VM${Date.now()}_${storeId.slice(-4)}`

      const [
        serviceStatus,
        merchantAppointments,
        merchantThreads
      ] = await Promise.all([
        repository.fetchStoreServiceStatus(storeId),
        repository.fetchAppointmentRequestsForMerchant(storeId).catch((appointmentError: unknown) => {
          console.warn('[AdminHome] appointment refresh failed', appointmentError)
          return []
        }),
        (async () => {
          try {
            await chatRepository.syncMerchantThreadMetaFromCloud(storeId, traceId)
            return fetchLatestMerchantThreadsForMerge(traceId)
          } catch (chatError) {
            console.warn('[AdminHome] chat thread refresh failed', chatError)
            return merchantChatThreads
          }
        })()
      ])

      const writeAllowed = serviceStatus
        ? serviceStatus.isWriteAllowed
        : await repository.isStoreWriteAllowed(storeId)

      const sortedAppointments = [...merchantAppointments].sort((left, right) => {
        return (right.createdAt || 0) - (left.createdAt || 0)
      })

      setCloudStatus(serviceStatus)
      setIsWriteAllowed(writeAllowed)
      setAppointmentRequests(sortedAppointments)
      setMerchantChatThreads((current) => mergeMerchantThreadSummariesByConversationId(
        current,
        merchantThreads
      ))
      setLastSyncAt(nowMillis())
      setSyncOverviewState(SyncOverviewStates.Idle)
      setSyncErrorMessage(null)

      if (showStatusMessage) {
        setStatusMessage(null)
      }
    } catch (error) {
      const handled = await handleMerchantAuthExpiredIfNeeded(error)
      if (handled) return

      const message = error instanceof Error ? error.message : 'Admin refresh failed.'

      setSyncOverviewState(SyncOverviewStates.Failed)
      setSyncErrorMessage(message)

      if (showStatusMessage) {
        setStatusMessage(message)
      }
    } finally {
      adminHomeRefreshInFlightRef.current = false
    }
  }

  async function tryLoadFromCloud(reason: ShowcaseRetryOp = ShowcaseRetryOps.LoadFromCloud): Promise<void> {
    ndjcTrace('ENTER tryLoadFromCloud', {
      reason,
      screen,
      isAdminLoggedIn,
      hasMerchantSession: Boolean(merchantSession?.accessToken),
      storeId
    })

    try {
      if (isAdminLoggedIn || isMerchantLoggedInInStoreSession()) {
        const validSession = await ensureValidMerchantSessionLoadedForCloud()

        if (!validSession) {
          setSyncOverviewState(SyncOverviewStates.Failed)
          setSyncErrorMessage(merchantSessionEnsureFailureMessage())
          return
        }

        setStoreMerchantSessionFromAuthSession(validSession)
        bindMerchantSessionToRepository(repository)
      }

      await loadFromCloud(reason)

      ndjcTrace('EXIT tryLoadFromCloud', {
        reason,
        screen,
        isAdminLoggedIn
      })
    } catch (error) {
      ndjcTraceError('ERROR tryLoadFromCloud', error, {
        reason,
        screen,
        isAdminLoggedIn
      })
      const handled = isAdminLoggedIn
        ? await handleMerchantAuthExpiredIfNeeded(error)
        : false
      if (handled) return

      const message = error instanceof Error ? error.message : String(error || 'Cloud load failed.')
      setSyncErrorMessage(message)
      setSyncOverviewState(SyncOverviewStates.Failed)
      setStatusMessage(message)
    }
  }

  async function loadFromSources(): Promise<void> {
    ndjcTrace('ENTER loadFromSources', {
      screen,
      isAdminLoggedIn,
      hasMerchantSession: Boolean(merchantSession?.accessToken),
      storeId
    })

    const localDishes = loadDishesFromStorage(storeId)
    const localManualCategories = loadManualCategoriesFromStorage(storeId)
    const localAnnouncements = loadPublishedAnnouncementsLocally(storeId)

    const effectiveLocalDishes = localDishes.filter((item) => isAdminLoggedIn || !item.isHidden)
    const sortedEffectiveLocalDishes = sortedDishesForStorage(effectiveLocalDishes)
    const sortedHomeLocalDishes = sortedDishesForStorage(effectiveLocalDishes.filter((item) => !item.isHidden))

    if (sortedEffectiveLocalDishes.length) {
      mergeDishEntities(sortedEffectiveLocalDishes)
      setHomeDishIds(dishIdsFromItems(sortedHomeLocalDishes))

      if (isAdminLoggedIn) {
        setAdminItemIds(dishIdsFromItems(sortedEffectiveLocalDishes))
      }

      setDishes(sortedEffectiveLocalDishes)
      refreshFavoritesList(sortedEffectiveLocalDishes)
      replaceDishPendingSyncOperations(sortedEffectiveLocalDishes)
    }

    if (localManualCategories.length) {
      setCategories(manualCategoryNamesToCloudCategories(localManualCategories))
    }

    const effectiveLocalCategoryNames = localManualCategories
      .map((item) => item.trim())
      .filter(Boolean)

    if (selectedCategory && effectiveLocalCategoryNames.length && !effectiveLocalCategoryNames.includes(selectedCategory)) {
      setSelectedCategory(null)
    }

    if (localAnnouncements.length) {
      setAnnouncements(localAnnouncements)
    }

    await loadAdminCredentials()
    await lifecycle.refreshHomeMainData()

    ndjcTrace('EXIT loadFromSources', {
      screen,
      isAdminLoggedIn,
      localDishesCount: localDishes.length,
      localAnnouncementsCount: localAnnouncements.length
    })
  }

  async function retryLast(): Promise<void> {
    if (lastRetryOp === ShowcaseRetryOps.RetryPendingSync) {
      await retryPendingSync()
      return
    }

    if (lastRetryOp === ShowcaseRetryOps.RefreshStoreProfile) {
      await refreshStoreProfile()
      return
    }

    if (lastRetryOp === ShowcaseRetryOps.LoadFromCloud || lastRetryOp == null) {
      await loadFromSources()
      return
    }

    await tryLoadFromCloud(lastRetryOp)
  }

  function clearSyncError(): void {
    setSyncErrorMessage(null)
    setStatusMessage(null)

    if (pendingSyncOperations.length) {
      setSyncOverviewState(SyncOverviewStates.HasPending)
      return
    }

    setSyncOverviewState(SyncOverviewStates.Idle)
  }


  return {
    ensureLoaded,
    refreshCloudServiceStatus,
    refreshAdminHomeCloudState,
    tryLoadFromCloud,
    loadFromSources,
    retryLast,
    clearSyncError
  }
}
