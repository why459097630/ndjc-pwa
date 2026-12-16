'use client'

import { isMerchantLoggedIn as isMerchantLoggedInInStoreSession, setMerchantSessionFromAuthSession as setStoreMerchantSessionFromAuthSession, bindMerchantSessionToRepository } from '../showcaseStoreSession'
import { setActiveConversationId as setRuntimeActiveConversationId, setChatVisible as setRuntimeChatVisible, shouldSuppressChatPush as shouldSuppressRuntimeChatPush } from '../showcaseRuntimeState'
import { adminAppointmentStatusFilterForPushType, customerAppointmentStatusFilterForPush } from '../booking/showcaseBookingDomain'
import { type ShowcaseChatProductShare, type ShowcaseChatAppointmentShare } from '../showcaseUiContract'
import { type ChatMode } from '../chat/showcaseChatModels'
import { type AppointmentCloudQueryFilters, ndjcTrace } from './showcaseViewModelUtils'
import { runShowcaseLocalCacheMaintenance } from '../showcaseLocalCacheMaintenance'
import { shouldAttemptPendingSyncOperation } from '../sync/showcaseSyncDomain'
import { type ShowcaseAppLifecycleDetail, NDJC_SHOWCASE_APP_LIFECYCLE_EVENT, readShowcaseAppLifecycleSnapshot } from '@/pwa/showcaseAppLifecycle'
import { installShowcasePushRouter, subscribeShowcasePushRoute, consumeShowcasePushRoute, dispatchShowcasePushRouteFromLocationSearch, type ShowcasePushRoute } from '../showcasePushRouter'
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

export type PendingShowcasePushRoute = {
    type: 'chat' | 'announcement' | 'appointment'
    pushType?: string | null
    conversationId?: string | null
    announcementId?: string | null
    appointmentId?: string | null
    appointmentStatus?: string | null
    targetClientId?: string | null
    openAs?: string | null
    source?: string | null
  }

type ShowcaseBackContext = {
  screen: ShowcaseScreenName
  backFromDetail: () => void
  backFromAdmin: () => void
  requestAdminAnnouncementExit: (target: "back" | "home") => void
  requestStoreProfileExit: (target: "back" | "home") => void
  backFromChangePassword: () => void
  closeFavoritesPage: () => void
  backFromCustomerBookings: () => void
  backFromAnnouncements: () => void
  backFromAdminAppointmentManager: () => void
  backFromMerchantChatList: () => void
  chatCloseSearchResults: () => void
  chatCloseMediaGallery: () => void
  backFromChat: () => void
  requestEditDishExit: (target: "back" | "home") => void
  closeToHome: () => void
}

export function handleShowcaseBackInBootstrap(context: ShowcaseBackContext): boolean {
  const {
    screen,
    backFromDetail,
    backFromAdmin,
    requestAdminAnnouncementExit,
    requestStoreProfileExit,
    backFromChangePassword,
    closeFavoritesPage,
    backFromCustomerBookings,
    backFromAnnouncements,
    backFromAdminAppointmentManager,
    backFromMerchantChatList,
    chatCloseSearchResults,
    chatCloseMediaGallery,
    backFromChat,
    requestEditDishExit,
    closeToHome,
  } = context

  if (screen === ShowcaseScreens.Detail) {
    backFromDetail()
    return true
  }

  if (
    screen === ShowcaseScreens.Admin ||
    screen === ShowcaseScreens.AdminItems ||
    screen === ShowcaseScreens.AdminCategories
  ) {
    backFromAdmin()
    return true
  }

  if (screen === ShowcaseScreens.AdminAnnouncementEdit) {
    requestAdminAnnouncementExit('back')
    return true
  }

  if (screen === ShowcaseScreens.StoreProfile) {
    requestStoreProfileExit('back')
    return true
  }

  if (screen === ShowcaseScreens.ChangePassword) {
    backFromChangePassword()
    return true
  }

  if (screen === ShowcaseScreens.Favorites) {
    closeFavoritesPage()
    return true
  }

  if (screen === ShowcaseScreens.CustomerBookings) {
    backFromCustomerBookings()
    return true
  }

  if (screen === ShowcaseScreens.Announcements) {
    backFromAnnouncements()
    return true
  }

  if (screen === ShowcaseScreens.AdminAppointmentManager) {
    backFromAdminAppointmentManager()
    return true
  }

  if (screen === ShowcaseScreens.MerchantChatList) {
    backFromMerchantChatList()
    return true
  }

  if (screen === ShowcaseScreens.ChatSearchResults) {
    chatCloseSearchResults()
    return true
  }

  if (screen === ShowcaseScreens.ChatMedia) {
    chatCloseMediaGallery()
    return true
  }

  if (screen === ShowcaseScreens.Chat) {
    backFromChat()
    return true
  }

  if (screen === 'Edit') {
    requestEditDishExit('back')
    return true
  }

  closeToHome()
  return true
}

type ShowcasePendingPushContext = {
  pushRouteConsumingRef: { current: boolean }
  merchantAuthRestoredRef: { current: boolean }
  pendingPushRouteRef: { current: PendingShowcasePushRoute | null }
  isAdminLoggedInRef: { current: boolean }
  setPreviousScreen: Dispatch<SetStateAction<ShowcaseScreenName>>
  currentScreenRef: { current: ShowcaseScreenName }
  prepareLoginScreen: (message?: string | null) => void
  setScreen: Dispatch<SetStateAction<ShowcaseScreenName>>
  setPendingShowcasePushRoute: (route: PendingShowcasePushRoute | null) => void
  handlePushRoute: (route: PendingShowcasePushRoute) => Promise<void>
}

export async function consumePendingPushRouteAfterAuthRestoreInBootstrap(context: ShowcasePendingPushContext): Promise<void> {
  const {
    pushRouteConsumingRef,
    merchantAuthRestoredRef,
    pendingPushRouteRef,
    isAdminLoggedInRef,
    setPreviousScreen,
    currentScreenRef,
    prepareLoginScreen,
    setScreen,
    setPendingShowcasePushRoute,
    handlePushRoute,
  } = context

  if (pushRouteConsumingRef.current) return
  if (!merchantAuthRestoredRef.current) return

  const route = pendingPushRouteRef.current
  if (!route) return

  const openAs = String(route.openAs || '').trim().toLowerCase()
  if (openAs !== 'merchant') return

  const merchantRuntimeLoggedIn = isAdminLoggedInRef.current || isMerchantLoggedInInStoreSession()

  if (!merchantRuntimeLoggedIn) {
    setPreviousScreen(currentScreenRef.current)
    prepareLoginScreen(null)
    setScreen('Login')
    return
  }

  pushRouteConsumingRef.current = true

  try {
    setPendingShowcasePushRoute(null)
    await handlePushRoute(route)
  } finally {
    pushRouteConsumingRef.current = false
  }
}

type ShowcasePushContext = {
  beginPushRouteTask: () => number
  setPendingShowcasePushRoute: (route: PendingShowcasePushRoute | null) => void
  isAdminLoggedInRef: { current: boolean }
  merchantAuthRestoredRef: { current: boolean }
  setPreviousScreen: Dispatch<SetStateAction<ShowcaseScreenName>>
  currentScreenRef: { current: ShowcaseScreenName }
  prepareLoginScreen: (message?: string | null) => void
  setScreen: Dispatch<SetStateAction<ShowcaseScreenName>>
  activeConversationIdRef: { current: string }
  activeConversationId: string
  repository: ShowcaseCloudRepository
  storeId: string
  clientId: string
  currentChatRole: () => "merchant" | "user"
  clearPendingPushRouteIfCurrent: (routeSeq: number) => void
  invalidateChatRestoreTasks: () => void
  chatBackTargetRef: { current: ShowcaseScreenName }
  stopMerchantChatListPolling: () => void
  stopMerchantChatListDbObserve: () => void
  restoreClientChatContext: (pendingProduct?: ShowcaseChatProductShare | null, pendingAppointment?: ShowcaseChatAppointmentShare | null) => Promise<void>
  stopChatPolling: () => void
  stopChatDbObserve: () => void
  setChatMode: (nextMode: ChatMode) => void
  setActiveConversationId: Dispatch<SetStateAction<string>>
  restoreMerchantChatContext: (conversationIdInput?: string | null) => Promise<void>
  isCurrentPushRouteTask: (routeSeq: number) => boolean
  isStillActiveChatTarget: (role: "merchant" | "user", conversationId: string) => boolean
  setChatStatusMessage: Dispatch<SetStateAction<string | null>>
  startChatDbObserve: () => void
  startChatPolling: () => void
  syncChat: () => Promise<void>
  setChatScrollToBottomSignal: Dispatch<SetStateAction<number>>
  onAnnouncementPushArrived: (announcementIdInput: string) => Promise<void>
  ensureAdminAppointmentPushTargetVisible: (appointmentIdInput: string, statusFilterInput?: string) => Promise<boolean>
  setFocusedAdminAppointmentId: Dispatch<SetStateAction<string | null>>
  setAppointmentAdminDateFilter: Dispatch<SetStateAction<string>>
  setAppointmentAdminHistoryDateFilter: Dispatch<SetStateAction<string | null>>
  setAppointmentAdminStatusFilter: Dispatch<SetStateAction<string>>
  setAppointmentAdminServiceFilter: Dispatch<SetStateAction<string>>
  refreshAdminAppointmentsFromCloud: (statusMessageOverride?: string | null, filtersInput?: AppointmentCloudQueryFilters) => Promise<void>
  currentAdminAppointmentCloudFilters: (input?: { dateFilter?: string | null; statusFilter?: string | null; serviceFilter?: string | null; historyDateFilter?: string | null; }) => AppointmentCloudQueryFilters
  ensureCustomerAppointmentPushTargetVisible: (appointmentIdInput: string, statusFilterInput?: string) => Promise<boolean>
  setFocusedCustomerAppointmentId: Dispatch<SetStateAction<string | null>>
  setAppointmentCustomerDateFilter: Dispatch<SetStateAction<string>>
  setAppointmentCustomerStatusFilter: Dispatch<SetStateAction<string>>
  setAppointmentCustomerServiceFilter: Dispatch<SetStateAction<string>>
  refreshCustomerAppointmentsFromCloud: (statusMessageOverride?: string | null, filtersInput?: AppointmentCloudQueryFilters) => Promise<void>
  currentCustomerAppointmentCloudFilters: (input?: { dateFilter?: string | null; statusFilter?: string | null; serviceFilter?: string | null; }) => AppointmentCloudQueryFilters
}

export async function handleShowcasePushRouteInBootstrap(routeInput: PendingShowcasePushRoute, context: ShowcasePushContext): Promise<void> {
  const {
    beginPushRouteTask,
    setPendingShowcasePushRoute,
    isAdminLoggedInRef,
    merchantAuthRestoredRef,
    setPreviousScreen,
    currentScreenRef,
    prepareLoginScreen,
    setScreen,
    activeConversationIdRef,
    activeConversationId,
    repository,
    storeId,
    clientId,
    currentChatRole,
    clearPendingPushRouteIfCurrent,
    invalidateChatRestoreTasks,
    chatBackTargetRef,
    stopMerchantChatListPolling,
    stopMerchantChatListDbObserve,
    restoreClientChatContext,
    stopChatPolling,
    stopChatDbObserve,
    setChatMode,
    setActiveConversationId,
    restoreMerchantChatContext,
    isCurrentPushRouteTask,
    isStillActiveChatTarget,
    setChatStatusMessage,
    startChatDbObserve,
    startChatPolling,
    syncChat,
    setChatScrollToBottomSignal,
    onAnnouncementPushArrived,
    ensureAdminAppointmentPushTargetVisible,
    setFocusedAdminAppointmentId,
    setAppointmentAdminDateFilter,
    setAppointmentAdminHistoryDateFilter,
    setAppointmentAdminStatusFilter,
    setAppointmentAdminServiceFilter,
    refreshAdminAppointmentsFromCloud,
    currentAdminAppointmentCloudFilters,
    ensureCustomerAppointmentPushTargetVisible,
    setFocusedCustomerAppointmentId,
    setAppointmentCustomerDateFilter,
    setAppointmentCustomerStatusFilter,
    setAppointmentCustomerServiceFilter,
    refreshCustomerAppointmentsFromCloud,
    currentCustomerAppointmentCloudFilters,
  } = context

  const pushRouteSeq = beginPushRouteTask()

  setPendingShowcasePushRoute(routeInput)

  const openAs = String(routeInput.openAs || '').trim().toLowerCase()
  const merchantRuntimeLoggedIn = isAdminLoggedInRef.current || isMerchantLoggedInInStoreSession()

  if (openAs === 'merchant' && !merchantRuntimeLoggedIn) {
    if (!merchantAuthRestoredRef.current) {
      return
    }

    setPreviousScreen(currentScreenRef.current)
    prepareLoginScreen(null)
    setScreen('Login')
    return
  }

  if (routeInput.type === 'chat') {
    const pushedConversationId = String(routeInput.conversationId || '').trim()
    const shouldOpenAsMerchant = openAs === 'merchant' || Boolean(pushedConversationId && isAdminLoggedInRef.current)
    const isClientChatPush = openAs === 'customer' || openAs === 'client'
    const currentVisibleScreen = currentScreenRef.current
    const currentVisibleConversationId = String(activeConversationIdRef.current || activeConversationId || '').trim()
    const localClientConversationId = repository.buildConversationId(storeId, clientId)
    const isViewingMerchantChat =
      currentChatRole() === 'merchant' &&
      Boolean(currentVisibleConversationId) &&
      (
        currentVisibleScreen === ShowcaseScreens.Chat ||
        currentVisibleScreen === ShowcaseScreens.ChatMedia ||
        currentVisibleScreen === ShowcaseScreens.ChatSearchResults
      )

    if (
      isClientChatPush &&
      pushedConversationId &&
      localClientConversationId &&
      pushedConversationId !== localClientConversationId
    ) {
      clearPendingPushRouteIfCurrent(pushRouteSeq)
      return
    }

    if (isClientChatPush && isViewingMerchantChat) {
      clearPendingPushRouteIfCurrent(pushRouteSeq)
      return
    }

    invalidateChatRestoreTasks()

    if (openAs === 'customer' || openAs === 'client') {
      chatBackTargetRef.current = ShowcaseScreens.Home
      setPreviousScreen(ShowcaseScreens.Home)
      stopMerchantChatListPolling()
      stopMerchantChatListDbObserve()
      await restoreClientChatContext()
    } else if (shouldOpenAsMerchant && pushedConversationId) {
      chatBackTargetRef.current = ShowcaseScreens.MerchantChatList
      setPreviousScreen(ShowcaseScreens.MerchantChatList)
      stopChatPolling()
      stopChatDbObserve()
      stopMerchantChatListPolling()
      stopMerchantChatListDbObserve()
      setChatMode('Merchant')
      activeConversationIdRef.current = pushedConversationId
      setActiveConversationId(pushedConversationId)
      setRuntimeActiveConversationId(pushedConversationId)
      await restoreMerchantChatContext(pushedConversationId)
    } else if (pushedConversationId) {
      chatBackTargetRef.current = ShowcaseScreens.Home
      setPreviousScreen(ShowcaseScreens.Home)
      stopMerchantChatListPolling()
      stopMerchantChatListDbObserve()
      await restoreClientChatContext()
    } else {
      chatBackTargetRef.current = ShowcaseScreens.Home
      setPreviousScreen(ShowcaseScreens.Home)
      stopMerchantChatListPolling()
      stopMerchantChatListDbObserve()
      await restoreClientChatContext()
    }

    if (!isCurrentPushRouteTask(pushRouteSeq)) {
      return
    }

    if (
      shouldOpenAsMerchant &&
      pushedConversationId &&
      !isStillActiveChatTarget('merchant', pushedConversationId)
    ) {
      return
    }

    if (isClientChatPush && !isStillActiveChatTarget('user', localClientConversationId)) {
      return
    }

    setChatStatusMessage(null)
    setRuntimeChatVisible(true)
    setScreen(ShowcaseScreens.Chat)
    startChatDbObserve()
    startChatPolling()
    await syncChat()

    if (!isCurrentPushRouteTask(pushRouteSeq)) {
      return
    }

    setChatScrollToBottomSignal(Date.now())
    clearPendingPushRouteIfCurrent(pushRouteSeq)
    return
  }

  if (routeInput.type === 'announcement') {
    await onAnnouncementPushArrived(routeInput.announcementId || '')
    clearPendingPushRouteIfCurrent(pushRouteSeq)
    return
  }

  if (routeInput.type === 'appointment') {
    const pushedAppointmentId = String(routeInput.appointmentId || '').trim()
    const pushedTargetClientId = String(routeInput.targetClientId || '').trim()
    const targetAdminStatusFilter = adminAppointmentStatusFilterForPushType(routeInput.pushType)
    const targetCustomerStatusFilter = customerAppointmentStatusFilterForPush({
      pushType: routeInput.pushType,
      appointmentStatus: routeInput.appointmentStatus
    })

    setPreviousScreen(currentScreenRef.current)

    if (openAs === 'merchant') {
      setScreen('AdminAppointmentManager')

      if (pushedAppointmentId) {
        const targetVisible = await ensureAdminAppointmentPushTargetVisible(
          pushedAppointmentId,
          targetAdminStatusFilter
        )

        if (targetVisible && isCurrentPushRouteTask(pushRouteSeq)) {
          setFocusedAdminAppointmentId(pushedAppointmentId)
        }
      } else {
        setAppointmentAdminDateFilter('All')
        setAppointmentAdminHistoryDateFilter(null)
        setAppointmentAdminStatusFilter(targetAdminStatusFilter)
        setAppointmentAdminServiceFilter('All')

        await refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters({
          dateFilter: 'All',
          statusFilter: targetAdminStatusFilter,
          serviceFilter: 'All',
          historyDateFilter: null
        }))
      }

      clearPendingPushRouteIfCurrent(pushRouteSeq)
      return
    }

    if (openAs === 'customer' || openAs === 'client') {
      if (pushedTargetClientId && pushedTargetClientId !== clientId) {
        clearPendingPushRouteIfCurrent(pushRouteSeq)
        return
      }

      setScreen('CustomerBookings')

      if (pushedAppointmentId) {
        const targetVisible = await ensureCustomerAppointmentPushTargetVisible(
          pushedAppointmentId,
          targetCustomerStatusFilter
        )

        if (targetVisible && isCurrentPushRouteTask(pushRouteSeq)) {
          setFocusedCustomerAppointmentId(pushedAppointmentId)
        }
      } else {
        setAppointmentCustomerDateFilter('All')
        setAppointmentCustomerStatusFilter(targetCustomerStatusFilter)
        setAppointmentCustomerServiceFilter('All')

        await refreshCustomerAppointmentsFromCloud(null, currentCustomerAppointmentCloudFilters({
          dateFilter: 'All',
          statusFilter: targetCustomerStatusFilter,
          serviceFilter: 'All'
        }))
      }

      clearPendingPushRouteIfCurrent(pushRouteSeq)
      return
    }

    if (isAdminLoggedInRef.current) {
      setScreen('AdminAppointmentManager')

      if (pushedAppointmentId) {
        const targetVisible = await ensureAdminAppointmentPushTargetVisible(
          pushedAppointmentId,
          targetAdminStatusFilter
        )

        if (targetVisible && isCurrentPushRouteTask(pushRouteSeq)) {
          setFocusedAdminAppointmentId(pushedAppointmentId)
        }
      } else {
        setAppointmentAdminDateFilter('All')
        setAppointmentAdminHistoryDateFilter(null)
        setAppointmentAdminStatusFilter(targetAdminStatusFilter)
        setAppointmentAdminServiceFilter('All')

        await refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters({
          dateFilter: 'All',
          statusFilter: targetAdminStatusFilter,
          serviceFilter: 'All',
          historyDateFilter: null
        }))
      }

      clearPendingPushRouteIfCurrent(pushRouteSeq)
      return
    }

    if (pushedTargetClientId && pushedTargetClientId !== clientId) {
      clearPendingPushRouteIfCurrent(pushRouteSeq)
      return
    }

    setScreen('CustomerBookings')

    if (pushedAppointmentId) {
      const targetVisible = await ensureCustomerAppointmentPushTargetVisible(
        pushedAppointmentId,
        targetCustomerStatusFilter
      )

      if (targetVisible && isCurrentPushRouteTask(pushRouteSeq)) {
        setFocusedCustomerAppointmentId(pushedAppointmentId)
      }
    } else {
      setAppointmentCustomerDateFilter('All')
      setAppointmentCustomerStatusFilter(targetCustomerStatusFilter)
      setAppointmentCustomerServiceFilter('All')

      await refreshCustomerAppointmentsFromCloud(null, currentCustomerAppointmentCloudFilters({
        dateFilter: 'All',
        statusFilter: targetCustomerStatusFilter,
        serviceFilter: 'All'
      }))
    }

    clearPendingPushRouteIfCurrent(pushRouteSeq)
  }
}

type ShowcaseStartupContext = {
  screen: ShowcaseScreenName
  isAdminLoggedIn: boolean
  merchantSession: MerchantAuthSession | null
  hasLoadedInitialCloudRef: { current: boolean }
  isMountedRef: { current: boolean }
  repository: ShowcaseCloudRepository
  loadFromSources: () => Promise<void>
  setIsHydrated: Dispatch<SetStateAction<boolean>>
  storeId: string
  stopChatPolling: () => void
  stopChatEntryPolling: () => void
  stopBookingsEntryPolling: () => void
  stopAnnouncementsEntryPolling: () => void
  stopHomeBadgePolling: () => void
  stopMerchantChatListDbObserve: () => void
  stopMerchantChatListPolling: () => void
  stopChatDbObserve: () => void
  snackbarTimerRef: { current: number | null }
}

export function installShowcaseBootstrapStartup(context: ShowcaseStartupContext): () => void {
  const {
    screen,
    isAdminLoggedIn,
    merchantSession,
    hasLoadedInitialCloudRef,
    isMountedRef,
    repository,
    loadFromSources,
    setIsHydrated,
    storeId,
    stopChatPolling,
    stopChatEntryPolling,
    stopBookingsEntryPolling,
    stopAnnouncementsEntryPolling,
    stopHomeBadgePolling,
    stopMerchantChatListDbObserve,
    stopMerchantChatListPolling,
    stopChatDbObserve,
    snackbarTimerRef,
  } = context

  ndjcTrace('ENTER initial useEffect', {
    screen,
    isAdminLoggedIn,
    hasMerchantSession: Boolean(merchantSession?.accessToken),
    hasLoadedInitialCloud: hasLoadedInitialCloudRef.current
  })

  isMountedRef.current = true
  setStoreMerchantSessionFromAuthSession(merchantSession)
  bindMerchantSessionToRepository(repository)

  if (!hasLoadedInitialCloudRef.current) {
    hasLoadedInitialCloudRef.current = true
    ndjcTrace('initial useEffect calls loadFromSources', {
      screen,
      isAdminLoggedIn
    })
    void loadFromSources()
  }

  setIsHydrated(true)
  runShowcaseLocalCacheMaintenance(storeId)
  console.log('[NDJC_PUSH] Auto push registration is disabled. Use a user-click action to enable notifications.')

  return () => {
    ndjcTrace('CLEANUP initial useEffect', {
      screen,
      isAdminLoggedIn,
      hasMerchantSession: Boolean(merchantSession?.accessToken)
    })

    isMountedRef.current = false

    stopChatPolling()
    stopChatEntryPolling()
    stopBookingsEntryPolling()
    stopAnnouncementsEntryPolling()
    stopHomeBadgePolling()
    stopMerchantChatListDbObserve()
    stopMerchantChatListPolling()
    stopChatDbObserve()

    if (snackbarTimerRef.current != null && isBrowser()) {
      window.clearTimeout(snackbarTimerRef.current)
    }
  }
}

type ShowcaseRecoveryLifecycleContext = {
  pendingSyncRetryInFlightRef: { current: boolean }
  pendingSyncOperationsRef: { current: PendingSyncOperation[] }
  applySyncOverviewFromPendingOperations: (operations: PendingSyncOperation[]) => void
  retryPendingSync: () => Promise<void>
  setSyncErrorMessage: Dispatch<SetStateAction<string | null>>
  setSyncOverviewState: Dispatch<SetStateAction<ShowcaseSyncOverviewState>>
  recoverShowcaseAfterLifecycleResume: (source: "app-start" | "foreground" | "online" | "manual") => Promise<void>
  storeId: string
  lastAppStartLifecycleRecoveryKeyRef: { current: string | null }
}

export function installShowcaseBootstrapRecovery(context: ShowcaseRecoveryLifecycleContext): (() => void) | undefined {
  const {
    pendingSyncRetryInFlightRef,
    pendingSyncOperationsRef,
    applySyncOverviewFromPendingOperations,
    retryPendingSync,
    setSyncErrorMessage,
    setSyncOverviewState,
    recoverShowcaseAfterLifecycleResume,
    storeId,
    lastAppStartLifecycleRecoveryKeyRef,
  } = context

  if (!isBrowser()) return

  const runPendingSyncIfPossible = (): void => {
    if (pendingSyncRetryInFlightRef.current) return
    if (!pendingSyncOperationsRef.current.length) return
    if (window.navigator.onLine === false) return

    const now = nowMillis()
    const hasRetryableOperation = pendingSyncOperationsRef.current.some(operation => {
      return shouldAttemptPendingSyncOperation(operation, now)
    })

    if (!hasRetryableOperation) {
      applySyncOverviewFromPendingOperations(pendingSyncOperationsRef.current)
      return
    }

    pendingSyncRetryInFlightRef.current = true

    window.setTimeout(() => {
      void retryPendingSync()
        .catch(error => {
          const message = error instanceof Error ? error.message : String(error || 'Auto sync failed.')

          setSyncErrorMessage(message)
          setSyncOverviewState(SyncOverviewStates.Failed)
        })
        .finally(() => {
          pendingSyncRetryInFlightRef.current = false
        })
    }, 500)
  }

  const handleOnline = (): void => {
    void recoverShowcaseAfterLifecycleResume('online')
    runPendingSyncIfPossible()
  }

  const handleFocus = (): void => {
    runPendingSyncIfPossible()
  }

  const handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      runPendingSyncIfPossible()
    }
  }

  const handleLifecycle = (event: Event): void => {
    const detail = event instanceof CustomEvent
      ? event.detail as ShowcaseAppLifecycleDetail | null
      : null

    if (!detail || detail.phase !== 'foreground') return

    void cleanupShowcaseBusinessCache(storeId)
    void recoverShowcaseAfterLifecycleResume('foreground')
    runPendingSyncIfPossible()
  }

  window.addEventListener('online', handleOnline)
  window.addEventListener('focus', handleFocus)
  window.addEventListener(NDJC_SHOWCASE_APP_LIFECYCLE_EVENT, handleLifecycle)
  document.addEventListener('visibilitychange', handleVisibilityChange)

  const snapshot = readShowcaseAppLifecycleSnapshot()

  if (snapshot.lastPhase === 'app-start' || snapshot.lastPhase === 'background') {
    const recoveryKey = `${storeId}:${snapshot.lastPhase}`

    if (lastAppStartLifecycleRecoveryKeyRef.current !== recoveryKey) {
      lastAppStartLifecycleRecoveryKeyRef.current = recoveryKey
      void recoverShowcaseAfterLifecycleResume('app-start')
    }
  }

  runPendingSyncIfPossible()

  return () => {
    window.removeEventListener('online', handleOnline)
    window.removeEventListener('focus', handleFocus)
    window.removeEventListener(NDJC_SHOWCASE_APP_LIFECYCLE_EVENT, handleLifecycle)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
}

type ShowcasePushSubscriptionContext = {
  handlePushRouteRef: { current: ((route: PendingShowcasePushRoute) => Promise<void>) | null }
  pushLocationSearchConsumedRef: { current: boolean }
}

export function installShowcaseBootstrapPushRoutes(context: ShowcasePushSubscriptionContext): () => void {
  const {
    handlePushRouteRef,
    pushLocationSearchConsumedRef,
  } = context

  const uninstall = installShowcasePushRouter()
  const unsubscribe = subscribeShowcasePushRoute(route => {
    const viewModelRoute = showcasePushRouteToViewModelRoute(route)
    if (!viewModelRoute) return

    if (
      viewModelRoute.type === 'chat' &&
      viewModelRoute.conversationId &&
      shouldSuppressRuntimeChatPush(viewModelRoute.conversationId, {
        source: viewModelRoute.source
      })
    ) {
      consumeShowcasePushRoute(route)
      return
    }

    const pushHandler = handlePushRouteRef.current
    if (!pushHandler) return

    void pushHandler(viewModelRoute).then(() => {
      consumeShowcasePushRoute(route)
    })
  })

  if (!pushLocationSearchConsumedRef.current) {
    pushLocationSearchConsumedRef.current = true
    dispatchShowcasePushRouteFromLocationSearch()
  }

  return () => {
    unsubscribe()
    uninstall()
  }
}

function showcasePushRouteToViewModelRoute(route: ShowcasePushRoute): {
  type: 'chat' | 'announcement' | 'appointment'
  pushType?: string | null
  conversationId?: string | null
  announcementId?: string | null
  appointmentId?: string | null
  appointmentStatus?: string | null
  targetClientId?: string | null
  openAs?: string | null
  source?: string | null
} | null {
  const pushType = route.pushType.trim().toLowerCase()

  if (
    pushType === 'chat' ||
    pushType === 'message' ||
    pushType === 'chat_message'
  ) {
    return {
      type: 'chat',
      pushType,
      conversationId: route.conversationId,
      openAs: route.openAs,
      source: route.source
    }
  }

  if (pushType === 'announcement' || pushType === 'announcements') {
    return {
      type: 'announcement',
      pushType,
      announcementId: route.announcementId,
      openAs: route.openAs,
      source: route.source
    }
  }

  if (
    pushType === 'appointment' ||
    pushType === 'booking' ||
    pushType === 'bookings' ||
    pushType === 'appointment_created' ||
    pushType === 'appointment_status' ||
    pushType === 'appointment_cancelled'
  ) {
    return {
      type: 'appointment',
      pushType,
      appointmentId: route.appointmentId,
      appointmentStatus: route.appointmentStatus,
      targetClientId: route.targetClientId,
      openAs: route.openAs,
      source: route.source
    }
  }

  return null
}
