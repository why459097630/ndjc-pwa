'use client'

import { setMerchantPushAccess } from '../push/merchantPushAccess'

import { isMerchantLoggedIn as isMerchantLoggedInInStoreSession, setMerchantSessionFromAuthSession as setStoreMerchantSessionFromAuthSession, bindMerchantSessionToRepository } from '../auth/showcaseStoreSession'
import { setActiveConversationId as setRuntimeActiveConversationId, setChatVisible as setRuntimeChatVisible, shouldSuppressChatPush as shouldSuppressRuntimeChatPush } from '../chat/showcaseRuntimeState'
import { adminAppointmentStatusFilterForPushType, customerAppointmentStatusFilterForPush, sortedAppointmentsForStorage } from '../booking/showcaseBookingDomain'
import type {
  ShowcaseChatProductShare,
  ShowcaseChatAppointmentShare,
  ShowcaseRetryOp,
  ShowcaseScreenName,
  ShowcaseSyncOverviewState,
  ShowcaseStoreProfileDraft,
} from '../showcaseUiContract'
import { type ChatMode, DEFAULT_CUSTOMER_NAME } from '../chat/showcaseChatModels'
import {
  type AppointmentCloudQueryFilters,
  ndjcTrace,
  isBrowser,
  uploadImageProfileForBucket,
  compressImage,
  normalizeImageContentType,
  buildImageUploadFileName,
  buildImageVariantSpecs,
  buildImageVariantFileName,
  type ShowcaseImageVariantName,
  canUseLocalStorage,
  nowMillis,
  type DishCloudQueryFilters,
  type UploadedShowcaseImage,
  loadAppointmentsFromStorage,
  loadDishesFromIndexedDb,
  loadStoreProfileFromIndexedDb,
  loadPublishedAnnouncementsFromIndexedDb,
  loadAppointmentsFromIndexedDb,
  readChatDraft,
  loadPublishedAnnouncementsLocally,
  persistDishesLocally,
  persistStoreProfileLocally,
  persistPublishedAnnouncementsLocally,
  resolveDishImages,
  manualCategoryNamesToCloudCategories,
  cloudCategoriesToManualCategoryNames,
  storeProfileFromCachedProfile,
  storeProfileDraftFromProfile,
  ndjcTraceError,
  type DraftExtraContact,
  type DraftAnnouncement,
  type ShowcasePaginationRuntimeState,
} from './showcaseViewModelUtils'
import { runShowcaseLocalCacheMaintenance } from '../storage/showcaseLocalCacheMaintenance'
import {
  shouldAttemptPendingSyncOperation,
  type PendingSyncOperation,
  dishSyncOverviewState,
  selectRetryablePendingSyncOperations,
} from '../sync/showcaseSyncDomain'
import { type ShowcaseAppLifecycleDetail, NDJC_SHOWCASE_APP_LIFECYCLE_EVENT, readShowcaseAppLifecycleSnapshot } from '@/pwa/showcaseAppLifecycle'
import { installShowcasePushRouter, subscribeShowcasePushRoute, consumeShowcasePushRoute, dispatchShowcasePushRouteFromLocationSearch, type ShowcasePushRoute } from '../push/showcasePushRouter'
import { ShowcaseScreens, ShowcaseRetryOps, SyncOverviewStates } from '../ui-wiring/showcaseUiState'
import { cleanupShowcaseBusinessCache } from '../storage/showcaseBusinessIndexedDb'
import { useEffect, useRef, useState, type Dispatch, type SetStateAction, type RefObject } from 'react'
import { getNdjcPushRegistrationTokenForCurrentBrowser, type NdjcPushRegistrationTokenResult } from '@/pwa/webPushRegistration'
import {
  getOrCreatePwaDeviceInstallId,
  NDJC_PWA_DEVICE_INSTALL_ID_STORAGE_KEY,
  unregisterShowcaseMerchantPushDevices,
  upsertShowcasePushDevice
} from '../push/showcasePushRegistrationService'
import type {
  ChatThreadSummary,
  CloudAnnouncement,
  CloudAppointmentRequest,
  CloudCategory,
  CloudStoreServiceStatus,
  MerchantAuthSession,
  ShowcaseCloudRepository,
  ChatConversation,
  ChatMessage,
  CloudStorePwaProfile,
  CloudStoreProfile,
  CloudAppointmentSettings,
  MerchantStoreMembership,
} from '../showcaseCloudRepository'
import type { ShowcaseChatRepository } from '../chat/showcaseChatRepository'
import {
  type DemoDish,
  deriveCategories as deriveCategoriesFromModels,
  hasUnsyncedDishChanges,
  mergeUniqueById,
  loadDishesFromStorage,
  loadManualCategoriesFromStorage,
  loadStoreProfileFromStorage,
  saveManualCategoriesToStorage,
} from '../showcaseModels'
import { SHOWCASE_PAGE_SIZE } from "../showcaseCloudConfig"
import { type ShowcaseCatalogItem } from "@/contracts/showcase-ui/catalog"
import { type ShowcaseStoreProfile, type ExtraContact } from "@/contracts/showcase-ui/common"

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

export type ShowcaseCloudLifecycleContext = {
  isAdminLoggedIn: boolean
  sortedDishesForStorage: (items: ShowcaseCatalogItem[]) => ShowcaseCatalogItem[]
  sortedHomeDishesForDisplay: (items: ShowcaseCatalogItem[]) => ShowcaseCatalogItem[]
  mergeDishEntities: (itemsInput: ShowcaseCatalogItem[]) => void
  setHomeDishIds: Dispatch<SetStateAction<string[]>>
  dishIdsFromItems: (itemsInput: ShowcaseCatalogItem[]) => string[]
  setAdminItemIds: Dispatch<SetStateAction<string[]>>
  setDishes: Dispatch<SetStateAction<ShowcaseCatalogItem[]>>
  refreshFavoritesList: (sourceDishes?: ShowcaseCatalogItem[]) => void
  replaceDishPendingSyncOperations: (dishesInput: ShowcaseCatalogItem[]) => void
  setCategories: Dispatch<SetStateAction<CloudCategory[]>>
  shouldProtectStoreProfileDraftFromExternalHydration: () => boolean
  setStoreProfile: Dispatch<SetStateAction<ShowcaseStoreProfile | null>>
  setStoreProfileServices: Dispatch<SetStateAction<string[]>>
  setStoreProfileExtraContacts: Dispatch<SetStateAction<ExtraContact[]>>
  setStoreProfileCoverUrl: Dispatch<SetStateAction<string>>
  setStoreProfileLogoUrl: Dispatch<SetStateAction<string>>
  setStoreProfileDraft: Dispatch<SetStateAction<ShowcaseStoreProfileDraft | null>>
  setDraftStoreProfileCoverUrl: Dispatch<SetStateAction<string>>
  setDraftStoreProfileLogoUrl: Dispatch<SetStateAction<string>>
  setDraftStoreProfileDescription: Dispatch<SetStateAction<string>>
  setDraftBusinessStatus: Dispatch<SetStateAction<string>>
  setDraftStoreProfileServices: Dispatch<SetStateAction<string[]>>
  setDraftStoreProfileExtraContacts: Dispatch<SetStateAction<DraftExtraContact[]>>
  setAnnouncements: Dispatch<SetStateAction<CloudAnnouncement[]>>
  setAppointmentRequests: Dispatch<SetStateAction<CloudAppointmentRequest[]>>
  setStatusMessage: Dispatch<SetStateAction<string | null>>
  loadingSeqRef: RefObject<number>
  screen: ShowcaseScreenName
  merchantSession: MerchantAuthSession | null
  activeConversationId: string
  chatPollingEnabled: boolean
  chatEntryPollingEnabled: boolean
  storeId: string
  loadFromCloudRunningRef: RefObject<boolean>
  setIsLoading: Dispatch<SetStateAction<boolean>>
  setIsCloudLoading: Dispatch<SetStateAction<boolean>>
  setSyncOverviewState: Dispatch<SetStateAction<ShowcaseSyncOverviewState>>
  setSyncErrorMessage: Dispatch<SetStateAction<string | null>>
  setLastRetryOp: Dispatch<SetStateAction<ShowcaseRetryOp | null>>
  ensureValidMerchantSessionLoadedForCloud: () => Promise<MerchantAuthSession | null>
  merchantSessionEnsureFailureMessage: () => string
  repository: ShowcaseCloudRepository
  clientId: string
  isBrowserOfflineNow: () => boolean
  setStoreUnavailable: Dispatch<SetStateAction<boolean>>
  mergeRemoteAndLocal: (remoteItems: ShowcaseCatalogItem[], localItems: ShowcaseCatalogItem[]) => ShowcaseCatalogItem[]
  toPublishedAnnouncementEntity: (item: CloudAnnouncement) => CloudAnnouncement
  setCloudStatus: Dispatch<SetStateAction<CloudStoreServiceStatus | null>>
  setStorePwaProfileCloud: Dispatch<SetStateAction<CloudStorePwaProfile | null>>
  setIsWriteAllowed: Dispatch<SetStateAction<boolean>>
  selectedDishId: string | null
  getDishEntityById: (dishIdInput: string | null | undefined) => ShowcaseCatalogItem | null
  ensureDishEntityLoaded: (dishIdInput: string | null | undefined) => Promise<ShowcaseCatalogItem | null>
  setScreen: Dispatch<SetStateAction<ShowcaseScreenName>>
  setSelectedDishId: Dispatch<SetStateAction<string | null>>
  selectedCategory: string | null
  setSelectedCategory: Dispatch<SetStateAction<string | null>>
  applyCloudStoreProfile: (profile: CloudStoreProfile | null) => void
  parseJsonStringArray: (value: string | null | undefined) => string[]
  parseExtraContacts: (value: string | null | undefined) => ExtraContact[]
  applyCloudAppointmentSettings: (settingsInput: CloudAppointmentSettings | null) => void
  chatRepository: ShowcaseChatRepository
  fetchMerchantThreadsFromChatRepository: (traceId: string, limitInput?: number, offsetInput?: number) => Promise<ChatThreadSummary[]>
  setMerchantChatThreads: Dispatch<SetStateAction<ChatThreadSummary[]>>
  buildMerchantThreadsWithLocalMeta: (cloudThreads: ChatThreadSummary[]) => Promise<ChatThreadSummary[]>
  setMerchantChatListPagination: Dispatch<SetStateAction<ShowcasePaginationRuntimeState>>
  setMerchantBindings: Dispatch<SetStateAction<MerchantStoreMembership[]>>
  setActiveConversation: Dispatch<SetStateAction<ChatConversation | null>>
  setActiveConversationId: Dispatch<SetStateAction<string>>
  setChatDraft: Dispatch<SetStateAction<string>>
  setChatDraftImageUrls: Dispatch<SetStateAction<string[]>>
  setChatPendingProduct: Dispatch<SetStateAction<ShowcaseChatProductShare | null>>
  setChatPendingAppointment: Dispatch<SetStateAction<ShowcaseChatAppointmentShare | null>>
  setChatQuotedMessageId: Dispatch<SetStateAction<string | null>>
  loadChatMessagesFromRepository: (conversationIdInput: string) => Promise<ChatMessage[]>
  setChatMessages: Dispatch<SetStateAction<ChatMessage[]>>
  pendingSyncOperations: PendingSyncOperation[]
  setLastSyncAt: Dispatch<SetStateAction<number | null>>
  homeMainRefreshInFlightRef: RefObject<boolean>
  loadFromCloud: (reason?: ShowcaseRetryOp) => Promise<void>
  applySyncOverviewFromPendingOperations: (operations: PendingSyncOperation[]) => void
  showSnackbar: (message: string) => void
  merchantSessionEnsureSnackbarMessage: () => string
  markPendingSyncing: (id: string) => void
  removePendingSync: (id: string) => void
  uploadDishImageIfNeeded: (value: string | File | Blob) => Promise<UploadedShowcaseImage | null>
  retryMerchantCloudOperationAfterAuthRefresh: <T>(input: { errorInput: unknown; operation: () => Promise<T>; isSuccess: (value: T) => boolean; }) => Promise<{ status: "not_auth_error" | "handled_without_retry" | "retried_success" | "retried_failed"; value: T | null; }>
  removeDishIdFromList: (currentIds: string[], dishIdInput: string | null | undefined) => string[]
  dishesFromIds: (idsInput: string[]) => ShowcaseCatalogItem[]
  dishes: ShowcaseCatalogItem[]
  removeDishEntityById: (dishIdInput: string | null | undefined) => void
  setAdminSelectedDishIds: Dispatch<SetStateAction<string[]>>
  setEditDishId: Dispatch<SetStateAction<string | null>>
  setAppointmentSourceDishId: Dispatch<SetStateAction<string | null>>
  buildCloudStoreProfileFromDraft: () => CloudStoreProfile
  adminAnnouncementDraftItems: DraftAnnouncement[]
  currentAppointmentSettingsForCloud: (overrides?: Partial<CloudAppointmentSettings>) => CloudAppointmentSettings
  markPendingSyncFailed: (id: string, errorMessage: string) => void
  pendingSyncOperationsRef: RefObject<PendingSyncOperation[]>
}

function applyCachedFirstScreenData(context: ShowcaseCloudLifecycleContext, input: {
    localDishes: DemoDish[]
    localManualCategories: string[]
    localStoreProfile: ReturnType<typeof loadStoreProfileFromStorage>
    localAnnouncements: CloudAnnouncement[]
    localAppointments: CloudAppointmentRequest[]
  }): void {
  const {
    isAdminLoggedIn,
    sortedDishesForStorage,
    sortedHomeDishesForDisplay,
    mergeDishEntities,
    setHomeDishIds,
    dishIdsFromItems,
    setAdminItemIds,
    setDishes,
    refreshFavoritesList,
    replaceDishPendingSyncOperations,
    setCategories,
    shouldProtectStoreProfileDraftFromExternalHydration,
    setStoreProfile,
    setStoreProfileServices,
    setStoreProfileExtraContacts,
    setStoreProfileCoverUrl,
    setStoreProfileLogoUrl,
    setStoreProfileDraft,
    setDraftStoreProfileCoverUrl,
    setDraftStoreProfileLogoUrl,
    setDraftStoreProfileDescription,
    setDraftBusinessStatus,
    setDraftStoreProfileServices,
    setDraftStoreProfileExtraContacts,
    setAnnouncements,
    setAppointmentRequests,
    setStatusMessage,
  } = context

  const localHomeDishes = input.localDishes.filter(item => !item.isHidden)
  const effectiveLocalDishes = isAdminLoggedIn
    ? input.localDishes
    : localHomeDishes
  const effectiveCategoryNames = deriveCategoriesFromModels(
    effectiveLocalDishes,
    input.localManualCategories
  )

  if (input.localDishes.length) {
    const sortedLocalDishes = sortedDishesForStorage(input.localDishes)
    const sortedLocalHomeDishes = sortedHomeDishesForDisplay(localHomeDishes)
    const sortedEffectiveLocalDishes = sortedDishesForStorage(effectiveLocalDishes)

    mergeDishEntities(sortedLocalDishes)
    setHomeDishIds(dishIdsFromItems(sortedLocalHomeDishes))
    setAdminItemIds(dishIdsFromItems(sortedLocalDishes))
    setDishes(sortedEffectiveLocalDishes)
    refreshFavoritesList(sortedEffectiveLocalDishes)
    replaceDishPendingSyncOperations(sortedLocalDishes)
  }

  if (effectiveCategoryNames.length) {
    setCategories(manualCategoryNamesToCloudCategories(effectiveCategoryNames))
  }

  if (input.localStoreProfile) {
    const localProfileForUi = storeProfileFromCachedProfile(input.localStoreProfile)
    const shouldProtectDraft = shouldProtectStoreProfileDraftFromExternalHydration()

    setStoreProfile(localProfileForUi)
    setStoreProfileServices(input.localStoreProfile.services)
    setStoreProfileExtraContacts(input.localStoreProfile.extraContacts)
    setStoreProfileCoverUrl(input.localStoreProfile.coverUrl)
    setStoreProfileLogoUrl(input.localStoreProfile.logoUrl)

    if (!shouldProtectDraft) {
      setStoreProfileDraft(current => current || storeProfileDraftFromProfile(localProfileForUi))
      setDraftStoreProfileCoverUrl(input.localStoreProfile.coverUrl)
      setDraftStoreProfileLogoUrl(input.localStoreProfile.logoUrl)
      setDraftStoreProfileDescription(input.localStoreProfile.description)
      setDraftBusinessStatus(input.localStoreProfile.businessStatus)
      setDraftStoreProfileServices(input.localStoreProfile.services)
      setDraftStoreProfileExtraContacts(
        input.localStoreProfile.extraContacts.map((item, index) => ({
          id: `cached_extra_contact_${index + 1}`,
          name: item.name,
          value: item.value
        }))
      )
    }
  }

  if (input.localAnnouncements.length) {
    setAnnouncements(
      input.localAnnouncements
        .filter(item => item.status === 'published')
        .sort((left, right) => {
          return (right.updatedAt || right.createdAt || 0) - (left.updatedAt || left.createdAt || 0)
        })
    )
  }

  if (input.localAppointments.length) {
    setAppointmentRequests(input.localAppointments)
  }

  if (
    input.localDishes.length ||
    effectiveCategoryNames.length ||
    input.localStoreProfile ||
    input.localAnnouncements.length ||
    input.localAppointments.length
  ) {
    setStatusMessage('Loaded cached data. Refreshing cloud...')
  }
}

export async function runShowcaseLoadFromCloud(context: ShowcaseCloudLifecycleContext, reason: ShowcaseRetryOp = ShowcaseRetryOps.LoadFromCloud): Promise<void> {
  const {
    loadingSeqRef,
    screen,
    isAdminLoggedIn,
    merchantSession,
    activeConversationId,
    chatPollingEnabled,
    chatEntryPollingEnabled,
    storeId,
    loadFromCloudRunningRef,
    setIsLoading,
    setIsCloudLoading,
    setStatusMessage,
    setSyncOverviewState,
    setSyncErrorMessage,
    setLastRetryOp,
    ensureValidMerchantSessionLoadedForCloud,
    merchantSessionEnsureFailureMessage,
    repository,
    clientId,
    isBrowserOfflineNow,
    setStoreUnavailable,
    mergeRemoteAndLocal,
    toPublishedAnnouncementEntity,
    sortedDishesForStorage,
    setCloudStatus,
    setStorePwaProfileCloud,
    setIsWriteAllowed,
    setCategories,
    mergeDishEntities,
    setHomeDishIds,
    dishIdsFromItems,
    sortedHomeDishesForDisplay,
    setAdminItemIds,
    setDishes,
    refreshFavoritesList,
    replaceDishPendingSyncOperations,
    selectedDishId,
    getDishEntityById,
    ensureDishEntityLoaded,
    setScreen,
    setSelectedDishId,
    selectedCategory,
    setSelectedCategory,
    applyCloudStoreProfile,
    parseJsonStringArray,
    parseExtraContacts,
    setStoreProfile,
    setStoreProfileDraft,
    applyCloudAppointmentSettings,
    setAppointmentRequests,
    setAnnouncements,
    chatRepository,
    fetchMerchantThreadsFromChatRepository,
    setMerchantChatThreads,
    buildMerchantThreadsWithLocalMeta,
    setMerchantChatListPagination,
    setMerchantBindings,
    setActiveConversation,
    setActiveConversationId,
    setChatDraft,
    setChatDraftImageUrls,
    setChatPendingProduct,
    setChatPendingAppointment,
    setChatQuotedMessageId,
    loadChatMessagesFromRepository,
    setChatMessages,
    pendingSyncOperations,
    setLastSyncAt,
  } = context

  const seq = loadingSeqRef.current + 1
  loadingSeqRef.current = seq

  ndjcTrace('ENTER loadFromCloud', {
    seq,
    reason,
    screen,
    isAdminLoggedIn,
    hasMerchantSession: Boolean(merchantSession?.accessToken),
    activeConversationId,
    chatPollingEnabled,
    chatEntryPollingEnabled,
    storeId
  })

  if (loadFromCloudRunningRef.current) {
    ndjcTrace('REENTER loadFromCloud while previous load is still running', {
      seq,
      reason,
      screen,
      isAdminLoggedIn,
      activeConversationId
    })
  }

  loadFromCloudRunningRef.current = true

  setIsLoading(true)
  setIsCloudLoading(true)
  setStatusMessage('Loading from cloud...')
  setSyncOverviewState(SyncOverviewStates.Syncing)
  setSyncErrorMessage(null)
  setLastRetryOp(reason)

  try {
    const validSession = isAdminLoggedIn || isMerchantLoggedInInStoreSession()
      ? await ensureValidMerchantSessionLoadedForCloud()
      : merchantSession

    if ((isAdminLoggedIn || isMerchantLoggedInInStoreSession()) && !validSession) {
      setSyncOverviewState(SyncOverviewStates.Failed)
      setSyncErrorMessage(merchantSessionEnsureFailureMessage())
      return
    }

    setStoreMerchantSessionFromAuthSession(validSession)
    bindMerchantSessionToRepository(repository)

    const localDishes = loadDishesFromStorage(storeId)
    const localManualCategories = loadManualCategoriesFromStorage(storeId)
    const localStoreProfile = loadStoreProfileFromStorage(storeId)
    const localAnnouncements = loadPublishedAnnouncementsLocally(storeId)
    const localAppointments = loadAppointmentsFromStorage(storeId)

    applyCachedFirstScreenData(context, {
      localDishes,
      localManualCategories,
      localStoreProfile,
      localAnnouncements,
      localAppointments
    })

    const cloudLoadStartedAt = Date.now()

    const [
      serviceStatus,
      cloudCategories,
      cloudDishes,
      cloudStoreProfile,
      cloudStorePwaProfile,
      cloudAppointmentSettings,
      appointmentRequests,
      publishedAnnouncements
    ] = await Promise.all([
      repository.fetchStoreServiceStatus(storeId),
      repository.fetchCategories(storeId),
      repository.fetchDishesPaged({
        storeId,
        limit: isAdminLoggedIn ? SHOWCASE_PAGE_SIZE.adminItems : SHOWCASE_PAGE_SIZE.homeDishes,
        offset: 0
      }),
      repository.fetchStoreProfile(storeId),
      repository.fetchStorePwaProfile(storeId),
      repository.fetchAppointmentSettings(storeId),
      isAdminLoggedIn
        ? repository.fetchAppointmentRequestsForMerchant(storeId)
        : repository.fetchAppointmentRequestsForClient(storeId, clientId),
      repository.fetchAnnouncements({
        storeId,
        includeDrafts: false,
        limit: SHOWCASE_PAGE_SIZE.publicAnnouncements,
        offset: 0,
        throwOnError: true
      }).catch(() => null)
    ])

    if (loadingSeqRef.current !== seq) return

    const cloudManualCategories = cloudCategories
      .map(item => item.name.trim())
      .filter(Boolean)

    const publicCloudDishes = isAdminLoggedIn
      ? cloudDishes
      : cloudDishes.filter(item => !item.isHidden)

    const browserOffline = isBrowserOfflineNow()
    const cloudReadFailed = repository.lastReadFailureAt >= cloudLoadStartedAt
    const cloudUnavailable = browserOffline || cloudReadFailed
    const cloudServiceStatus = String(serviceStatus?.serviceStatus || '').trim().toLowerCase()
    const storeMissingInCloud = !cloudStorePwaProfile && !cloudUnavailable
    const storeDeletedInCloud = cloudServiceStatus === 'deleted'

    setStoreUnavailable(storeMissingInCloud || storeDeletedInCloud)

    const localVisibleDishes = localDishes.filter(item => isAdminLoggedIn || (!item.isHidden && !hasUnsyncedDishChanges(item)))

    const protectedLocalDishes = localDishes.filter(hasUnsyncedDishChanges)

    const shouldUseLocalDishCache = cloudUnavailable && !publicCloudDishes.length && localVisibleDishes.length > 0

    const effectiveDishes = shouldUseLocalDishCache
      ? localVisibleDishes
      : isAdminLoggedIn
        ? publicCloudDishes.length
          ? mergeRemoteAndLocal(publicCloudDishes, localDishes)
          : protectedLocalDishes
        : publicCloudDishes

    const effectiveManualCategories = cloudManualCategories.length
      ? cloudManualCategories
      : localManualCategories

    const effectiveAnnouncements = (publishedAnnouncements ?? localAnnouncements)
      .filter(item => item.status === 'published')
      .sort((left, right) => {
        return (right.updatedAt || right.createdAt || 0) - (left.updatedAt || left.createdAt || 0)
      })
      .map(toPublishedAnnouncementEntity)

    const sortedEffectiveDishes = sortedDishesForStorage(effectiveDishes)

    setCloudStatus(serviceStatus)
    setStorePwaProfileCloud(cloudStorePwaProfile)
    setIsWriteAllowed(serviceStatus ? serviceStatus.isWriteAllowed : await repository.isStoreWriteAllowed(storeId))
    setCategories(cloudCategories.length ? cloudCategories : manualCategoryNamesToCloudCategories(effectiveManualCategories))
    mergeDishEntities(sortedEffectiveDishes)
    setHomeDishIds(dishIdsFromItems(sortedHomeDishesForDisplay(sortedEffectiveDishes.filter(item => !item.isHidden))))
    setAdminItemIds(dishIdsFromItems(sortedEffectiveDishes))
    setDishes(sortedEffectiveDishes)
    refreshFavoritesList(sortedEffectiveDishes)
    replaceDishPendingSyncOperations(sortedEffectiveDishes)

    if (selectedDishId && screen === 'Detail') {
      const reboundSelectedDish = getDishEntityById(selectedDishId)

      if (!reboundSelectedDish) {
        void ensureDishEntityLoaded(selectedDishId).then(item => {
          if (!item && screen === 'Detail') {
            setScreen('Home')
            setSelectedDishId(null)
          }
        })
      }
    }

    const effectiveCategoryNames = cloudCategories.length
      ? cloudCategoriesToManualCategoryNames(cloudCategories)
      : effectiveManualCategories

    if (selectedCategory && !effectiveCategoryNames.includes(selectedCategory)) {
      setSelectedCategory(null)
    }

    if (cloudStoreProfile) {
      applyCloudStoreProfile(cloudStoreProfile)
      persistStoreProfileLocally(storeId, {
        title: cloudStoreProfile.title || 'Showcase Store',
        subtitle: cloudStoreProfile.subtitle || 'Browse items, book services, and contact the store.',
        description: cloudStoreProfile.description || '',
        services: parseJsonStringArray(cloudStoreProfile.servicesJson),
        address: cloudStoreProfile.address || '',
        hours: cloudStoreProfile.hours || '',
        mapUrl: cloudStoreProfile.mapUrl || '',
        extraContacts: parseExtraContacts(cloudStoreProfile.extraContactsJson).map(item => ({
          name: item.name,
          value: item.value
        })),
        coverUrl: cloudStoreProfile.coverUrl || '',
        logoUrl: cloudStoreProfile.logoUrl || '',
        businessStatus: cloudStoreProfile.businessStatus || ''
      })
    } else if (localStoreProfile) {
      const localProfileForUi = storeProfileFromCachedProfile(localStoreProfile)
      setStoreProfile(localProfileForUi)
      setStoreProfileDraft(current => current || storeProfileDraftFromProfile(localProfileForUi))
    } else {
      applyCloudStoreProfile(null)
    }

    applyCloudAppointmentSettings(cloudAppointmentSettings)
    setAppointmentRequests(appointmentRequests)
    setAnnouncements(effectiveAnnouncements)

    if (!cloudUnavailable || effectiveDishes.length) {
      persistDishesLocally(storeId, effectiveDishes)
    }

    if (effectiveManualCategories.length) {
      saveManualCategoriesToStorage(storeId, effectiveManualCategories)
    }

    if (effectiveAnnouncements.length) {
      persistPublishedAnnouncementsLocally(storeId, effectiveAnnouncements)
    }

    if (isAdminLoggedIn) {
      ndjcTrace('loadFromCloud admin branch start', {
        seq,
        storeId,
        authUserId: merchantSession?.authUserId || null
      })

      await chatRepository.syncMerchantThreadMetaFromCloud(
        storeId,
        `VM${Date.now()}_${storeId.slice(-4)}`
      )

      ndjcTrace('loadFromCloud admin chat meta synced', {
        seq,
        storeId
      })

      const threads = await fetchMerchantThreadsFromChatRepository(
        `VM${Date.now()}_${storeId.slice(-4)}`,
        SHOWCASE_PAGE_SIZE.chatThreads,
        0
      )
      setMerchantChatThreads(await buildMerchantThreadsWithLocalMeta(threads))
      setMerchantChatListPagination({
        nextOffset: threads.length,
        hasMore: threads.length >= SHOWCASE_PAGE_SIZE.chatThreads,
        isLoadingMore: false
      })

      ndjcTrace('loadFromCloud admin threads applied', {
        seq,
        threadsCount: threads.length
      })

      const bindings = await repository.fetchMerchantStoreMemberships(merchantSession?.authUserId || null)
      setMerchantBindings(bindings)

      ndjcTrace('loadFromCloud admin bindings applied', {
        seq,
        bindingsCount: bindings.length
      })
    } else {
      const conversation = await repository.findOrCreateChatConversation({
        storeId,
        clientId,
        customerName: DEFAULT_CUSTOMER_NAME,
        customerContact: ''
      })

      if (conversation) {
        setActiveConversation(conversation)
        setActiveConversationId(conversation.id)

        const draft = readChatDraft(storeId, conversation.id)
        if (draft) {
          setChatDraft(draft.draft)
          setChatDraftImageUrls(draft.draftImageUrls)
          setChatPendingProduct(draft.pendingProduct)
          setChatPendingAppointment(draft.pendingAppointment)
          setChatQuotedMessageId(draft.quotedMessageId)
        }

        const messages = await loadChatMessagesFromRepository(conversation.id)
        setChatMessages(messages)
      }
    }

    const nextSyncOverviewState = dishSyncOverviewState(effectiveDishes, pendingSyncOperations.length)

    setLastSyncAt(nowMillis())
    setSyncOverviewState(nextSyncOverviewState)
    setSyncErrorMessage(null)
    setStatusMessage(
      cloudUnavailable && effectiveDishes.length
        ? 'Cloud unavailable, loaded from local cache.'
        : publicCloudDishes.length
          ? 'Loaded from cloud.'
          : 'No data.'
    )
  } catch (error) {
    setStoreUnavailable(false)

    ndjcTraceError('ERROR loadFromCloud', error, {
      seq,
      reason,
      screen,
      isAdminLoggedIn,
      hasMerchantSession: Boolean(merchantSession?.accessToken),
      activeConversationId,
      storeId
    })

    if (loadingSeqRef.current !== seq) return

    const localDishes = loadDishesFromStorage(storeId)
    const localManualCategories = loadManualCategoriesFromStorage(storeId)
    const localStoreProfile = loadStoreProfileFromStorage(storeId)
    const localAnnouncements = loadPublishedAnnouncementsLocally(storeId)
    const message = error instanceof Error ? error.message : String(error || 'Cloud load failed.')

    const effectiveLocalDishes = localDishes.filter(item => isAdminLoggedIn || (!item.isHidden && !hasUnsyncedDishChanges(item)))

    mergeDishEntities(effectiveLocalDishes)

    setDishes(effectiveLocalDishes)
    refreshFavoritesList(effectiveLocalDishes)
    setCategories(manualCategoryNamesToCloudCategories(localManualCategories))
    replaceDishPendingSyncOperations(effectiveLocalDishes)

    const effectiveLocalCategoryNames = Array.from(
      new Set([
        ...localManualCategories,
        ...effectiveLocalDishes
          .map(item => item.category?.trim() || '')
          .filter(Boolean)
      ])
    )

    if (selectedCategory && !effectiveLocalCategoryNames.includes(selectedCategory)) {
      setSelectedCategory(null)
    }

    if (localStoreProfile) {
      const localProfileForUi = storeProfileFromCachedProfile(localStoreProfile)
      setStoreProfile(localProfileForUi)
      setStoreProfileDraft(current => current || storeProfileDraftFromProfile(localProfileForUi))
    }

    if (localAnnouncements.length) {
      setAnnouncements(localAnnouncements)
    }

    setSyncErrorMessage('Failed to load from cloud.')
    setSyncOverviewState(SyncOverviewStates.Failed)
    setStatusMessage(effectiveLocalDishes.length ? 'Cloud unavailable, loaded from local cache.' : message)
    setLastRetryOp(ShowcaseRetryOps.LoadFromCloud)
  } finally {
    ndjcTrace('EXIT loadFromCloud', {
      seq,
      reason,
      screen,
      isAdminLoggedIn,
      latestSeq: loadingSeqRef.current,
      isLatestSeq: loadingSeqRef.current === seq
    })

    if (loadingSeqRef.current === seq) {
      setIsLoading(false)
      setIsCloudLoading(false)
    }

    if (loadingSeqRef.current === seq) {
      loadFromCloudRunningRef.current = false
    }
  }
}

export async function runShowcaseRefreshHomeMainData(context: ShowcaseCloudLifecycleContext): Promise<void> {
  const {
    homeMainRefreshInFlightRef,
    screen,
    isAdminLoggedIn,
    merchantSession,
    storeId,
    ensureValidMerchantSessionLoadedForCloud,
    setSyncOverviewState,
    setSyncErrorMessage,
    merchantSessionEnsureFailureMessage,
    repository,
    isBrowserOfflineNow,
    setStoreUnavailable,
    mergeRemoteAndLocal,
    toPublishedAnnouncementEntity,
    sortedDishesForStorage,
    setCloudStatus,
    setStorePwaProfileCloud,
    setIsWriteAllowed,
    setCategories,
    mergeDishEntities,
    setHomeDishIds,
    dishIdsFromItems,
    sortedHomeDishesForDisplay,
    setAdminItemIds,
    setDishes,
    refreshFavoritesList,
    replaceDishPendingSyncOperations,
    selectedDishId,
    getDishEntityById,
    ensureDishEntityLoaded,
    setScreen,
    setSelectedDishId,
    selectedCategory,
    setSelectedCategory,
    applyCloudStoreProfile,
    parseJsonStringArray,
    parseExtraContacts,
    setStoreProfile,
    setStoreProfileDraft,
    applyCloudAppointmentSettings,
    setAnnouncements,
    pendingSyncOperations,
    setLastSyncAt,
    setStatusMessage,
    setLastRetryOp,
  } = context

  if (homeMainRefreshInFlightRef.current) return

  homeMainRefreshInFlightRef.current = true

  ndjcTrace('ENTER refreshHomeMainData', {
    screen,
    isAdminLoggedIn,
    hasMerchantSession: Boolean(merchantSession?.accessToken),
    storeId
  })

  try {
    const validSession = isAdminLoggedIn || isMerchantLoggedInInStoreSession()
      ? await ensureValidMerchantSessionLoadedForCloud()
      : merchantSession

    if ((isAdminLoggedIn || isMerchantLoggedInInStoreSession()) && !validSession) {
      setSyncOverviewState(SyncOverviewStates.Failed)
      setSyncErrorMessage(merchantSessionEnsureFailureMessage())
      return
    }

    setStoreMerchantSessionFromAuthSession(validSession)
    bindMerchantSessionToRepository(repository)

    const localDishes = loadDishesFromStorage(storeId)
    const localManualCategories = loadManualCategoriesFromStorage(storeId)
    const localStoreProfile = loadStoreProfileFromStorage(storeId)
    const localAnnouncements = loadPublishedAnnouncementsLocally(storeId)
    const localAppointments = loadAppointmentsFromStorage(storeId)

    applyCachedFirstScreenData(context, {
      localDishes,
      localManualCategories,
      localStoreProfile,
      localAnnouncements,
      localAppointments
    })

    const cloudLoadStartedAt = Date.now()

    const [
      serviceStatus,
      cloudCategories,
      cloudDishes,
      cloudStoreProfile,
      cloudStorePwaProfile,
      cloudAppointmentSettings,
      publishedAnnouncements
    ] = await Promise.all([
      repository.fetchStoreServiceStatus(storeId),
      repository.fetchCategories(storeId),
      repository.fetchDishesPaged({
        storeId,
        limit: isAdminLoggedIn ? SHOWCASE_PAGE_SIZE.adminItems : SHOWCASE_PAGE_SIZE.homeDishes,
        offset: 0
      }),
      repository.fetchStoreProfile(storeId),
      repository.fetchStorePwaProfile(storeId),
      repository.fetchAppointmentSettings(storeId),
      repository.fetchAnnouncements({
        storeId,
        includeDrafts: false,
        limit: SHOWCASE_PAGE_SIZE.publicAnnouncements,
        offset: 0,
        throwOnError: true
      }).catch(() => null)
    ])

    const cloudManualCategories = cloudCategories
      .map(item => item.name.trim())
      .filter(Boolean)

    const publicCloudDishes = isAdminLoggedIn
      ? cloudDishes
      : cloudDishes.filter(item => !item.isHidden)

    const browserOffline = isBrowserOfflineNow()
    const cloudReadFailed = repository.lastReadFailureAt >= cloudLoadStartedAt
    const cloudUnavailable = browserOffline || cloudReadFailed
    const cloudServiceStatus = String(serviceStatus?.serviceStatus || '').trim().toLowerCase()
    const storeMissingInCloud = !cloudStorePwaProfile && !cloudUnavailable
    const storeDeletedInCloud = cloudServiceStatus === 'deleted'

    setStoreUnavailable(storeMissingInCloud || storeDeletedInCloud)

    const localVisibleDishes = localDishes.filter(item => isAdminLoggedIn || (!item.isHidden && !hasUnsyncedDishChanges(item)))

    const protectedLocalDishes = localDishes.filter(hasUnsyncedDishChanges)

    const shouldUseLocalDishCache = cloudUnavailable && !publicCloudDishes.length && localVisibleDishes.length > 0

    const effectiveDishes = shouldUseLocalDishCache
      ? localVisibleDishes
      : isAdminLoggedIn
        ? publicCloudDishes.length
          ? mergeRemoteAndLocal(publicCloudDishes, localDishes)
          : protectedLocalDishes
        : publicCloudDishes

    const effectiveManualCategories = cloudManualCategories.length
      ? cloudManualCategories
      : localManualCategories

    const effectiveAnnouncements = (publishedAnnouncements ?? localAnnouncements)
      .filter(item => item.status === 'published')
      .sort((left, right) => {
        return (right.updatedAt || right.createdAt || 0) - (left.updatedAt || left.createdAt || 0)
      })
      .map(toPublishedAnnouncementEntity)

    const sortedEffectiveDishes = sortedDishesForStorage(effectiveDishes)

    setCloudStatus(serviceStatus)
    setStorePwaProfileCloud(cloudStorePwaProfile)
    setIsWriteAllowed(serviceStatus ? serviceStatus.isWriteAllowed : await repository.isStoreWriteAllowed(storeId))
    setCategories(cloudCategories.length ? cloudCategories : manualCategoryNamesToCloudCategories(effectiveManualCategories))
    mergeDishEntities(sortedEffectiveDishes)
    setHomeDishIds(dishIdsFromItems(sortedHomeDishesForDisplay(sortedEffectiveDishes.filter(item => !item.isHidden))))
    if (isAdminLoggedIn) {
      setAdminItemIds(dishIdsFromItems(sortedEffectiveDishes))
    }
    setDishes(sortedEffectiveDishes)
    refreshFavoritesList(sortedEffectiveDishes)
    replaceDishPendingSyncOperations(sortedEffectiveDishes)

    if (selectedDishId && screen === 'Detail') {
      const reboundSelectedDish = getDishEntityById(selectedDishId)

      if (!reboundSelectedDish) {
        void ensureDishEntityLoaded(selectedDishId).then(item => {
          if (!item && screen === 'Detail') {
            setScreen('Home')
            setSelectedDishId(null)
          }
        })
      }
    }

    const effectiveCategoryNames = cloudCategories.length
      ? cloudCategoriesToManualCategoryNames(cloudCategories)
      : effectiveManualCategories

    if (selectedCategory && !effectiveCategoryNames.includes(selectedCategory)) {
      setSelectedCategory(null)
    }

    if (cloudStoreProfile) {
      applyCloudStoreProfile(cloudStoreProfile)
      persistStoreProfileLocally(storeId, {
        title: cloudStoreProfile.title || 'Showcase Store',
        subtitle: cloudStoreProfile.subtitle || 'Browse items, book services, and contact the store.',
        description: cloudStoreProfile.description || '',
        services: parseJsonStringArray(cloudStoreProfile.servicesJson),
        address: cloudStoreProfile.address || '',
        hours: cloudStoreProfile.hours || '',
        mapUrl: cloudStoreProfile.mapUrl || '',
        extraContacts: parseExtraContacts(cloudStoreProfile.extraContactsJson).map(item => ({
          name: item.name,
          value: item.value
        })),
        coverUrl: cloudStoreProfile.coverUrl || '',
        logoUrl: cloudStoreProfile.logoUrl || '',
        businessStatus: cloudStoreProfile.businessStatus || ''
      })
    } else if (localStoreProfile) {
      const localProfileForUi = storeProfileFromCachedProfile(localStoreProfile)
      setStoreProfile(localProfileForUi)
      setStoreProfileDraft(current => current || storeProfileDraftFromProfile(localProfileForUi))
    } else {
      applyCloudStoreProfile(null)
    }

    applyCloudAppointmentSettings(cloudAppointmentSettings)
    setAnnouncements(effectiveAnnouncements)

    if (!cloudUnavailable || effectiveDishes.length) {
      persistDishesLocally(storeId, effectiveDishes)
    }

    if (effectiveManualCategories.length) {
      saveManualCategoriesToStorage(storeId, effectiveManualCategories)
    }

    if (effectiveAnnouncements.length) {
      persistPublishedAnnouncementsLocally(storeId, effectiveAnnouncements)
    }

    const nextSyncOverviewState = dishSyncOverviewState(effectiveDishes, pendingSyncOperations.length)

    setLastSyncAt(nowMillis())
    setSyncOverviewState(nextSyncOverviewState)
    setSyncErrorMessage(null)
    setStatusMessage(
      cloudUnavailable && effectiveDishes.length
        ? 'Cloud unavailable, loaded from local cache.'
        : publicCloudDishes.length
          ? 'Loaded from cloud.'
          : 'No data.'
    )
  } catch (error) {
    setStoreUnavailable(false)

    ndjcTraceError('ERROR refreshHomeMainData', error, {
      screen,
      isAdminLoggedIn,
      hasMerchantSession: Boolean(merchantSession?.accessToken),
      storeId
    })

    const localDishes = loadDishesFromStorage(storeId)
    const localManualCategories = loadManualCategoriesFromStorage(storeId)
    const localStoreProfile = loadStoreProfileFromStorage(storeId)
    const localAnnouncements = loadPublishedAnnouncementsLocally(storeId)
    const message = error instanceof Error ? error.message : String(error || 'Cloud load failed.')
    const effectiveLocalDishes = localDishes.filter(item => isAdminLoggedIn || (!item.isHidden && !hasUnsyncedDishChanges(item)))

    const sortedEffectiveLocalDishes = sortedDishesForStorage(effectiveLocalDishes)

    mergeDishEntities(sortedEffectiveLocalDishes)
    setHomeDishIds(dishIdsFromItems(sortedHomeDishesForDisplay(sortedEffectiveLocalDishes.filter(item => !item.isHidden))))

    if (isAdminLoggedIn) {
      setAdminItemIds(dishIdsFromItems(sortedEffectiveLocalDishes))
    }

    setDishes(sortedEffectiveLocalDishes)
    refreshFavoritesList(sortedEffectiveLocalDishes)
    setCategories(manualCategoryNamesToCloudCategories(localManualCategories))
    replaceDishPendingSyncOperations(sortedEffectiveLocalDishes)

    const effectiveLocalCategoryNames = Array.from(
      new Set([
        ...localManualCategories,
        ...effectiveLocalDishes
          .map(item => item.category?.trim() || '')
          .filter(Boolean)
      ])
    )

    if (selectedCategory && !effectiveLocalCategoryNames.includes(selectedCategory)) {
      setSelectedCategory(null)
    }

    if (localStoreProfile) {
      const localProfileForUi = storeProfileFromCachedProfile(localStoreProfile)
      setStoreProfile(localProfileForUi)
      setStoreProfileDraft(current => current || storeProfileDraftFromProfile(localProfileForUi))
    }

    if (localAnnouncements.length) {
      setAnnouncements(localAnnouncements)
    }

    setSyncErrorMessage('Failed to load home data from cloud.')
    setSyncOverviewState(SyncOverviewStates.Failed)
    setStatusMessage(effectiveLocalDishes.length ? 'Cloud unavailable, loaded from local cache.' : message)
    setLastRetryOp(ShowcaseRetryOps.LoadFromCloud)
  } finally {
    ndjcTrace('EXIT refreshHomeMainData', {
      screen,
      isAdminLoggedIn,
      storeId
    })

    homeMainRefreshInFlightRef.current = false
  }
}

export async function runShowcaseRetryPendingSync(context: ShowcaseCloudLifecycleContext): Promise<void> {
  const {
    pendingSyncOperations,
    loadFromCloud,
    applySyncOverviewFromPendingOperations,
    setSyncOverviewState,
    setSyncErrorMessage,
    ensureValidMerchantSessionLoadedForCloud,
    merchantSessionEnsureFailureMessage,
    showSnackbar,
    merchantSessionEnsureSnackbarMessage,
    repository,
    setLastRetryOp,
    markPendingSyncing,
    getDishEntityById,
    removePendingSync,
    uploadDishImageIfNeeded,
    storeId,
    retryMerchantCloudOperationAfterAuthRefresh,
    sortedDishesForStorage,
    mergeDishEntities,
    setDishes,
    refreshFavoritesList,
    setHomeDishIds,
    removeDishIdFromList,
    dishesFromIds,
    sortedHomeDishesForDisplay,
    dishIdsFromItems,
    setAdminItemIds,
    dishes,
    removeDishEntityById,
    setAdminSelectedDishIds,
    setSelectedDishId,
    setEditDishId,
    setAppointmentSourceDishId,
    buildCloudStoreProfileFromDraft,
    adminAnnouncementDraftItems,
    currentAppointmentSettingsForCloud,
    markPendingSyncFailed,
    pendingSyncOperationsRef,
    setLastSyncAt,
  } = context

  const now = nowMillis()
  const retryableOperations = selectRetryablePendingSyncOperations(pendingSyncOperations, now, nowMillis)

  if (!pendingSyncOperations.length) {
    await loadFromCloud(ShowcaseRetryOps.RetryPendingSync)
    return
  }

  if (!retryableOperations.length) {
    applySyncOverviewFromPendingOperations(pendingSyncOperations)
    return
  }

  if (isBrowser() && window.navigator.onLine === false) {
    setSyncOverviewState(SyncOverviewStates.HasPending)
    setSyncErrorMessage('You are offline. Pending changes will sync when the network is available.')
    return
  }

  const validSession = await ensureValidMerchantSessionLoadedForCloud()

  if (!validSession) {
    setSyncOverviewState(SyncOverviewStates.Failed)
    setSyncErrorMessage(merchantSessionEnsureFailureMessage())
    showSnackbar(merchantSessionEnsureSnackbarMessage())
    return
  }

  setStoreMerchantSessionFromAuthSession(validSession)
  bindMerchantSessionToRepository(repository)
  setSyncOverviewState(SyncOverviewStates.Syncing)
  setSyncErrorMessage(null)
  setLastRetryOp(ShowcaseRetryOps.RetryPendingSync)

  for (const op of retryableOperations) {
    markPendingSyncing(op.id)

    try {
      if (op.type === 'dish-upsert') {
        const dish = getDishEntityById(op.dishId)
        if (!dish) {
          removePendingSync(op.id)
          continue
        }

        const uploadedImages: UploadedShowcaseImage[] = []

        for (const rawUrl of resolveDishImages(dish)) {
          const uploadedImage = await uploadDishImageIfNeeded(rawUrl)

          if (!uploadedImage) {
            throw new Error('Pending image upload failed.')
          }

          uploadedImages.push(uploadedImage)
        }

        const uploadedImageUrls = uploadedImages
          .map(item => item.url.trim())
          .filter(Boolean)
          .filter((item, index, all) => all.indexOf(item) === index)

        const nextDish: DemoDish = {
          ...dish,
          imageUri: uploadedImageUrls[0] || dish.imageUri || null,
          imageUrls: uploadedImageUrls.length ? uploadedImageUrls : dish.imageUrls,
          imageVariants: dish.imageVariants ?? uploadedImages[0]?.variants ?? null,
          updatedAt: nowMillis(),
          syncState: 'Pending',
          dirty: true
        }

        let ok = await repository.upsertDishFromDemo(storeId, nextDish)

        if (!ok) {
          const detail = [
            repository.lastUpsertCode != null ? `code=${repository.lastUpsertCode}` : '',
            repository.lastUpsertBody ? `body=${repository.lastUpsertBody.slice(0, 300)}` : ''
          ].filter(Boolean).join(' ')

          const retry = await retryMerchantCloudOperationAfterAuthRefresh({
            errorInput: new Error(detail || 'Cloud save failed.'),
            operation: () => repository.upsertDishFromDemo(storeId, nextDish),
            isSuccess: value => value
          })

          if (retry.status === 'handled_without_retry') {
            setSyncOverviewState(SyncOverviewStates.Failed)
            setSyncErrorMessage(merchantSessionEnsureFailureMessage())
            return
          }

          if (retry.status === 'retried_success') {
            ok = true
          }
        }

        if (ok) {
          const syncedDish: DemoDish = {
            ...nextDish,
            syncState: 'Synced',
            dirty: false
          }

          const nextDishes = sortedDishesForStorage([
            syncedDish,
            ...loadDishesFromStorage(storeId).filter(item => item.id !== syncedDish.id)
          ])

          persistDishesLocally(storeId, nextDishes)
          mergeDishEntities(nextDishes)
          setDishes(nextDishes)
          refreshFavoritesList(nextDishes)
          setHomeDishIds(current => {
            if (syncedDish.isHidden) {
              return removeDishIdFromList(current, syncedDish.id)
            }

            const currentItems = dishesFromIds(current)
            const nextItems = sortedHomeDishesForDisplay(mergeUniqueById(currentItems, [syncedDish]).filter(item => !item.isHidden))

            return dishIdsFromItems(nextItems)
          })
          setAdminItemIds(current => {
            const currentItems = dishesFromIds(current)
            const nextItems = sortedDishesForStorage(mergeUniqueById(currentItems, [syncedDish]))

            return dishIdsFromItems(nextItems)
          })
          removePendingSync(op.id)
        }
      }

      if (op.type === 'dish-delete') {
        const dishId = String(op.dishId || '').trim()

        if (!dishId) {
          removePendingSync(op.id)
          continue
        }

        let ok = await repository.deleteDishById(storeId, dishId)

        if (!ok) {
          const retry = await retryMerchantCloudOperationAfterAuthRefresh({
            errorInput: new Error('Cloud delete failed.'),
            operation: () => repository.deleteDishById(storeId, dishId),
            isSuccess: value => value
          })

          if (retry.status === 'handled_without_retry') {
            setSyncOverviewState(SyncOverviewStates.Failed)
            setSyncErrorMessage(merchantSessionEnsureFailureMessage())
            return
          }

          if (retry.status === 'retried_success') {
            ok = true
          }
        }

        if (ok) {
          removePendingSync(op.id)

          const nextDishes = dishes.filter(item => item.id !== dishId)

          removeDishEntityById(dishId)
          setAdminItemIds(current => removeDishIdFromList(current, dishId))
          setHomeDishIds(current => removeDishIdFromList(current, dishId))
          setDishes(nextDishes)
          persistDishesLocally(storeId, nextDishes)
          refreshFavoritesList(nextDishes)

          setAdminSelectedDishIds(current => current.filter(id => id !== dishId))
          setSelectedDishId(current => current === dishId ? null : current)
          setEditDishId(current => current === dishId ? null : current)
          setAppointmentSourceDishId(current => current === dishId ? null : current)
        }
      }

      if (op.type === 'store-profile-upsert') {
        const payload = buildCloudStoreProfileFromDraft()
        let ok = await repository.upsertStoreProfile(payload)

        if (!ok) {
          const detail = [
            repository.lastUpsertCode != null ? `code=${repository.lastUpsertCode}` : '',
            repository.lastUpsertBody ? `body=${repository.lastUpsertBody.slice(0, 300)}` : ''
          ].filter(Boolean).join(' ')

          const retry = await retryMerchantCloudOperationAfterAuthRefresh({
            errorInput: new Error(detail || 'Cloud save failed.'),
            operation: () => repository.upsertStoreProfile(payload),
            isSuccess: value => value
          })

          if (retry.status === 'handled_without_retry') {
            setSyncOverviewState(SyncOverviewStates.Failed)
            setSyncErrorMessage(merchantSessionEnsureFailureMessage())
            return
          }

          if (retry.status === 'retried_success') {
            ok = true
          }
        }

        if (ok) {
          removePendingSync(op.id)
        }
      }

      if (op.type === 'announcement-upsert') {
        const draft = adminAnnouncementDraftItems.find(item => item.id === op.announcementId)
        if (!draft) {
          removePendingSync(op.id)
          continue
        }

        let saved = await repository.upsertAnnouncement({
          id: draft.id,
          storeId,
          coverUrl: draft.coverUrl,
          coverImageVariants: draft.coverImageVariants ?? null,
          body: draft.body,
          status: draft.status,
          updatedAt: draft.updatedAt || nowMillis(),
          viewCount: draft.viewCount
        })

        if (!saved) {
          const detail = [
            repository.lastAnnouncementUpsertCode != null ? `code=${repository.lastAnnouncementUpsertCode}` : '',
            repository.lastAnnouncementUpsertBody ? `body=${repository.lastAnnouncementUpsertBody.slice(0, 300)}` : ''
          ].filter(Boolean).join(' ')

          const retry = await retryMerchantCloudOperationAfterAuthRefresh({
            errorInput: new Error(detail || 'Cloud save failed.'),
            operation: () => repository.upsertAnnouncement({
              id: draft.id,
              storeId,
              coverUrl: draft.coverUrl,
              coverImageVariants: draft.coverImageVariants ?? null,
              body: draft.body,
              status: draft.status,
              updatedAt: draft.updatedAt || nowMillis(),
              viewCount: draft.viewCount
            }),
            isSuccess: value => Boolean(value)
          })

          if (retry.status === 'handled_without_retry') {
            setSyncOverviewState(SyncOverviewStates.Failed)
            setSyncErrorMessage(merchantSessionEnsureFailureMessage())
            return
          }

          if (retry.status === 'retried_success' && retry.value) {
            saved = retry.value
          }
        }

        if (saved) {
          removePendingSync(op.id)
        }
      }

      if (op.type === 'appointment-settings-upsert') {
        const payload = currentAppointmentSettingsForCloud()
        let ok = await repository.upsertAppointmentSettings(payload)

        if (!ok) {
          const detail = [
            repository.lastUpsertCode != null ? `code=${repository.lastUpsertCode}` : '',
            repository.lastUpsertBody ? `body=${repository.lastUpsertBody.slice(0, 300)}` : ''
          ].filter(Boolean).join(' ')

          const retry = await retryMerchantCloudOperationAfterAuthRefresh({
            errorInput: new Error(detail || 'Appointment settings save failed.'),
            operation: () => repository.upsertAppointmentSettings(payload),
            isSuccess: value => value
          })

          if (retry.status === 'handled_without_retry') {
            markPendingSyncFailed(op.id, merchantSessionEnsureFailureMessage())
            setSyncOverviewState(SyncOverviewStates.Failed)
            setSyncErrorMessage(merchantSessionEnsureFailureMessage())
            return
          }

          if (retry.status === 'retried_success') {
            ok = true
          }
        }

        if (ok) {
          removePendingSync(op.id)
        }
      }

      const stillPending = pendingSyncOperationsRef.current.some(item => item.id === op.id)

      if (stillPending) {
        throw new Error('Pending sync operation did not complete.')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Retry sync failed.')

      markPendingSyncFailed(op.id, message)
      setSyncErrorMessage(message)
      setSyncOverviewState(SyncOverviewStates.Failed)
      return
    }
  }

  setLastSyncAt(nowMillis())

  const remainingOperations = pendingSyncOperationsRef.current

  if (remainingOperations.length) {
    applySyncOverviewFromPendingOperations(remainingOperations)
    return
  }

  setSyncOverviewState(SyncOverviewStates.Idle)
  await loadFromCloud(ShowcaseRetryOps.RetryPendingSync)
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
  backFromAdminEmployeeManager: () => void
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
    backFromAdminEmployeeManager,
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

  if (screen === ShowcaseScreens.AdminEmployeeManager) {
    backFromAdminEmployeeManager()
    return true
  }

  if (screen === ShowcaseScreens.AdminCloudRenewal || screen === ShowcaseScreens.AdminPaymentSettings || screen === ShowcaseScreens.AdminBookingSettings || screen === ShowcaseScreens.AdminAppointmentManager) {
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
  onAnnouncementPushArrived: (announcementIdInput: string, isCurrent?: () => boolean) => Promise<void>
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
    await onAnnouncementPushArrived(routeInput.announcementId || '', () => isCurrentPushRouteTask(pushRouteSeq))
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
    pushType === 'appointment_reminder' ||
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

type ShowcasePushRegistrationInput = {
  storeId: string
  clientId: string
  screen: ShowcaseScreenName
  repository: ShowcaseCloudRepository
  merchantSession: MerchantAuthSession | null
  isAdminLoggedIn: boolean
  activeConversationId: string
  activeConversationIdRef: { current: string }
  currentChatRole: () => 'merchant' | 'user'
}

export function useShowcasePushRegistration(input: ShowcasePushRegistrationInput) {
  const {
    storeId,
    clientId,
    screen,
    repository,
    merchantSession,
    isAdminLoggedIn,
    activeConversationId,
    activeConversationIdRef,
    currentChatRole
  } = input

  const [, setPushToken] = useState<string | null>(null)
  const merchantPushRegistrationKeyRef = useRef('')
  const chatClientPushRegistrationKeyRef = useRef('')
  const appointmentClientPushRegistrationKeyRef = useRef('')
  const pushRegistrationThrottleAtRef = useRef<Record<string, number>>({})

  async function awaitWebPushRegistrationToken(): Promise<NdjcPushRegistrationTokenResult | null> {
    if (!isBrowser()) return null

    try {
      const registrationToken = await getNdjcPushRegistrationTokenForCurrentBrowser()

      if (!registrationToken) {
        setPushToken(null)
        return null
      }

      window.localStorage.setItem('ndjc_showcase_push_token', registrationToken.token)
      setPushToken(registrationToken.token)
      return registrationToken
    } catch (error) {
      console.warn('[NDJC_PUSH] Failed to get Web Push registration token.', error)
      setPushToken(null)
      return null
    }
  }

  async function ensurePushRegistration(options?: {
    audience?:
      | 'chat_merchant'
      | 'chat_client'
      | 'announcement_subscriber'
      | 'appointment_client'
      | 'appointment_merchant'
    conversationId?: string | null
  }): Promise<boolean> {
    const registrationToken = await awaitWebPushRegistrationToken()
    if (!registrationToken) return false

    const audience = options?.audience || (
      isAdminLoggedIn
        ? 'chat_merchant'
        : activeConversationId
          ? 'chat_client'
          : 'announcement_subscriber'
    )

    const explicitConversationId = String(options?.conversationId || '').trim()

    const registrationConversationId =
      audience === 'chat_client'
        ? explicitConversationId || activeConversationId
        : audience === 'chat_merchant'
          ? '__merchant__'
          : audience === 'appointment_merchant'
            ? '__appointment_merchant__'
            : audience === 'appointment_client'
              ? '__appointment_client__'
              : '__announcement__'

    const registrationClientId =
      audience === 'chat_merchant' || audience === 'appointment_merchant'
        ? null
        : clientId

    const registrationMerchantId =
      audience === 'chat_merchant' || audience === 'appointment_merchant'
        ? merchantSession?.authUserId || null
        : null

    const deviceInstallId = getOrCreatePwaDeviceInstallId()

    const registered = await upsertShowcasePushDevice(repository, registrationToken, {
      storeId,
      audience,
      conversationId: registrationConversationId,
      clientId: registrationClientId,
      merchantId: registrationMerchantId,
      deviceInstallId
    })

    if (!registered) {
      console.warn('[NDJC_PUSH] Push device registration failed.', {
        storeId,
        audience,
        conversationId: registrationConversationId,
        clientId: registrationClientId,
        merchantId: registrationMerchantId,
        deviceInstallId,
        code: repository.lastUpsertCode,
        body: repository.lastUpsertBody
      })
    }

    return registered
  }

  function shouldThrottlePushRegistration(
    registrationKey: string,
    reason: string
  ): boolean {
    const throttleMs = 5 * 60 * 1000
    const now = Date.now()
    const lastRegisteredAt = pushRegistrationThrottleAtRef.current[registrationKey] || 0
    const elapsedMs = lastRegisteredAt > 0 ? now - lastRegisteredAt : Number.POSITIVE_INFINITY

    if (elapsedMs < throttleMs) {
      console.log('[NDJC_PUSH] Skip recent push registration.', {
        reason,
        registrationKey,
        elapsedMs,
        throttleMs
      })
      return true
    }

    pushRegistrationThrottleAtRef.current[registrationKey] = now
    return false
  }

  function clearPushRegistrationThrottle(registrationKey: string): void {
    delete pushRegistrationThrottleAtRef.current[registrationKey]
  }

  async function registerChatClientPushDevice(
    conversationIdInput: string | null | undefined,
    reason: string,
    force = false
  ): Promise<void> {
    if (!isBrowser()) return
    if (isAdminLoggedIn) return
    if (currentChatRole() === 'merchant') return

    const conversationId = String(conversationIdInput || '').trim()
    if (!conversationId) return

    const key = [
      storeId,
      'chat_client',
      clientId,
      conversationId
    ].join(':')

    if (!force && chatClientPushRegistrationKeyRef.current === key) {
      console.log('[NDJC_PUSH] Skip duplicate chat client push registration.', {
        reason,
        storeId,
        clientId,
        conversationId
      })
      return
    }

    if (!force && shouldThrottlePushRegistration(key, reason)) {
      return
    }

    chatClientPushRegistrationKeyRef.current = key

    console.log('[NDJC_PUSH] Register chat client push device start.', {
      reason,
      storeId,
      clientId,
      conversationId,
      screen
    })

    const registered = await ensurePushRegistration({
      audience: 'chat_client',
      conversationId
    })

    console.log('[NDJC_PUSH] Register chat client push device result.', {
      reason,
      registered,
      storeId,
      clientId,
      conversationId,
      deviceInstallId: canUseLocalStorage()
        ? window.localStorage.getItem(NDJC_PWA_DEVICE_INSTALL_ID_STORAGE_KEY)
        : null,
      code: repository.lastUpsertCode,
      body: repository.lastUpsertBody
    })

    if (!registered) {
      chatClientPushRegistrationKeyRef.current = ''
      clearPushRegistrationThrottle(key)
    }
  }

  async function registerAppointmentClientPushDevice(
    reason: string,
    force = false
  ): Promise<void> {
    if (!isBrowser()) return
    if (isAdminLoggedIn) return
    if (currentChatRole() === 'merchant') return

    const key = [
      storeId,
      'appointment_client',
      clientId
    ].join(':')

    if (!force && appointmentClientPushRegistrationKeyRef.current === key) {
      console.log('[NDJC_PUSH] Skip duplicate appointment client push registration.', {
        reason,
        storeId,
        clientId
      })
      return
    }

    if (!force && shouldThrottlePushRegistration(key, reason)) {
      return
    }

    appointmentClientPushRegistrationKeyRef.current = key

    console.log('[NDJC_PUSH] Register appointment client push device start.', {
      reason,
      storeId,
      clientId,
      conversationId: '__appointment_client__',
      screen
    })

    const registered = await ensurePushRegistration({
      audience: 'appointment_client',
      conversationId: '__appointment_client__'
    })

    console.log('[NDJC_PUSH] Register appointment client push device result.', {
      reason,
      registered,
      storeId,
      clientId,
      conversationId: '__appointment_client__',
      deviceInstallId: canUseLocalStorage()
        ? window.localStorage.getItem(NDJC_PWA_DEVICE_INSTALL_ID_STORAGE_KEY)
        : null,
      code: repository.lastUpsertCode,
      body: repository.lastUpsertBody
    })

    if (!registered) {
      appointmentClientPushRegistrationKeyRef.current = ''
      clearPushRegistrationThrottle(key)
    }
  }

  async function registerMerchantPushDevice(reason: string, force = false): Promise<void> {
    if (!isBrowser()) return

    const hasMerchantSession = Boolean(merchantSession?.accessToken)
    const hasMerchantRuntimeSession = isMerchantLoggedInInStoreSession()

    if (!hasMerchantSession && !hasMerchantRuntimeSession && !isAdminLoggedIn) {
      console.warn('[NDJC_PUSH] Skip merchant push registration because merchant is not logged in.', {
        reason,
        storeId,
        screen,
        isAdminLoggedIn,
        hasMerchantSession,
        hasMerchantRuntimeSession
      })
      return
    }

    if (isAdminLoggedIn && merchantSession?.accessToken) {
      await setMerchantPushAccess(storeId, 'initialize')
    }

    const merchantKey = [
      storeId,
      'chat_merchant',
      merchantSession?.authUserId || merchantSession?.loginName || 'merchant'
    ].join(':')

    if (!force && merchantPushRegistrationKeyRef.current === merchantKey) {
      console.log('[NDJC_PUSH] Skip duplicate merchant push registration.', {
        reason,
        storeId,
        merchantKey
      })
      return
    }

    if (!force && shouldThrottlePushRegistration(merchantKey, reason)) {
      return
    }

    merchantPushRegistrationKeyRef.current = merchantKey

    console.log('[NDJC_PUSH] Register merchant push device start.', {
      reason,
      storeId,
      screen,
      isAdminLoggedIn,
      hasMerchantSession,
      hasMerchantRuntimeSession,
      authUserId: merchantSession?.authUserId || null,
      loginName: merchantSession?.loginName || null
    })

    const chatRegistered = await ensurePushRegistration({ audience: 'chat_merchant' })
    const appointmentRegistered = await ensurePushRegistration({ audience: 'appointment_merchant' })
    const registered = chatRegistered || appointmentRegistered

    console.log('[NDJC_PUSH] Register merchant push device result.', {
      reason,
      registered,
      chatRegistered,
      appointmentRegistered,
      storeId,
      deviceInstallId: canUseLocalStorage()
        ? window.localStorage.getItem(NDJC_PWA_DEVICE_INSTALL_ID_STORAGE_KEY)
        : null,
      code: repository.lastUpsertCode,
      body: repository.lastUpsertBody
    })

    if (!registered) {
      merchantPushRegistrationKeyRef.current = ''
      clearPushRegistrationThrottle(merchantKey)
    }
  }

  async function unregisterMerchantPushDevice(reason: string): Promise<void> {
    if (!isBrowser()) return

    const deviceInstallId = getOrCreatePwaDeviceInstallId()

    console.log('[NDJC_PUSH] Unregister merchant push device start.', {
      reason,
      storeId,
      deviceInstallId,
      audience: 'chat_merchant',
      conversationId: '__merchant__'
    })

    const unregistered = await unregisterShowcaseMerchantPushDevices(repository, {
      storeId,
      deviceInstallId
    })

    const merchantKeyPrefix = [
      storeId,
      'chat_merchant'
    ].join(':')

    merchantPushRegistrationKeyRef.current = ''

    Object.keys(pushRegistrationThrottleAtRef.current).forEach(key => {
      if (key.startsWith(merchantKeyPrefix)) {
        clearPushRegistrationThrottle(key)
      }
    })

    console.log('[NDJC_PUSH] Unregister merchant push device result.', {
      reason,
      unregistered,
      storeId,
      deviceInstallId,
      code: repository.lastUpsertCode,
      body: repository.lastUpsertBody
    })
  }

  useEffect(() => {
    if (!isAdminLoggedIn || !merchantSession?.accessToken) return

    void registerMerchantPushDevice('merchant-login-effect')
  }, [
    isAdminLoggedIn,
    merchantSession?.accessToken,
    merchantSession?.authUserId,
    merchantSession?.loginName,
    storeId
  ])

  useEffect(() => {
    if (!isBrowser()) return
    if (!isAdminLoggedIn || !merchantSession?.accessToken) return

    const adminScreens: ShowcaseScreenName[] = [
      ShowcaseScreens.Admin,
      ShowcaseScreens.AdminAppointmentManager,
      ShowcaseScreens.AdminBookingSettings,
      ShowcaseScreens.AdminPaymentSettings,
      ShowcaseScreens.AdminCloudRenewal,
      ShowcaseScreens.AdminEmployeeManager,
      ShowcaseScreens.AdminAnnouncementEdit,
      ShowcaseScreens.AdminItems,
      ShowcaseScreens.AdminCategories,
      ShowcaseScreens.MerchantChatList,
      ShowcaseScreens.StoreProfile,
      ShowcaseScreens.ChangePassword
    ]

    if (!adminScreens.includes(screen)) return

    void registerMerchantPushDevice('merchant-admin-screen', true)

    const handleWindowFocus = (): void => {
      void registerMerchantPushDevice('merchant-window-focus', true)
    }

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') {
        void registerMerchantPushDevice('merchant-document-visible', true)
      }
    }

    window.addEventListener('focus', handleWindowFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.removeEventListener('focus', handleWindowFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [
    screen,
    isAdminLoggedIn,
    merchantSession?.accessToken,
    merchantSession?.authUserId,
    merchantSession?.loginName,
    storeId
  ])

  useEffect(() => {
    if (!isBrowser()) return
    if (isAdminLoggedIn) return
    if (currentChatRole() === 'merchant') return

    const conversationId = String(activeConversationId || activeConversationIdRef.current || '').trim()
    if (!conversationId) return

    const isClientChatScreen =
      screen === ShowcaseScreens.Chat ||
      screen === ShowcaseScreens.ChatMedia ||
      screen === ShowcaseScreens.ChatSearchResults

    if (!isClientChatScreen) return

    void registerChatClientPushDevice(conversationId, 'client-chat-screen')

    const handleWindowFocus = (): void => {
      void registerChatClientPushDevice(conversationId, 'client-chat-window-focus', true)
    }

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') {
        void registerChatClientPushDevice(conversationId, 'client-chat-document-visible', true)
      }
    }

    window.addEventListener('focus', handleWindowFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.removeEventListener('focus', handleWindowFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [
    screen,
    isAdminLoggedIn,
    activeConversationId,
    clientId,
    storeId
  ])

  useEffect(() => {
    if (!isBrowser()) return
    if (isAdminLoggedIn) return
    if (currentChatRole() === 'merchant') return
    if (screen !== ShowcaseScreens.CustomerBookings) return

    void registerAppointmentClientPushDevice('customer-bookings-screen')

    const handleWindowFocus = (): void => {
      void registerAppointmentClientPushDevice('customer-bookings-window-focus', true)
    }

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') {
        void registerAppointmentClientPushDevice('customer-bookings-document-visible', true)
      }
    }

    window.addEventListener('focus', handleWindowFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.removeEventListener('focus', handleWindowFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [
    screen,
    isAdminLoggedIn,
    clientId,
    storeId
  ])

  return {
    registerChatClientPushDevice,
    registerAppointmentClientPushDevice,
    registerMerchantPushDevice,
    unregisterMerchantPushDevice
  }
}

type ShowcaseCloudImageUploadInput = {
  bucket: 'dish' | 'store' | 'announcement'
  pathPrefix: string
  file: File | Blob
  fileName?: string | null
  contentType?: string | null
}

type ShowcaseCloudImageUploadContext = Pick<ShowcaseCloudLifecycleContext,
  | 'storeId'
  | 'repository'
  | 'ensureValidMerchantSessionLoadedForCloud'
  | 'merchantSessionEnsureSnackbarMessage'
  | 'showSnackbar'
  | 'retryMerchantCloudOperationAfterAuthRefresh'
> & {
  guardOfflineWriteOperation: () => boolean
}

export async function runShowcaseCloudImageUploadWithVariants(
  context: ShowcaseCloudImageUploadContext,
  input: ShowcaseCloudImageUploadInput
): Promise<UploadedShowcaseImage | null> {
  const {
    storeId,
    repository,
    guardOfflineWriteOperation,
    ensureValidMerchantSessionLoadedForCloud,
    merchantSessionEnsureSnackbarMessage,
    showSnackbar,
    retryMerchantCloudOperationAfterAuthRefresh
  } = context

  async function pickAndUploadImage(input: {
    bucket: 'dish' | 'store' | 'announcement'
    pathPrefix: string
    file: File | Blob
    fileName?: string | null
    contentType?: string | null
  }): Promise<string | null> {
    if (guardOfflineWriteOperation()) {
      return null
    }

    const validSession = await ensureValidMerchantSessionLoadedForCloud()

    if (!validSession) {
      showSnackbar(merchantSessionEnsureSnackbarMessage())
      return null
    }

    setStoreMerchantSessionFromAuthSession(validSession)
    bindMerchantSessionToRepository(repository)

    const profile = uploadImageProfileForBucket(input.bucket, input.pathPrefix)
    const compressed = await compressImage(input.file, profile.maxLongEdge, profile.jpegQuality)
    const contentType = normalizeImageContentType(compressed.type || input.contentType || input.file.type || 'image/jpeg')
    const fileName = buildImageUploadFileName(input.fileName, contentType)

    const payload = {
      storeId,
      pathPrefix: input.pathPrefix,
      fileName,
      contentType,
      bytes: compressed
    }

    const upload = async (): Promise<string | null> => {
      if (input.bucket === 'dish') {
        return repository.uploadDishImageBytes(payload)
      }

      if (input.bucket === 'store') {
        return repository.uploadStoreImageBytes(payload)
      }

      if (input.bucket === 'announcement') {
        return repository.uploadAnnouncementImageBytes(payload)
      }

      return null
    }

    const buildUploadErrorDetail = (): string => {
      if (input.bucket === 'dish') {
        return [
          repository.lastDishImageUploadCode != null ? `code=${repository.lastDishImageUploadCode}` : '',
          repository.lastDishImageUploadBody ? `body=${repository.lastDishImageUploadBody.slice(0, 300)}` : ''
        ].filter(Boolean).join(' ')
      }

      if (input.bucket === 'store') {
        return [
          repository.lastStoreImageUploadCode != null ? `code=${repository.lastStoreImageUploadCode}` : '',
          repository.lastStoreImageUploadBody ? `body=${repository.lastStoreImageUploadBody.slice(0, 300)}` : ''
        ].filter(Boolean).join(' ')
      }

      if (input.bucket === 'announcement') {
        return [
          repository.lastAnnouncementUpsertCode != null ? `code=${repository.lastAnnouncementUpsertCode}` : '',
          repository.lastAnnouncementUpsertBody ? `body=${repository.lastAnnouncementUpsertBody.slice(0, 300)}` : ''
        ].filter(Boolean).join(' ')
      }

      return ''
    }

    const uploadedUrl = await upload()

    if (uploadedUrl) {
      return uploadedUrl
    }

    const detail = buildUploadErrorDetail()
    const retry = await retryMerchantCloudOperationAfterAuthRefresh({
      errorInput: new Error(detail || 'Image upload failed.'),
      operation: upload,
      isSuccess: value => Boolean(value)
    })

    if (retry.status === 'retried_success' && retry.value) {
      return retry.value
    }

    return null
  }

  async function pickAndUploadImageWithVariants(input: ShowcaseCloudImageUploadInput): Promise<UploadedShowcaseImage | null> {
    const specs = buildImageVariantSpecs(input.bucket, input.pathPrefix)
    const uploaded: Record<ShowcaseImageVariantName, string | null> = {
      original: null,
      large: null,
      medium: null,
      thumb: null,
      blur: null
    }

    const fileName = input.bucket === 'announcement'
      ? buildImageUploadFileName(null, 'image/jpeg') : input.fileName
    const discardUnpublished = async (): Promise<void> => {
      const urls = Array.from(new Set(Object.values(uploaded).filter((url): url is string => Boolean(url))))
      if (input.bucket === 'dish') {
        await Promise.allSettled(urls.map(url => repository.deleteDishImageByUrl(storeId, url)))
      } else if (input.bucket === 'announcement') {
        await Promise.allSettled(urls.map(url => repository.deleteUnpublishedAnnouncementUpload(storeId, url)))
      }
    }
    try {
      for (const spec of specs) {
        const compressed = await compressImage(input.file, spec.maxLongEdge, spec.jpegQuality)
        const uploadedUrl = await pickAndUploadImage({
          bucket: input.bucket,
          pathPrefix: input.pathPrefix,
          file: compressed,
          fileName: buildImageVariantFileName(fileName, spec.name),
          contentType: 'image/jpeg'
        })

        if (uploadedUrl) {
          uploaded[spec.name] = uploadedUrl
        }
      }

    } catch (error) {
      await discardUnpublished()
      throw error
    }

    const mainUrl = uploaded.large || uploaded.original || uploaded.medium || uploaded.thumb

    if (!mainUrl) {
      await discardUnpublished()
      return null
    }

    return {
      url: mainUrl,
      variants: {
        originalUrl: uploaded.original || mainUrl,
        largeUrl: uploaded.large || mainUrl,
        mediumUrl: uploaded.medium || mainUrl,
        thumbUrl: uploaded.thumb || mainUrl,
        blurDataUrl: uploaded.blur
      }
    }
  }

  return pickAndUploadImageWithVariants(input)
}

type ShowcaseBusinessCacheHydrationContext = Pick<ShowcaseCloudLifecycleContext,
  | 'isAdminLoggedIn'
  | 'storeId'
  | 'sortedDishesForStorage'
  | 'sortedHomeDishesForDisplay'
  | 'mergeDishEntities'
  | 'setDishes'
  | 'refreshFavoritesList'
  | 'setHomeDishIds'
  | 'dishIdsFromItems'
  | 'setAdminItemIds'
  | 'setCategories'
  | 'setStoreProfile'
  | 'setStoreProfileServices'
  | 'setStoreProfileExtraContacts'
  | 'setStoreProfileCoverUrl'
  | 'setStoreProfileLogoUrl'
  | 'setStoreProfileDraft'
  | 'setDraftStoreProfileServices'
  | 'setDraftStoreProfileExtraContacts'
  | 'setDraftStoreProfileCoverUrl'
  | 'setDraftStoreProfileLogoUrl'
  | 'setDraftStoreProfileDescription'
  | 'setDraftBusinessStatus'
  | 'setAnnouncements'
  | 'setAppointmentRequests'
> & {
  previewMode: boolean | undefined
  isEditingStoreProfile: boolean
  setAnnouncementsEntryDotVisible: Dispatch<SetStateAction<boolean>>
  computeAnnouncementsEntryDot: (items: CloudAnnouncement[]) => boolean
  hydrateAppointmentLinkedDishesFromRequests: (requests: CloudAppointmentRequest[]) => Promise<void>
}

export function useShowcaseBusinessCacheHydration(context: ShowcaseBusinessCacheHydrationContext): void {
  const {
    previewMode,
    isAdminLoggedIn,
    isEditingStoreProfile,
    storeId,
    sortedDishesForStorage,
    sortedHomeDishesForDisplay,
    mergeDishEntities,
    setDishes,
    refreshFavoritesList,
    setHomeDishIds,
    dishIdsFromItems,
    setAdminItemIds,
    setCategories,
    setStoreProfile,
    setStoreProfileServices,
    setStoreProfileExtraContacts,
    setStoreProfileCoverUrl,
    setStoreProfileLogoUrl,
    setStoreProfileDraft,
    setDraftStoreProfileServices,
    setDraftStoreProfileExtraContacts,
    setDraftStoreProfileCoverUrl,
    setDraftStoreProfileLogoUrl,
    setDraftStoreProfileDescription,
    setDraftBusinessStatus,
    setAnnouncements,
    setAnnouncementsEntryDotVisible,
    computeAnnouncementsEntryDot,
    setAppointmentRequests,
    hydrateAppointmentLinkedDishesFromRequests,
  } = context

  useEffect(() => {
    if (previewMode === false) return

    let cancelled = false

    async function hydrateBusinessCacheFromIndexedDb(): Promise<void> {
      await cleanupShowcaseBusinessCache(storeId)

      const [
        cachedDishes,
        cachedProfile,
        cachedAnnouncements,
        cachedAppointments
      ] = await Promise.all([
        loadDishesFromIndexedDb(storeId),
        loadStoreProfileFromIndexedDb(storeId),
        loadPublishedAnnouncementsFromIndexedDb(storeId),
        loadAppointmentsFromIndexedDb(storeId)
      ])

      if (cancelled) return

      if (cachedDishes.length) {
        const effectiveDishes = cachedDishes.filter(item => isAdminLoggedIn || (!item.isHidden && !hasUnsyncedDishChanges(item)))
        const manualCategories = loadManualCategoriesFromStorage(storeId)
        const categoryNames = deriveCategoriesFromModels(effectiveDishes, manualCategories)

        const sortedEffectiveDishes = sortedDishesForStorage(effectiveDishes)
        const sortedCachedDishes = sortedDishesForStorage(cachedDishes)

        mergeDishEntities(sortedEffectiveDishes)
        setDishes(sortedEffectiveDishes)
        refreshFavoritesList(sortedEffectiveDishes)
        setHomeDishIds(dishIdsFromItems(sortedHomeDishesForDisplay(sortedEffectiveDishes.filter(item => !item.isHidden))))
        setAdminItemIds(dishIdsFromItems(sortedCachedDishes))
        setCategories(current => current.some(category => !category.id.startsWith('local-category-'))
          ? current
          : manualCategoryNamesToCloudCategories(categoryNames))
      }

      if (cachedProfile) {
        const profileForUi = storeProfileFromCachedProfile(cachedProfile)

        setStoreProfile(profileForUi)
        setStoreProfileServices(cachedProfile.services)
        setStoreProfileExtraContacts(cachedProfile.extraContacts.map((item, index) => ({
          id: `indexed_extra_contact_${index + 1}`,
          name: item.name,
          value: item.value
        })))
        setStoreProfileCoverUrl(cachedProfile.coverUrl || '')
        setStoreProfileLogoUrl(cachedProfile.logoUrl || '')

        if (!isEditingStoreProfile) {
          setStoreProfileDraft(storeProfileDraftFromProfile(profileForUi))
          setDraftStoreProfileServices(cachedProfile.services)
          setDraftStoreProfileExtraContacts(cachedProfile.extraContacts.map((item, index) => ({
            id: `indexed_draft_extra_contact_${index + 1}`,
            name: item.name,
            value: item.value
          })))
          setDraftStoreProfileCoverUrl(cachedProfile.coverUrl || '')
          setDraftStoreProfileLogoUrl(cachedProfile.logoUrl || '')
          setDraftStoreProfileDescription(cachedProfile.description || '')
          setDraftBusinessStatus(cachedProfile.businessStatus || '')
        }
      }

      if (cachedAnnouncements.length) {
        const published = cachedAnnouncements
          .filter(item => item.status === 'published')
          .sort((left, right) => {
            return (right.updatedAt || right.createdAt || 0) - (left.updatedAt || left.createdAt || 0)
          })

        setAnnouncements(published)
        setAnnouncementsEntryDotVisible(computeAnnouncementsEntryDot(published))
      }

      if (cachedAppointments.length) {
        const sortedAppointments = sortedAppointmentsForStorage(cachedAppointments)

        setAppointmentRequests(sortedAppointments)
        void hydrateAppointmentLinkedDishesFromRequests(sortedAppointments)
      }
    }

    void hydrateBusinessCacheFromIndexedDb()

    return () => {
      cancelled = true
    }
  }, [
    previewMode,
    isAdminLoggedIn,
    isEditingStoreProfile,
    storeId
  ])
}
