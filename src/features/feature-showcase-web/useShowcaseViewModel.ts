'use client'

import { SHOWCASE_CACHE_WRITE_FAILED } from './storage/showcaseCacheDiagnostics'
import { useBootDiagnosticsPreference } from '@/pwa/showcaseBootDiagnosticsPreference'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useShowcaseScreenHistory } from './useShowcaseScreenHistory'
import { buildCatalogFirstPagePaginationState } from './catalog/showcaseCatalogDomain'
import { installShowcaseVisiblePolling } from './view-model/showcaseStartupTasks'
import { employeeScheduleFieldErrors } from './employees/showcaseEmployeeScheduleDomain'
import { dishEditFingerprint, EMPTY_DISH_EDIT_FINGERPRINT } from './catalog/showcaseDishEditFingerprint'
import { useCloudRenewal } from './view-model/useCloudRenewal'
import { useShowcaseMerchantBookingEditor } from './view-model/useShowcaseMerchantBookingEditor'
import { useCloudServiceStatusDisplay } from './view-model/useCloudServiceStatusDisplay'
import { useShowcaseChatImageAccess } from './chat/useShowcaseChatImageAccess'
import { useShowcaseAnnouncementImageAccess, resolveAnnouncementCardImages } from './view-model/useShowcaseAnnouncementImageAccess'
import { catalogImageFieldUrls, resolveCatalogImageFields, useShowcaseCatalogImageAccess } from './view-model/useShowcaseCatalogImageAccess'
import { getDishTitle, mergeUniqueById, loadDishesFromStorage, loadManualCategoriesFromStorage, loadStoreProfileFromStorage, saveManualCategoriesToStorage, type DemoDish } from './showcaseModels';
import { createShowcaseCloudRepository, type ChatMessage, type ChatThreadSummary, type CloudStoreServiceStatus, type CloudAppointmentRequest, type CloudAnnouncement, type ShowcaseCloudRepository } from './showcaseCloudRepository';
import {
  SHOWCASE_PAGE_SIZE
} from './showcaseCloudConfig'
import { formatSyncNoticeLabel } from './sync/showcaseSyncDomain';
import { ShowcaseBookingDateCache } from './booking/showcaseBookingDateCache'
import { addCalendarDays, buildCalendarEntries } from './booking/showcaseBookingCalendarDomain'
import { ShowcaseReadCache, showcaseReadKey } from './view-model/showcaseReadCache'
import { clearCustomerBookingSnapshots } from './view-model/showcaseCustomerBookingCache'
import type { ShowcasePagedRead } from './view-model/showcasePagedRead'
import type { BookingCalendarData } from '../../contracts/showcase-ui/calendar'
import type { BookingCalendarRange } from '../../contracts/showcase-ui/calendar'
import {
  bindMerchantSessionToRepository,
  isMerchantLoggedIn as isMerchantLoggedInInStoreSession,
  setCurrentStoreId,
  setMerchantSessionFromAuthSession as setStoreMerchantSessionFromAuthSession,
} from './auth/showcaseStoreSession'
import { createShowcaseCloudRepositoryConfig } from './showcaseCloudConfig'
import {
  formatShowcaseDateAndTimeParts,
  parseShowcaseDateInput
} from './showcaseDateTime'
import {
  markConversationRecentlySeen as markRuntimeConversationRecentlySeen,
  setActiveConversationId as setRuntimeActiveConversationId,
  setChatVisible as setRuntimeChatVisible
} from './chat/showcaseRuntimeState'
import {
  applyPendingAppointmentForChat,
  applyPendingProductForChat,
  buildProductSharePayloadForClipboard,
  clearJumpOnExit,
  closeFind as closeFindInDomain,
  exitSelection as exitSelectionInDomain,
  onFindQueryChange as onFindQueryChangeInDomain,
  resolveChatQuotePreviewForSend
} from './chat/showcaseChatDomain'
import {
  chatThreadSummaryToUi,
  mergeMerchantThreadSummariesByConversationId,
} from './chat/showcaseChatListDomain'
import {
  buildChatProductShareFromDish,
  chatEntityToCloudMessage as chatEntityToCloudMessageInDomain
} from './chat/showcaseChatMessageDomain'
import {
  buildChatSearchResultFromEntity as buildChatSearchResultFromEntityInDomain
} from './chat/showcaseChatSearchDomain'
import {
  DEFAULT_CUSTOMER_NAME,
  extractClientIdFromConversationId,
  type ChatSearchResult,
  type ChatMediaItem
} from './chat/showcaseChatModels'
import {
  createShowcaseChatCloudRepository
} from './chat/showcaseChatCloudRepository'
import {
  createShowcaseChatRepository,
  type ChatMessageEntity,
  type ShowcaseChatRepository
} from './chat/showcaseChatRepository'
import type {
  ShowcaseChatUiStateDomain
} from './chat/showcaseChatModels'
import {
  ShowcaseRetryOps,
  ShowcaseScreens,
  SyncOverviewStates,
  createDefaultShowcaseChatUiState,
  createDefaultShowcaseUiState
} from './ui-wiring/showcaseUiState'
import {
  createShowcaseUiWiring,
  type ShowcaseUiWiring
} from './showcaseUiWiring'
import type {
  ShowcaseAdminActions,
  ShowcaseAdminUiState,
  ShowcaseAnnouncementCard,
  ShowcaseAppointment,
  ShowcaseAppointmentCard,
  ShowcaseBottomNavigationActions,
  ShowcaseChatAppointmentShare,
  ShowcaseChatProductShare,
  ShowcaseFavoriteCard,
  ShowcaseOfflineStatusUi,
  ShowcaseRetryOp,
  ShowcaseScreen,
  ShowcaseScreenName,
  ShowcaseStoreProfileDraft,
  ShowcaseStoreUnavailableUiState,
  ShowcaseUiModel,
  ShowcaseUiState,
  SyncOverviewState
} from './showcaseUiContract'

import {
  pageStateForUi,
  savePreviewImage,
  type UseShowcaseViewModelInput,
  type UploadedShowcaseImage,
  SHOWCASE_PUBLISHED_ANNOUNCEMENTS_KEY,
  isBrowser,
  postChatVisibilityToServiceWorker,
  nowMillis,
  createUuidLikeId,
  createId,
  normalizeStoreId,
  normalizeNullableText,
  normalizeNumber,
  readJson,
  writeJson,
  loadAppointmentsFromStorage as loadScopedAppointments,
  appointmentStatusAlertKey,
  isCustomerBookingAlertStatus,
  loadSeenAppointmentStatusAlertKeys,
  saveSeenAppointmentStatusAlertKeys,
  writeChatDraft,
  loadViewedAnnouncementIdsLocally,
  saveViewedAnnouncementIdsLocally,
  loadCountedAnnouncementClickIdsLocally,
  saveCountedAnnouncementClickIdsLocally,
  loadPublishedAnnouncementsLocally,
  persistDishesLocally,
  persistStoreProfileLocally,
  persistAppointmentsLocally as persistScopedAppointments,
  persistPublishedAnnouncementsLocally,
  pruneAnnouncementMarksWhenCompletePageLoaded,
  pruneBookingSeenWhenCompletePageLoaded,
  persistItemEditorDraftLocally,
  persistAdminAnnouncementEditorDraftLocally,
  clearAdminAnnouncementEditorDraftLocally,
  rememberLocalTempImage,
  isLocalImageUri,
  isAppOwnedLocalFileUri,
  clearEditDraftLocalImages,
  clearAdminAnnouncementDraftLocalImages,
  clearStoreProfileDraftLocalImages,
  deleteAppOwnedLocalFileUri,
  deletePendingChatCameraFile,
  prepareChatCameraCapture,
  validateShowcaseImageUploadFile,
  createRemoteOnlyImageVariants,
  writePersistedStoreProfileDraft,
  formatDateTimeText,
  normalizeSortMode,
  resolveDishImages,
  resolveDishImage,
  clampIndex,
  parseHomePriceDraft,
  manualCategoryNamesToCloudCategories,
  cloudCategoriesToManualCategoryNames,
  mergeCloudAndDishCategoryNames,
  appointmentsStatusFromCloud,
  appointmentsStatusToCloud,
  canCustomerCancelAppointmentStatus,
  appointmentCloudStatusFilterFromUi,
  appointmentCloudCancelledByFilterFromUi,
  appointmentCloudCancelledByNotFilterFromUi,
  appointmentCloudServiceFilterFromUi,
  appointmentCloudDateFiltersFromUi,
  storeProfileFromCloud,
  storeProfileFromCachedProfile,
  storeProfileDraftFromProfile,
  cloudStatusToUi,
  categoryOptionsFromDishes,
  allTagsFromDishes,
  dishFilterRowsToTags,
  dishFilterRowsToCategoryNames,
  appointmentLocalDateKey,
  customerAppointmentDateOptions,
  customerAppointmentTimeOptionsForDate,
  decorateCloudHomeResults,
  toShowcaseHomeDish,
  ndjcTrace,
  ndjcTraceError
} from './view-model/showcaseViewModelUtils'
import { createShowcaseStoreProfileActions } from './view-model/useShowcaseStoreProfileActions'
import { createShowcaseCatalogActions } from './view-model/useShowcaseCatalogActions'
import { createShowcaseBookingActions } from './view-model/useShowcaseBookingActions'
import { useShowcaseBookingDeposit } from './view-model/useShowcaseBookingDeposit'
import { useShowcaseBookingSettingsEditor } from './view-model/useShowcaseBookingSettingsEditor'
import { useShowcaseDepositConfiguration } from './view-model/useShowcaseDepositConfiguration'
import { useShowcaseStripeAccountSettings } from './view-model/useShowcaseStripeAccountSettings'
import { useShowcasePaypalAccountSettings } from './view-model/useShowcasePaypalAccountSettings'
import { stripeAccountStatusScope } from './storage/showcaseStripeAccountStatusCache'
import { useShowcaseInitialListLoading } from './view-model/useShowcaseInitialListLoading'
import { defaultServiceDepositDraft, serviceDepositInput, serviceDepositPreview, type ServiceDepositDraft } from './catalog/showcaseServiceDepositDomain'
import { formatDepositAmount } from '@/contracts/showcase-ui/bookingPayments'
import {
  activeDishForAppointment,
  appointmentProductFromDish,
  appointmentToCard,
  buildPendingAppointmentFromCard,
  defaultAppointmentSettings,
  encodeAppointmentPriceSnapshotFromDish,
  hydrateChatAppointmentImageFromDish,
  hydrateChatAppointmentShareFromCard,
  pendingAppointmentCount,
  sortedAppointmentsForStorage
} from './booking/showcaseBookingDomain'
import { createShowcaseAnnouncementActions } from './view-model/useShowcaseAnnouncementActions'
import { createShowcaseChatActionObjects, type ShowcaseThreadPagedRead, type ShowcaseChatSearchPagedRead } from './view-model/useShowcaseChatActions'
import { useShowcaseChatVisibilityEffects } from './view-model/useShowcaseChatState'
import {
  catalogItemsFromIds,
  dishIdsFromItems as catalogDishIdsFromItems,
  getAdminEditableCatalogItemById,
  mergeRemoteAndLocal as mergeCatalogRemoteAndLocal,
  removeCatalogEntityById,
  removeDishIdFromList as removeCatalogDishIdFromList,
  sortedDishesForStorage as sortCatalogDishesForStorage,
  sortedHomeDishesForDisplay as sortCatalogHomeDishesForDisplay
} from './catalog/showcaseCatalogDomain'
import {
  buildFavoriteCards,
  buildFavoriteRows,
  categoriesFromFavoriteRows,
  missingFavoriteIds
} from './favorites/showcaseFavoritesDomain'
import { useShowcaseMerchantBookingToday } from './view-model/useShowcaseMerchantBookingToday'
import { useShowcaseDeviceBookingTimeZone } from './view-model/useShowcaseDeviceBookingTimeZone'
import { runShowcaseCloudImageUploadWithVariants, type ShowcaseCloudLifecycleContext, runShowcaseLoadFromCloud, runShowcaseRefreshHomeMainData, runShowcaseRetryPendingSync } from './view-model/useShowcaseBootstrapModule'
import { useShowcasePushRegistration, handleShowcaseBackInBootstrap, consumePendingPushRouteAfterAuthRestoreInBootstrap, handleShowcasePushRouteInBootstrap, installShowcaseBootstrapStartup, installShowcaseBootstrapRecovery, installShowcaseBootstrapPushRoutes, type PendingShowcasePushRoute, recoverShowcaseAfterLifecycleResume as recoverShowcaseAfterLifecycleResumeInBootstrap, useShowcaseBootstrapModule, useShowcaseBusinessCacheHydration } from './view-model/useShowcaseBootstrapModule'
import { buildShowcaseLoginUiState, buildShowcaseChangePasswordUiState, useShowcaseAuthState } from './view-model/useShowcaseAuthState'
import { buildShowcaseHomeUiState, buildShowcaseDetailUiState, buildShowcaseFavoritesUiState, buildShowcaseEditDishUiState, useShowcaseCatalogState } from './view-model/useShowcaseCatalogState'
import { buildShowcaseStoreProfileUiState, useShowcaseStoreProfileState } from './view-model/useShowcaseStoreProfileState'
import { buildShowcaseAppointmentsUiState, buildShowcaseCustomerBookingsUiState, buildShowcaseAdminAppointmentsUiState, useShowcaseBookingState } from './view-model/useShowcaseBookingState'
import { buildShowcaseAnnouncementsUiState, buildShowcaseAnnouncementEditUiState, useShowcaseAnnouncementState } from './view-model/useShowcaseAnnouncementState'
import { buildShowcaseChatDomainState, buildShowcaseChatUiMessages, buildShowcaseChatUiState, useShowcaseChatState } from './view-model/useShowcaseChatState'
import { useShowcaseSyncState } from './view-model/useShowcaseSyncState'

export type { ShowcaseScreenName } from './showcaseUiContract'
export type { UseShowcaseViewModelInput } from './view-model/showcaseViewModelUtils'

function adminUnreadMessageCountStorageKey(storeId: string): string {
  return `ndjc_showcase_admin_unread_message_count_${normalizeStoreId(storeId)}`
}

function loadAdminUnreadMessageCountLocally(storeId: string): number {
  const value = readJson<number>(adminUnreadMessageCountStorageKey(storeId), 0)

  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

function saveAdminUnreadMessageCountLocally(storeId: string, count: number): void {
  const safeCount = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0

  writeJson(adminUnreadMessageCountStorageKey(storeId), safeCount)
}

export function useShowcaseViewModel(input: UseShowcaseViewModelInput = {}): ShowcaseUiModel {
  const storeId = normalizeStoreId(input.storeId)
  const bootDiagnostics = useBootDiagnosticsPreference(storeId)
  const assemblyAppName = normalizeNullableText(input.appName)
  const assemblyMerchantEmail = normalizeNullableText(input.merchantEmail)
  const assemblyPrivacyUrl = normalizeNullableText(input.privacyUrl)
  setCurrentStoreId(storeId)

  const repositoryRef = useRef<ShowcaseCloudRepository | null>(null)

  if (!repositoryRef.current) {
    repositoryRef.current = input.repository || createShowcaseCloudRepository(
      createShowcaseCloudRepositoryConfig(storeId)
    )
  }

  const repository = repositoryRef.current

  const chatRepositoryRef = useRef<ShowcaseChatRepository | null>(null)

  if (!chatRepositoryRef.current) {
    chatRepositoryRef.current = createShowcaseChatRepository({
      cloud: repository,
      chatCloud: createShowcaseChatCloudRepository({
        logTag: 'ChatTrace'
      }),
      storagePrefix: `ndjc_showcase_chat_repository_${storeId}`,
      chatCloudEnabled: true,
      chatRelayEnabled: false
    })
  }

  const chatRepository = chatRepositoryRef.current
  const clientId = input.guestClientId || ''
  const initialClientIdRef = useRef<string>(clientId)
  initialClientIdRef.current = clientId
  const defaultUiState = useMemo(() => createDefaultShowcaseUiState(), [])
  const defaultChatUiState = useMemo(() => createDefaultShowcaseChatUiState(), [])

  const [screen, setScreen] = useState<ShowcaseScreenName>(input.initialScreen || defaultUiState.screen)
  const backNavigationRef = useRef<((fallback: string) => void) | null>(null)
  function setScreenBack(fallback: ShowcaseScreenName): void {
    if (backNavigationRef.current) backNavigationRef.current(fallback)
    else setScreen(fallback)
  }
  const [bookingDetailsItem, setBookingDetailsItem] = useState<ShowcaseAppointmentCard | null>(null)
  const [previousScreen, setPreviousScreen] = useState<ShowcaseScreenName>(defaultUiState.screen)
  const [editDishPendingExitTarget, setEditDishPendingExitTarget] = useState<'back' | 'home' | null>(null)
  const [storeProfilePendingExitTarget, setStoreProfilePendingExitTarget] = useState<'back' | 'home' | null>(null)
  const [adminAnnouncementPendingExitTarget, setAdminAnnouncementPendingExitTarget] = useState<'back' | 'home' | null>(null)
  const [isHydrated, setIsHydrated] = useState(false)

  const {
    buildShowcaseAuthUiActions,
    merchantSession,
    merchantBindings,
    setMerchantBindings,
    isAdminLoggedIn,
    isAdminLoggedInRef,
    adminUsernameDraft,
    adminPasswordDraft,
    loginUsernameDraft,
    loginPasswordDraft,
    loginRememberMeDraft,
    recoveryMode, recoveryConfirm, recoveryNotice,
    loginError,
    setLoginError,
    isLoginLoading,
    changePasswordCurrentDraft,
    setChangePasswordCurrentDraft,
    changePasswordNewDraft,
    setChangePasswordNewDraft,
    changePasswordConfirmDraft,
    setChangePasswordConfirmDraft,
    changePasswordError,
    setChangePasswordError,
    changePasswordSuccess,
    setChangePasswordSuccess,
    isChangingPassword,
    setIsChangingPassword,
    merchantAuthRestoredRef,
    prepareLoginScreen,
    adminLogout,
    loadAdminCredentials,
    saveAdminCredentialsFromDraft,
    setAdminCredentials,
    ensureValidMerchantSessionLoadedForCloud,
    merchantSessionEnsureFailureMessage,
    merchantSessionEnsureSnackbarMessage,
    handleMerchantAuthExpiredIfNeeded,
    retryMerchantCloudOperationAfterAuthRefresh,
    onAdminPasswordDraftChange,
    onAdminUsernameDraftChange,
    canLogin,
    syncAuthSnapshotRefs,
    bindCurrentMerchantSession,
    subscribeToMerchantAuthState,
    observeMerchantResume
  } = useShowcaseAuthState<PendingShowcasePushRoute>({
    storeId,
    repository,
    clearMerchantChatCache: () => chatRepository.clearMerchantChatCache(storeId, clientId),
    defaultUiState,
    screen,
    setScreen,
    setPreviousScreen,
    setStatusMessage: message => setStatusMessage(message),
    setSyncErrorMessage: message => setSyncErrorMessage(message),
    setSyncOverviewState: state => setSyncOverviewState(state),
    showSnackbar,
    guardOfflineWriteOperation,
    registerMerchantPushDevice: (reason, force) => registerMerchantPushDevice(reason, force),
    unregisterMerchantPushDevice: reason => unregisterMerchantPushDevice(reason),
    getPendingPushRoute: () => pendingPushRouteRef.current,
    setPendingShowcasePushRoute,
    handlePushRoute,
    consumePendingPushRouteAfterAuthRestore
  })
  const renderCountRef = useRef(0)
  const currentScreenRef = useRef<ShowcaseScreenName>(screen)
  const chatScrollPositionRef = useRef<{
    conversationId: string
    position: import('@/contracts/showcase-ui').ShowcaseChatScrollPosition
    restore: boolean
  } | null>(null)
  renderCountRef.current += 1

  if (renderCountRef.current % 50 === 0) {
    ndjcTrace('VM_RENDER_COUNT', {
      count: renderCountRef.current,
      screen,
      previousScreen,
      isHydrated,
      isAdminLoggedIn,
      hasMerchantSession: Boolean(merchantSession?.accessToken),
      merchantBindingsCount: merchantBindings.length,
      storeId
    })
  }

  const appointmentCacheScope = isAdminLoggedIn
    ? (merchantSession?.authUserId ? 'merchant:' + merchantSession.authUserId : null)
    : (clientId ? 'client:' + clientId : null)
  const loadAppointmentsFromStorage = (id: string) => loadScopedAppointments(id, appointmentCacheScope)
  const persistAppointmentsLocally = (id: string, items: import('./showcaseCloudRepository').CloudAppointmentRequest[]) =>
    persistScopedAppointments(id, items, appointmentCacheScope)

  useEffect(() => {
    currentScreenRef.current = screen
    syncAuthSnapshotRefs()
  }, [screen, isAdminLoggedIn, merchantSession])

  // Public browsing mounts immediately. Restore identity-scoped state once the guest session arrives.
  useEffect(() => {
    if (!clientId) return
    setStatusMessage(current => current === 'Connecting your guest session. Please try again shortly.' ? null : current)
    const pending = pendingPushRouteRef.current
    if (pending && ['customer', 'client'].includes(String(pending.openAs || '').toLowerCase())) {
      setPendingShowcasePushRoute(null)
      void handlePushRoute(pending)
      void refreshHomeBadgeData()
      return
    }
    if (isAdminLoggedIn) return
    void restoreClientChatContext().catch(() => {})
    void refreshHomeBadgeData()
    if (currentScreenRef.current === ShowcaseScreens.CustomerBookings ||
        currentScreenRef.current === ShowcaseScreens.CustomerBookingDetails) {
      void refreshCustomerAppointmentsFromCloud()
    }
  }, [clientId])

  useEffect(bindCurrentMerchantSession, [merchantSession, repository, storeId])

  useEffect(subscribeToMerchantAuthState, [repository])
  useEffect(observeMerchantResume, [
    isAdminLoggedIn,
    merchantSession?.accessToken,
    merchantSession?.authUserId,
    storeId
  ])

  const {
    dishes,
    setDishes,
    dishEntitiesById,
    setDishEntitiesById,
    homeDishIds,
    setHomeDishIds,
    adminItemIds,
    setAdminItemIds,
    categories,
    setCategories,
    homeDishFilterRows,
    setHomeDishFilterRows,
    homeFilterMetadataResolved,
    setHomeFilterMetadataResolved,
    favoriteIds,
    favoriteAddedAt,
    favoriteSnapshots,
    selectedDishId,
    setSelectedDishId,
    selectedCategory,
    setSelectedCategory,
    adminItemsSelectedCategory,
    setAdminItemsSelectedCategory,
    selectedTags,
    setSelectedTags,
    searchQuery,
    setSearchQuery,
    sortMode,
    setSortMode,
    filterRecommendedOnly,
    setFilterRecommendedOnly,
    filterOnSaleOnly,
    setFilterOnSaleOnly,
    homeShowSortMenu,
    setHomeShowSortMenu,
    homeShowFilterMenu,
    setHomeShowFilterMenu,
    homeShowPriceMenu,
    setHomeShowPriceMenu,
    homePriceMinDraft,
    setHomePriceMinDraft,
    homePriceMaxDraft,
    setHomePriceMaxDraft,
    homeAppliedMinPrice,
    setHomeAppliedMinPrice,
    homeAppliedMaxPrice,
    setHomeAppliedMaxPrice,
    adminItemsSortMode,
    setAdminItemsSortMode,
    adminItemsSearchQuery,
    setAdminItemsSearchQuery,
    adminItemsFilterRecommended,
    setAdminItemsFilterRecommended,
    adminItemsFilterHiddenOnly,
    setAdminItemsFilterHiddenOnly,
    adminItemsFilterDiscountOnly,
    adminItemsFilterDepositOnly,
    setAdminItemsFilterDiscountOnly,
    setAdminItemsFilterDepositOnly,
    adminItemsSortAscending,
    setAdminItemsSortAscending,
    adminItemsPriceMinDraft,
    setAdminItemsPriceMinDraft,
    adminItemsPriceMaxDraft,
    setAdminItemsPriceMaxDraft,
    adminItemsAppliedMinPrice,
    setAdminItemsAppliedMinPrice,
    adminItemsAppliedMaxPrice,
    setAdminItemsAppliedMaxPrice,
    adminSelectedDishIds,
    setAdminSelectedDishIds,
    pendingDeleteDishId,
    setPendingDeleteDishId,
    adminEntryMode,
    adminPendingDeleteCategory,
    setAdminPendingDeleteCategory,
    adminCannotDeleteCategory,
    setAdminCannotDeleteCategory,
    categorySubmittingAction,
    setCategorySubmittingAction,
    editDishId,
    setEditDishId,
    editDishName,
    setEditDishName,
    editDishDescription,
    setEditDishDescription,
    editDishCategory,
    setEditDishCategory,
    editDishOriginalPrice,
    setEditDishOriginalPrice,
    editDishDiscountPrice,
    setEditDishDiscountPrice,
    editDishBookingDuration,
    setEditDishBookingDuration,
    editDishBookingDepositRequired,
    setEditDishBookingDepositRequired,
    editDishRecommended,
    setEditDishRecommended,
    editDishHidden,
    setEditDishHidden,
    editDishImageUrls,
    setEditDishImageUrls,
    itemEditorImageDraftDirtyRef,
    isSavingEditDish,
    setIsSavingEditDish,
    isBlockingEditDish,
    setIsBlockingEditDish,
    editValidationError,
    setEditValidationError,
    editImageUploadError,
    setEditImageUploadError,
    favoritesQuery,
    setFavoritesQuery,
    favoritesSelectedIds,
    setFavoritesSelectedIds,
    favoritesSortMode,
    setFavoritesSortMode,
    favoritesFilterRecommendedOnly,
    setFavoritesFilterRecommendedOnly,
    favoritesFilterOnSaleOnly,
    setFavoritesFilterOnSaleOnly,
    favoritesPriceMinDraft,
    setFavoritesPriceMinDraft,
    favoritesPriceMaxDraft,
    setFavoritesPriceMaxDraft,
    favoritesAppliedMinPrice,
    setFavoritesAppliedMinPrice,
    favoritesAppliedMaxPrice,
    setFavoritesAppliedMaxPrice,
    favoritesShowSortMenu,
    setFavoritesShowSortMenu,
    favoritesShowFilterMenu,
    setFavoritesShowFilterMenu,
    favoritesShowPriceMenu,
    setFavoritesShowPriceMenu,
    favoritesSelectedCategory,
    setFavoritesSelectedCategory,
    homePagination,
    setHomePagination,
    adminItemsPagination,
    setAdminItemsPagination,
    homeSearchDebounceTimerRef,
    catalogReadCacheRef,
    homeSearchRequestSeqRef,
    homeCatalogResolved,
    setHomeCatalogResolved,
    homeFilterMetadataRef,
    homeLoadMoreRequestRef,
    adminItemsSearchDebounceTimerRef,
    adminItemsSearchRequestSeqRef,
    homeDishCloudFiltersRef,
    adminItemsCloudFiltersRef,
    adminCategoriesRefreshInFlightRef,
    categoryWriteRuntimeRef,
    mergeDishEntities,
    getDishEntityById,
    persistFavoritesState,
    refreshFavoritesList,
    preserveFavoriteSnapshotsBeforeDishDelete
  } = useShowcaseCatalogState(storeId, input.previewMode, defaultUiState)
  const [detailImageIndex, setDetailImageIndex] = useState(0)

  const [cloudStatus, setCloudStatus] = useState<CloudStoreServiceStatus | null>(null)
  const cloudStatusDisplay = useCloudServiceStatusDisplay({
    storeId, merchantId: isAdminLoggedIn ? merchantSession?.authUserId || null : null,
    enabled: isAdminLoggedIn && (screen === 'Admin' || screen === 'AdminCloudRenewal'), refreshKey: screen, repository
  })
  const [isLoading, setIsLoading] = useState(defaultUiState.isLoading)
  const [isCloudLoading, setIsCloudLoading] = useState(false)
  const [adminItemsLoading, setAdminItemsLoading] = useState(false)
  const [adminCategoriesLoading, setAdminCategoriesLoading] = useState(false)
  const [publicAnnouncementsLoading, setPublicAnnouncementsLoading] = useState(false)
  const [isWriteAllowed, setIsWriteAllowed] = useState(defaultUiState.cloudStatus?.canWrite ?? true)
  const [statusMessage, setStatusMessage] = useState<string | null>(defaultUiState.statusMessage)
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null)
  const [isOffline, setIsOffline] = useState(() => {
    return isBrowser() ? window.navigator.onLine === false : false
  })

  const {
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
  } = useShowcaseSyncState(storeId, defaultUiState)
  const lifecycleRecoveryInFlightRef = useRef(false)
  const lastLifecycleRecoveryAtRef = useRef(0)
  const lastAppStartLifecycleRecoveryKeyRef = useRef<string | null>(null)
  const customerAppointmentsRefreshRef = useRef<(() => Promise<void>) | null>(null)
  const adminAppointmentsRefreshRef = useRef<(() => Promise<void>) | null>(null)

  const [storeUnavailable, setStoreUnavailable] = useState(false)

  const {
    storeProfileCloud,
    storeProfileEditVersionRef,
    storeProfileSaveInFlightRef,
    setStoreProfileCloud,
    storePwaProfileCloud,
    setStorePwaProfileCloud,
    storeProfile,
    setStoreProfile,
    storeProfileDraft,
    setStoreProfileDraft,
    storeProfileServices,
    setStoreProfileServices,
    storeProfileExtraContacts,
    setStoreProfileExtraContacts,
    draftStoreProfileServices,
    setDraftStoreProfileServices,
    draftStoreProfileExtraContacts,
    setDraftStoreProfileExtraContacts,
    storeProfileCoverUrl,
    setStoreProfileCoverUrl,
    storeProfileLogoUrl,
    setStoreProfileLogoUrl,
    draftStoreProfileCoverUrl,
    setDraftStoreProfileCoverUrl,
    draftStoreProfileLogoUrl,
    setDraftStoreProfileLogoUrl,
    draftStoreProfileDescription,
    setDraftStoreProfileDescription,
    draftBusinessStatus,
    setDraftBusinessStatus,
    isEditingStoreProfile,
    setIsEditingStoreProfile,
    isSavingStoreProfile,
    setIsSavingStoreProfile,
    isRefreshingStoreProfile,
    setIsRefreshingStoreProfile,
    storeProfileSaveError,
    setStoreProfileSaveError,
    storeProfileLogoUploadError,
    setStoreProfileLogoUploadError,
    storeProfileCoverUploadError,
    setStoreProfileCoverUploadError,
    storeProfileSaveSuccess,
    setStoreProfileSaveSuccess,
    markStoreProfileDraftDirty,
    resetStoreProfileDraftDirty,
    shouldProtectStoreProfileDraftFromExternalHydration,
    parseJsonStringArray,
    parseExtraContacts,
    serializeExtraContacts,
    serializeServices,
    applyCloudStoreProfile,
    buildCloudStoreProfileFromDraft,
    persistStoreProfileDraft
  } = useShowcaseStoreProfileState(storeId, defaultUiState, screen, currentScreenRef)

  const {
    appointmentSettings,
    setAppointmentSettings,
    bookingDateChoices,
    bookingTimeSlots,
    bookingTimeChoices,
    refreshBookingAvailability,
    bookingItemStatus,
    retryBookingItem,
    availabilityMessage,
    availabilityFailed,
    appointmentsEnabled,
    setAppointmentsEnabled,
    appointmentRequests,
    setAppointmentRequests,
    adminPendingAppointmentCountSnapshot,
    adminAppointmentFilterRows,
    setAdminAppointmentFilterRows,
    customerAppointmentFilterRows,
    setCustomerAppointmentFilterRows,
    appointmentLinkedDishesById,
    appointmentSourceDishId,
    setAppointmentSourceDishId,
    appointmentServiceDraft,
    setAppointmentServiceDraft,
    appointmentNameDraft,
    setAppointmentNameDraft,
    appointmentContactDraft,
    setAppointmentContactDraft,
    appointmentDateDraft,
    setAppointmentDateDraft,
    appointmentTimeDraft,
    setAppointmentTimeDraft,
    appointmentNoteDraft,
    setAppointmentNoteDraft,
    appointmentError,
    setAppointmentError,
    appointmentSuccess,
    setAppointmentSuccess,
    appointmentsRefreshing,
    setAppointmentsRefreshing,
    appointmentStatusSubmittingId,
    setAppointmentStatusSubmittingId,
    rescheduleDraft,
    setRescheduleDraft,
    setRescheduleError,
    refreshReschedule,
    rescheduleUi,
    appointmentSettingsSubmitting,
    setAppointmentSettingsSubmitting,
    appointmentBookingWindowDays,
    setAppointmentBookingWindowDays,
    appointmentAvailableHoursText,
    setAppointmentAvailableHoursText,
    appointmentSlotIntervalMinutes,
    setAppointmentSlotIntervalMinutes,
    appointmentClosedDays,
    setAppointmentClosedDays,
    appointmentMinimumNotice,
    setAppointmentMinimumNotice,
    appointmentAdminDateFilter,
    setAppointmentAdminDateFilter,
    appointmentAdminStatusFilter,
    setAppointmentAdminStatusFilter,
    appointmentAdminServiceFilter,
    setAppointmentAdminServiceFilter,
    appointmentAdminEmployeeFilter,
    setAppointmentAdminEmployeeFilter,
    appointmentAdminHistoryDateFilter,
    setAppointmentAdminHistoryDateFilter,
    focusedAdminAppointmentId,
    setFocusedAdminAppointmentId,
    focusedCustomerAppointmentId,
    setFocusedCustomerAppointmentId,
    appointmentCustomerDateFilter,
    setAppointmentCustomerDateFilter,
    appointmentCustomerStatusFilter,
    setAppointmentCustomerStatusFilter,
    appointmentCustomerServiceFilter,
    setAppointmentCustomerServiceFilter,
    bookingsEntryDotVisible,
    customerAppointmentsPagination,
    setCustomerAppointmentsPagination,
    adminAppointmentsPagination,
    setAdminAppointmentsPagination,
    appointmentCards,
    appointmentCardsById,
    customerAppointmentCards,
    setBookingsEntryDotVisibleAndPersist,
    applyAdminPendingAppointmentCount,
    hydrateAppointmentLinkedDishesFromRequests
  } = useShowcaseBookingState(
    storeId,
    clientId,
    defaultUiState,
    dishes,
    dishEntitiesById,
    repository,
    mergeDishEntities,
    screen === ShowcaseScreens.Appointments,
    screen === ShowcaseScreens.Detail ? selectedDishId : null
  )
  const merchantBookingToday = useShowcaseMerchantBookingToday(appointmentSettings.storeTimeZone)
  const deviceBookingTimeZone = useShowcaseDeviceBookingTimeZone()

  const {
    announcements,
    setAnnouncements,
    announcementsEntryDotVisible,
    setAnnouncementsEntryDotVisible,
    adminAnnouncementDraftItems,
    setAdminAnnouncementDraftItems,
    adminAnnouncementComposerExpanded,
    setAdminAnnouncementComposerExpanded,
    adminAnnouncementCoverDraftUrl,
    setAdminAnnouncementCoverDraftUrl,
    adminAnnouncementBodyDraft,
    setAdminAnnouncementBodyDraft,
    adminAnnouncementEditingId,
    setAdminAnnouncementEditingId,
    adminAnnouncementSelectedIds,
    setAdminAnnouncementSelectedIds,
    adminAnnouncementPreviewId,
    setAdminAnnouncementPreviewId,
    adminAnnouncementError,
    setAdminAnnouncementError,
    adminAnnouncementSuccess,
    setAdminAnnouncementSuccess,
    adminAnnouncementCoverUploadError,
    setAdminAnnouncementCoverUploadError,
    adminAnnouncementIsSubmitting,
    setAdminAnnouncementIsSubmitting,
    adminAnnouncementIsBlocking,
    setAdminAnnouncementIsBlocking,
    adminAnnouncementSubmittingAction,
    setAdminAnnouncementSubmittingAction,
    pushTargetAnnouncementId,
    setPushTargetAnnouncementId,
    seenAnnouncementIds,
    setSeenAnnouncementIds,
    focusedAnnouncementId,
    setFocusedAnnouncementId,
    unavailableAnnouncementId,
    setUnavailableAnnouncementId,
    announcementLoadError,
    setAnnouncementLoadError,
    announcementRetryTargetRef,
    announcementCloudLoadedStoreRef,
    publicAnnouncementsPagination,
    setPublicAnnouncementsPagination,
    adminAnnouncementsPagination,
    setAdminAnnouncementsPagination,
    announcementClickCountInFlightRef,
    announcementListRequestsRef,
    announcementEditorRef,
    announcementCards
  } = useShowcaseAnnouncementState(storeId, defaultUiState)

  const [, setPendingPushRoute] = useState<PendingShowcasePushRoute | null>(null)
  const pendingPushRouteRef = useRef<PendingShowcasePushRoute | null>(null)
  const pushRouteConsumingRef = useRef(false)
  const handlePushRouteRef = useRef<((route: PendingShowcasePushRoute) => Promise<void>) | null>(null)

  const chatRuntime = useShowcaseChatState(storeId, initialClientIdRef, defaultChatUiState, defaultUiState, loadAdminUnreadMessageCountLocally)
  const {
    applyChatDomainInteractionState,
    setChatMode,
    currentChatRole,
    currentChatPerspectiveRole,
    activeConversation,
    setActiveConversation,
    activeConversationId,
    setActiveConversationId,
    chatMessages,
    setChatMessages,
    merchantChatThreads,
    setMerchantChatThreads,
    adminUnreadMessageCountSnapshot,
    setAdminUnreadMessageCountSnapshot,
    merchantChatListRefreshing,
    setMerchantChatListRefreshing,
    chatDraft,
    setChatDraft,
    chatDraftImageUrls,
    setChatDraftImageUrls,
    chatPendingProduct,
    setChatPendingProduct,
    chatPendingAppointment,
    setChatPendingAppointment,
    chatQuotedMessageId,
    setChatQuotedMessageId,
    chatIsSending,
    setChatIsSending,
    chatIsOpening,
    setChatIsOpening,
    chatStatusMessage,
    setChatStatusMessage,
    chatSelectedMessageIds,
    setChatSelectedMessageIds,
    chatFindQuery,
    setChatFindQuery,
    chatFindResultIds,
    setChatFindResultIds,
    chatFocusedMessageId,
    setChatFocusedMessageId,
    chatScrollToMessageId,
    setChatScrollToMessageId,
    chatScrollToMessageSignal,
    setChatScrollToMessageSignal,
    chatScrollToBottomSignal,
    setChatScrollToBottomSignal,
    chatFlashMessageId,
    setChatFlashMessageId,
    chatFlashSignal,
    setChatFlashSignal,
    chatMediaPreviewUrls,
    setChatMediaPreviewUrls,
    chatMediaPreviewIndex,
    setChatMediaPreviewIndex,
    chatPinned,
    setChatPinned,
    chatSearchResults,
    setChatSearchResults,
    chatMediaItems,
    setChatMediaItems,
    chatSearchPagination,
    setChatSearchPagination,
    chatMediaPagination,
    setChatMediaPagination,
    chatEntryDotVisible,
    setChatEntryDotVisible,
    chatPollingEnabled,
    chatEntryPollingEnabled,
    chatMode,
    merchantChatListPagination,
    setMerchantChatListPagination,
    merchantChatListSearchQuery,
    setMerchantChatListSearchQuery,
    merchantChatListSearchThreads,
    setMerchantChatListSearchThreads,
    merchantChatListSearchPagination,
    setMerchantChatListSearchPagination,
    chatMessagesPagination,
    setChatMessagesPagination,
    chatMessageWindow,
    setChatMessageWindow,
    chatMessagesPaginationRef,
    chatMessageWindowRef,
    chatBackTargetRef,
    chatSearchBackTargetRef,
    chatSearchQueryBeforeOpenRef,
    chatBackTargetBeforeSearchRef,
    chatMediaBackTargetRef,
    chatSearchScopeRef,
    chatModeRef,
    merchantChatListRefreshInFlightRef,
    merchantChatListSearchDebounceTimerRef,
    merchantChatListSearchRequestSeqRef,
    activeConversationIdRef,
    chatIsOpeningRef,
    chatSyncScopeRef,
    chatReadScopeRef,
    chatMessageLoadSeqRef,
    chatSearchLoadSeqRef,
    chatSearchDebounceRef,
    chatMediaLoadSeqRef,
    chatPollingTimerRef,
    chatEntryPollingTimerRef,
    merchantChatListPollingTimerRef,
    merchantChatListPollingIntervalMsRef,
    merchantChatListDbObserveAbortRef,
    chatDbObserveAbortRef,
    setChatPollingEnabled,
    setChatEntryPollingEnabled,
    chatContextSnapshotRef,
    beginChatRestoreTask,
    invalidateChatRestoreTasks,
    isCurrentChatRestoreTask,
    isStillActiveChatTarget,
  } = chatRuntime

  const snackbarTimerRef = useRef<number | null>(null)
  const loadingSeqRef = useRef(0)
  const loadFromCloudRunningRef = useRef(false)
  const homeMainRefreshInFlightRef = useRef(false)

  const homeBadgeRefreshInFlightRef = useRef(false)
  const adminHomeRefreshInFlightRef = useRef<string | null>(null)
  const adminHomeRefreshScopeRef = useRef('')
  adminHomeRefreshScopeRef.current = showcaseReadKey(storeId, merchantSession?.authUserId ?? null)
  const storeProfileRefreshRef = useRef({ storeId, sequence: 0 })
  if (storeProfileRefreshRef.current.storeId !== storeId) {
    storeProfileRefreshRef.current = { storeId, sequence: 0 }
  }
  const detailBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Home)
  const appointmentDetailBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Home)
  const appointmentBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Home)
  const merchantChatListBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Home)
  const changePasswordBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Admin)
  const storeProfileBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Home)
  const announcementsBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Home)
  const calendarRequestsRef = useRef<{ storeId: string; rows: Map<string, CloudAppointmentRequest> }>({
    storeId, rows: new Map()
  })
  if (calendarRequestsRef.current.storeId !== storeId) {
    calendarRequestsRef.current = { storeId, rows: new Map() }
  }
  const chatListReadCacheRef = useRef(new ShowcaseReadCache<ShowcaseThreadPagedRead>())
  const chatMediaReadCacheRef = useRef(new ShowcaseReadCache<ShowcasePagedRead<ChatMediaItem>>())
  const chatListPagingRef = useRef({ identity: '', listMore: false, searchMore: null as number | null, lastFullAt: 0 })
  if (chatListPagingRef.current.identity !== showcaseReadKey(storeId, merchantSession?.authUserId ?? null)) {
    chatListPagingRef.current = { identity: showcaseReadKey(storeId, merchantSession?.authUserId ?? null),
      listMore: false, searchMore: null, lastFullAt: 0 }
  }
  const chatSearchReadCacheRef = useRef(new ShowcaseReadCache<ShowcaseChatSearchPagedRead>())
  const announcementReadCacheRef = useRef(new ShowcaseReadCache<ShowcasePagedRead<CloudAnnouncement>>())
  const announcementPushFocusRef = useRef<{ storeId: string; id: string; item: CloudAnnouncement | null } | null>(null)
  useEffect(() => {
    const target = announcementPushFocusRef.current
    if (target && (target.storeId !== storeId || screen !== ShowcaseScreens.Announcements)) {
      announcementPushFocusRef.current = null
    }
  }, [screen, storeId])
  const hasExpandedAnnouncementWindow = () => {
    const cache = announcementReadCacheRef.current
    const publicPage = cache.get(showcaseReadKey(storeId, 'public', 'announcements'))
    const merchantPage = cache.get(showcaseReadKey(storeId, merchantSession?.authUserId ?? null, 'merchant-announcements'))
    return Boolean(announcementPushFocusRef.current?.storeId === storeId ||
      publicPage && publicPage.nextOffset > SHOWCASE_PAGE_SIZE.publicAnnouncements ||
      merchantPage && merchantPage.nextOffset > SHOWCASE_PAGE_SIZE.adminAnnouncements)
  }
  const bookingDateCacheRef = useRef(new ShowcaseBookingDateCache())
  const bookingReadCacheRef = useRef(new ShowcaseReadCache<ShowcasePagedRead<CloudAppointmentRequest>>())
  const calendarReadCacheRef = useRef(new ShowcaseReadCache<BookingCalendarData>())
  const employeeReadCacheRef = useRef(new ShowcaseReadCache<unknown>())
  const bookingIdentity = showcaseReadKey(storeId, appointmentCacheScope, clientId)
  const bookingListRequestSeqRef = useRef({ storeId, identity: bookingIdentity, merchant: 0, customer: 0, merchantRefreshing: null as number | null, customerRefreshing: null as number | null, merchantMore: null as symbol | null, customerMore: null as symbol | null })
  if (bookingListRequestSeqRef.current.identity !== bookingIdentity) {
    bookingListRequestSeqRef.current = { storeId, identity: bookingIdentity, merchant: 0, customer: 0, merchantRefreshing: null, customerRefreshing: null, merchantMore: null, customerMore: null }
    bookingReadCacheRef.current.clear()
    bookingDateCacheRef.current.clear(false)
    calendarReadCacheRef.current.clear()
    employeeReadCacheRef.current.clear()
    chatListReadCacheRef.current.clear()
    chatMediaReadCacheRef.current.clear()
    chatSearchReadCacheRef.current.clear()
    announcementReadCacheRef.current.clear()
  }
  const invalidateBookingCalendarCache = useCallback(() => { calendarReadCacheRef.current.clear() }, [])
  const invalidateBookingReadCaches = () => {
    bookingListRequestSeqRef.current.merchant += 1
    bookingListRequestSeqRef.current.customer += 1
    bookingReadCacheRef.current.clear()
    bookingDateCacheRef.current.clear()
    clearCustomerBookingSnapshots(storeId, clientId)
    calendarReadCacheRef.current.clear()
  }
  const bookingMutationRef = useRef<symbol | null>(null)
  const bookingMutationStoreRef = useRef(storeId)
  if (bookingMutationStoreRef.current !== storeId) {
    bookingMutationStoreRef.current = storeId
    bookingMutationRef.current = null
  }
  useEffect(() => {
    setAppointmentStatusSubmittingId(null)
  }, [storeId, setAppointmentStatusSubmittingId])
  const bookingSubmissionRef = useRef<{ fingerprint: string; requestId: string; inFlight: boolean } | null>(null)
  const hasLoadedInitialCloudRef = useRef(false)
  const businessCloudAppliedRef = useRef<string | null>(null)
  const isMountedRef = useRef(false)
  const announcementsEntryPollingTimerRef = useRef<number | null>(null)
  const bookingsEntryPollingTimerRef = useRef<number | null>(null)
  const homeBadgePollingTimerRef = useRef<number | null>(null)
  const homeBadgePollingIntervalMsRef = useRef(0)
  const adminHomePollingTimerRef = useRef<number | null>(null)
  const adminHomePollingIntervalMsRef = useRef(0)
  const pushLocationSearchConsumedRef = useRef(false)
  const announcementPushRoutesSeenRef = useRef(new WeakSet<object>())
  const pushRouteSeqRef = useRef(0)
  function beginPushRouteTask(): number {
    pushRouteSeqRef.current += 1
    return pushRouteSeqRef.current
  }

  function isCurrentPushRouteTask(routeSeq: number): boolean {
    return pushRouteSeqRef.current === routeSeq
  }

  function clearPendingPushRouteIfCurrent(routeSeq: number): void {
    if (!isCurrentPushRouteTask(routeSeq)) return

    setPendingShowcasePushRoute(null)
  }

  function resolveMerchantClientIdForConversation(conversationIdInput: string): string | null {
    const conversationId = conversationIdInput.trim()
    if (!conversationId) return null

    if (activeConversation?.id === conversationId && activeConversation.clientId) {
      return activeConversation.clientId
    }

    const thread = merchantChatThreads.find(item => item.conversationId === conversationId)

    if (thread?.clientId) {
      return thread.clientId
    }

    return extractClientIdFromConversationId(conversationId)
  }

  function setChatOpeningState(nextValue: boolean): void {
    chatIsOpeningRef.current = nextValue
    setChatIsOpening(nextValue)
  }

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId
    setRuntimeActiveConversationId(activeConversationId)
  }, [activeConversationId])

  useEffect(() => {
    chatMessagesPaginationRef.current = chatMessagesPagination
  }, [chatMessagesPagination])

  useEffect(() => {
    chatMessageWindowRef.current = chatMessageWindow
  }, [chatMessageWindow])

  useEffect(() => {
    const protectedMessageIds = chatMessages
      .map(message => message.id.trim())
      .filter(Boolean)

    if (!storeId.trim() || !protectedMessageIds.length) return

    void chatRepository.pruneLocalChatCache({
      storeId,
      protectedMessageIds
    })
  }, [chatMessages, storeId])

  const manualCategories = useMemo(() => {
    return mergeCloudAndDishCategoryNames(categories, dishes)
  }, [categories, dishes])

  const adminCategories = useMemo(() => {
    return cloudCategoriesToManualCategoryNames(categories)
  }, [categories])

  const homeListDishes = useMemo(() => {
    return dishesFromIds(homeDishIds)
  }, [dishEntitiesById, homeDishIds])

  const adminListDishes = useMemo(() => {
    return dishesFromIds(adminItemIds)
  }, [adminItemIds, dishEntitiesById])

  const allTags = useMemo(() => {
  const metadataTags = dishFilterRowsToTags(homeDishFilterRows)

  if (homeFilterMetadataResolved) return metadataTags

  return allTagsFromDishes(homeListDishes)
}, [homeDishFilterRows, homeListDishes, homeFilterMetadataResolved])

  const [unavailableBookingDish, setUnavailableBookingDish] = useState<{ storeId: string; id: string } | null>(null)

  useEffect(() => {
    setUnavailableBookingDish(null)
  }, [screen, storeId, selectedDishId])

  const selectedDish = useMemo(() => {
    return getDishEntityById(selectedDishId)
  }, [dishEntitiesById, selectedDishId])

  const activeAppointmentDish = useMemo(() => {
    return activeDishForAppointment(appointmentSourceDishId, dishEntitiesById, selectedDish)
  }, [appointmentSourceDishId, dishEntitiesById, selectedDish])

  const visibleDishesForUi = useMemo(() => decorateCloudHomeResults({
    dishes: homeListDishes,
    favoriteIds,
    sortMode
  }), [
    homeListDishes,
    favoriteIds,
    sortMode
  ])
  const homeDishesForUi = useMemo(
    () => visibleDishesForUi.map(toShowcaseHomeDish),
    [visibleDishesForUi]
  )

  const hasActiveHomeFilters = useMemo(() => {
    return Boolean(
      selectedCategory ||
      searchQuery.trim() ||
      selectedTags.length ||
      filterRecommendedOnly ||
      filterOnSaleOnly ||
      homeAppliedMinPrice != null ||
      homeAppliedMaxPrice != null ||
      sortMode !== 'Default'
    )
  }, [
    filterOnSaleOnly,
    filterRecommendedOnly,
    homeAppliedMaxPrice,
    homeAppliedMinPrice,
    searchQuery,
    selectedCategory,
    selectedTags.length,
    sortMode
  ])

  const cachedFallbackHomeDishesForUi = useMemo(() => {
    if (homeCatalogResolved || homeDishesForUi.length || hasActiveHomeFilters) {
      return []
    }

    const cachedDishes = sortedHomeDishesForDisplay(
      loadDishesFromStorage(storeId).filter(item => !item.isHidden)
    )

    if (!cachedDishes.length) {
      return []
    }

    return decorateCloudHomeResults({
      dishes: cachedDishes,
      favoriteIds,
      sortMode
    }).map(toShowcaseHomeDish)
  }, [
    favoriteIds,
    hasActiveHomeFilters,
    homeDishesForUi.length,
    homeCatalogResolved,
    sortMode,
    storeId
  ])

  const effectiveHomeDishesForUi = homeDishesForUi.length
    ? homeDishesForUi
    : cachedFallbackHomeDishesForUi

  const homeVisibleCategories = useMemo(() => {
    const metadataCategories = dishFilterRowsToCategoryNames(homeDishFilterRows)
    const visible = homeFilterMetadataResolved
      ? metadataCategories
      : categoryOptionsFromDishes(dishes.filter(item => !item.isHidden))
    const visibleSet = new Set(visible)
    const ordered = categories.map(category => category.name).filter(name => visibleSet.has(name))
    return [...new Set([...ordered, ...visible])]
  }, [categories, dishes, homeDishFilterRows, homeFilterMetadataResolved])


  const adminVisibleDishes = useMemo(() => {
    return adminListDishes
  }, [
    adminListDishes
  ])

  useEffect(() => {
    const missingFavoriteDishIds = missingFavoriteIds(favoriteIds, dishEntitiesById)

    if (!missingFavoriteDishIds.length) return

    void repository.fetchDishesByIds(storeId, missingFavoriteDishIds).then(items => {
      if (!items.length) return

      mergeDishEntities(items)
    })
  }, [dishEntitiesById, favoriteIds, repository, storeId])

  const [favoriteAvailability, setFavoriteAvailability] = useState<{ storeId: string; unavailable: string[] } | null>(null)

  useEffect(() => {
    if (screen !== ShowcaseScreens.Favorites || !favoriteIds.length) return
    let current = true
    void repository.fetchDishesByIds(storeId, favoriteIds, true).then(items => {
      if (!current) return
      const found = new Set(items.filter(item => !item.isHidden && !item.isSoldOut).map(item => item.id))
      setFavoriteAvailability({ storeId, unavailable: favoriteIds.filter(id => !found.has(id)) })
      mergeDishEntities(items)
    }).catch(() => {
      // Keep the last known state when the availability check cannot complete.
    })
    return () => { current = false }
  }, [screen, storeId, favoriteIds, repository])

  const favoriteRows = useMemo(() => {
    const unavailable = new Set(favoriteAvailability?.storeId === storeId ? favoriteAvailability.unavailable : [])
    return buildFavoriteRows({ favoriteIds, favoriteAddedAt, favoriteSnapshots }, dishEntitiesById)
      .map(row => unavailable.has(row.dishId) ? { ...row, itemAvailable: false } : row)
  }, [dishEntitiesById, favoriteAddedAt, favoriteIds, favoriteSnapshots, favoriteAvailability, storeId])

  const favoriteCategories = useMemo(() => categoriesFromFavoriteRows(favoriteRows), [favoriteRows])
  const validFavoriteCategory = favoritesSelectedCategory && favoriteCategories.includes(favoritesSelectedCategory)
    ? favoritesSelectedCategory
    : null

  useEffect(() => {
    if (!favoritesSelectedCategory) return
    if (favoriteCategories.includes(favoritesSelectedCategory)) return

    setFavoritesSelectedCategory(null)
  }, [favoriteCategories, favoritesSelectedCategory])

  const favoriteCards = useMemo<ShowcaseFavoriteCard[]>(() => {
    return buildFavoriteCards(favoriteRows, {
      selectedCategory: validFavoriteCategory,
      filterRecommendedOnly: favoritesFilterRecommendedOnly,
      filterOnSaleOnly: favoritesFilterOnSaleOnly,
      query: favoritesQuery,
      appliedMinPrice: favoritesAppliedMinPrice,
      appliedMaxPrice: favoritesAppliedMaxPrice,
      sortMode: favoritesSortMode
    })
  }, [
    favoriteRows,
    validFavoriteCategory,
    favoritesFilterRecommendedOnly,
    favoritesFilterOnSaleOnly,
    favoritesQuery,
    favoritesAppliedMinPrice,
    favoritesAppliedMaxPrice,
    favoritesSortMode
  ])

  useEffect(() => {
    mergeDishEntities(dishes)
  }, [dishes])

  useEffect(() => {
    mergeDishEntities(Object.values(appointmentLinkedDishesById))
  }, [appointmentLinkedDishesById])

  useEffect(() => {
    void hydrateAppointmentLinkedDishesFromRequests(appointmentRequests)
  }, [appointmentLinkedDishesById, appointmentRequests, dishes, storeId])


  const activeChatProductMap = useMemo(() => {
    const map = new Map<string, ShowcaseChatProductShare>()

    Object.values(dishEntitiesById).forEach(dish => {
      map.set(dish.id, buildChatProductShareFromDish(dish))
    })

    return map
  }, [dishEntitiesById])

  useEffect(() => {
    const missingDishIds = Array.from(
      new Set(
        chatMessages
          .map(message => String(message.productDishId || '').trim())
          .filter(Boolean)
          .filter(dishId => !dishEntitiesById[dishId])
      )
    )

    if (!missingDishIds.length) return

    void repository.fetchDishesByIds(storeId, missingDishIds).then(items => {
      mergeDishEntities(items)
    })
  }, [chatMessages, dishEntitiesById, repository, storeId])

  const chatUiMessages = useMemo(() => buildShowcaseChatUiMessages({
    messages: chatMessages,
    role: chatMode === 'Merchant' ? 'merchant' : 'user',
    productsById: activeChatProductMap,
    selectedIds: chatSelectedMessageIds,
    hydrateAppointment: appointment => {
      const card = hydrateChatAppointmentShareFromCard(appointment, appointmentCardsById)
      return hydrateChatAppointmentImageFromDish(card, dishEntitiesById[card.sourceDishId?.trim() || ''] || null)
    }
  }), [activeChatProductMap, chatMessages, chatSelectedMessageIds, chatMode, appointmentCardsById, dishEntitiesById])

  const chatPendingAppointmentWithImage = useMemo(() => chatPendingAppointment
    ? hydrateChatAppointmentImageFromDish(chatPendingAppointment, dishEntitiesById[chatPendingAppointment.sourceDishId?.trim() || ''] || null)
    : null, [chatPendingAppointment, dishEntitiesById])

  // Appointment shares carry their linked product ID separately from product
  // messages. Fetch missing products through the existing store-scoped repository.
  const missingChatAppointmentDishIdsKey = JSON.stringify(Array.from(new Set([
    ...chatUiMessages.map(message => !message.appointment?.imageUrl?.trim() ? message.appointment?.sourceDishId?.trim() || '' : ''),
    !chatPendingAppointment?.imageUrl?.trim() ? chatPendingAppointment?.sourceDishId?.trim() || '' : ''
  ].filter(id => id && !dishEntitiesById[id]))).sort())

  useEffect(() => {
    const ids = JSON.parse(missingChatAppointmentDishIdsKey) as string[]
    if (!ids.length) return
    let current = true
    void repository.fetchDishesByIds(storeId, ids).then(items => {
      if (current) mergeDishEntities(items)
    }).catch(() => {
      // Keep the shared snapshot when the product cannot be fetched.
    })
    return () => { current = false }
  }, [missingChatAppointmentDishIdsKey, repository, storeId, mergeDishEntities])

  useEffect(() => {
    const query = chatFindQuery.trim()
    if (!query) {
      if (chatFindResultIds.length) {
        setChatFindResultIds([])
      }

      if (chatFocusedMessageId) {
        setChatFocusedMessageId(null)
      }

      return
    }

    const domainState = onFindQueryChangeInDomain(buildCurrentChatDomainState(), chatFindQuery)
    setChatFindResultIds(domainState.findMatchIds)
    setChatFocusedMessageId(domainState.findFocusedId || domainState.scrollToMessageId || null)
  }, [chatFindQuery, chatUiMessages])

  const merchantChatListSearchActive = merchantChatListSearchQuery.trim().length > 0
  const merchantThreadSummaries = useMemo(() => {
    const sourceThreads = merchantChatListSearchActive
      ? merchantChatListSearchThreads
      : merchantChatThreads

    return sourceThreads.map(chatThreadSummaryToUi)
  }, [merchantChatListSearchActive, merchantChatListSearchThreads, merchantChatThreads])

  function applyAdminUnreadConversationCount(count: number): void {
    setAdminUnreadMessageCountSnapshot(count)
    saveAdminUnreadMessageCountLocally(storeId, count)
  }

  useEffect(() => {
    const normalizedQuery = merchantChatListSearchQuery.trim()
    merchantChatListSearchRequestSeqRef.current += 1
    const requestSeq = merchantChatListSearchRequestSeqRef.current

    if (merchantChatListSearchDebounceTimerRef.current != null && isBrowser()) {
      window.clearTimeout(merchantChatListSearchDebounceTimerRef.current)
      merchantChatListSearchDebounceTimerRef.current = null
    }

    if (!normalizedQuery) {
      setMerchantChatListSearchThreads([])
      setMerchantChatListSearchPagination({
        nextOffset: 0,
        hasMore: false,
        isLoadingMore: false
      })
      return
    }

    if (!isBrowser()) return

    const cached = isAdminLoggedIn && merchantSession?.authUserId
      ? chatListReadCacheRef.current.get(showcaseReadKey(storeId, merchantSession.authUserId, 'thread-search', normalizedQuery.toLowerCase()))
      : undefined
    setMerchantChatListSearchThreads(cached?.displayRows ?? [])
    setMerchantChatListSearchPagination(cached
      ? { nextOffset: cached.nextOffset, hasMore: cached.hasMore, isLoadingMore: true }
      : { nextOffset: 0, hasMore: false, isLoadingMore: true })

    merchantChatListSearchDebounceTimerRef.current = window.setTimeout(() => {
      void refreshMerchantChatListSearch(normalizedQuery, requestSeq)
    }, 350)

    return () => {
      if (merchantChatListSearchDebounceTimerRef.current != null && isBrowser()) {
        window.clearTimeout(merchantChatListSearchDebounceTimerRef.current)
        merchantChatListSearchDebounceTimerRef.current = null
      }
    }
  }, [merchantChatListSearchQuery, storeId, isAdminLoggedIn, merchantSession?.authUserId])

  const selectedDishImages = resolveDishImages(selectedDish)
  const safeDetailImageIndex = clampIndex(detailImageIndex, selectedDishImages.length)
  const selectedDishOriginalPrice = selectedDish ? normalizeNumber(selectedDish.originalPrice, 0) : 0
  const selectedDishDiscount = selectedDish ? normalizeNumber(selectedDish.discountPrice, 0) : 0
  const selectedDishHasDiscount = selectedDishDiscount > 0 && selectedDishOriginalPrice > 0 && selectedDishDiscount < selectedDishOriginalPrice

  const bottomNavigationActions: ShowcaseBottomNavigationActions = {
    onOpenStoreProfileView: () => openStoreProfileView(),
    onOpenChat: openChatFromBottomBar,
    onOpenCustomerBookings: () => openCustomerBookings(),
    onOpenAnnouncements: () => openAnnouncementsFromBottomBar(),
    onOpenFavorites: () => openFavorites()
  }

  const {
    startMerchantChatListDbObserve,
    stopMerchantChatListDbObserve,
    startMerchantChatListPolling,
    stopMerchantChatListPolling,
    startChatPolling,
    stopChatPolling,
    stopChatEntryPolling,
    startChatDbObserve,
    stopChatDbObserve,
    loadChatMessagesFromRepository,
    fetchMerchantThreadsFromChatRepository,
    buildMerchantThreadsWithLocalMeta,
    fetchLatestMerchantThreadsForMerge,
    acknowledgeVisibleClientConversation,
    refreshChatEntryDotOnce,
    refreshChatLatest,
    refreshMerchantChatListByUser,
    rebuildChatSearchResultsForQuery,
    loadInitialChatMediaItems,
    snapshotCurrentChatContext,
    restoreClientChatContext,
    restoreMerchantChatContext,
    syncChat,
    openChatFromAppointment,
    chatCloseMediaGallery,
    openChatSearchResults,
    refreshMerchantChatListSearch,
    refreshMerchantChatListInternal,
    refreshMerchantChatListSilently,
    chatCloseSearchResults,
    chatActions,
    chatMediaActions,
    merchantChatListActions
  } = createShowcaseChatActionObjects({
    saveChatScrollPosition: position => {
      chatScrollPositionRef.current = position && activeConversationId
        ? { conversationId: activeConversationId, position, restore: false }
        : null
    },
    requestChatScrollRestore: () => {
      const saved = chatScrollPositionRef.current
      if (saved && saved.conversationId === activeConversationId) saved.restore = true
    },
    chatListReadCacheRef,
    chatMediaReadCacheRef,
    chatListPagingRef,
    chatSearchReadCacheRef,
    chatSearchDebounceRef,
    currentScreenRef,
    chatReadScopeRef,
    chatPollingTimerRef,
    chatEntryPollingTimerRef,
    merchantChatListPollingTimerRef,
    merchantChatListPollingIntervalMsRef,
    merchantChatListDbObserveAbortRef,
    chatDbObserveAbortRef,
    setChatPollingEnabled,
    setChatEntryPollingEnabled,
    activeConversation,
    activeConversationId,
    activeConversationIdRef,
    buildChatSearchResultFromEntity,
    chatEntityToCloudMessage,
    chatFindQuery,
    chatIsOpeningRef,
    chatIsSending,
    chatMessageLoadSeqRef,
    chatMessages,
    chatMessagesPaginationRef,
    chatMessageWindowRef,
    chatModeRef,
    chatPendingAppointment,
    chatPendingProduct,
    chatQuotedMessageId,
    chatSearchPagination,
    chatSearchScopeRef,
    chatStatusMessage,
    clientId,
    currentChatPerspectiveRole,
    currentChatRole,
    ensureValidMerchantSessionLoadedForCloud,
    guardOfflineWriteOperation,
    isOffline,
    merchantChatListPagination,
    merchantChatListRefreshInFlightRef,
    merchantChatListSearchPagination,
    merchantChatListSearchQuery,
    merchantChatListSearchRequestSeqRef,
    merchantChatThreads,
    merchantSessionEnsureFailureMessage,
    merchantSessionEnsureSnackbarMessage,
    registerChatClientPushDevice: (id, reason, force) => registerChatClientPushDevice(id, reason, force),
    repository,
    resolveChatPushSenderName,
    resolveMerchantClientIdForConversation,
    screen,
    setActiveConversation,
    setActiveConversationId,
    setChatDraft,
    setChatDraftImageUrls,
    setChatEntryDotVisible,
    setChatFindResultIds,
    setChatFocusedMessageId,
    setChatIsSending,
    setChatMediaItems,
    setChatMessagesPagination,
    setChatMessageWindow,
    setChatMode,
    setChatPinned,
    setMerchantChatListPagination,
    setMerchantChatListRefreshing,
    setMerchantChatListSearchPagination,
    setMerchantChatListSearchThreads,
    setMerchantChatThreads,
    setStatusMessage,
    triggerChatScrollToBottomForOwnSend,
    buildCurrentChatDomainState,
    applyChatDomainInteractionState,
    buildChatQuotePreviewForSend,
    updateChatDraftPersistence,
    chatDraft,
    chatDraftImageUrls,
    chatSelectedMessageIds,
    chatRepository,
    showSnackbar,
    chatBackTargetRef,
    chatBackTargetBeforeSearchRef,
    chatSearchBackTargetRef,
    chatSearchQueryBeforeOpenRef,
    chatSearchLoadSeqRef,
    chatMediaLoadSeqRef,
    chatMediaPagination,
    chatMediaBackTargetRef,
    chatMediaItems,
    setChatMediaPagination,
    setChatMessages,
    setChatSelectedMessageIds,
    setChatQuotedMessageId,
    setChatPendingProduct,
    setChatPendingAppointment,
    setChatStatusMessage,
    setChatSearchResults,
    setChatSearchPagination,
    setPreviousScreen,
    setScreen,
    setScreenBack,
    bottomNavigationActions,
    buildChatProductClipboardPayload,
    copyText,
    chatOpenSearchResults,
    chatUseProductCardAsPending,
    closeMerchantChatListToHome,
    closeToHome,
    handleShowcaseBack,
    isProductAvailable,
    openProductFromChat,
    prepareChatCameraCapture,
    saveChatPreviewImage,
    savePreviewImage,
    setChatMediaPreviewIndex,
    setChatMediaPreviewUrls,
    setMerchantChatListSearchQuery,
    setPendingAppointmentForChat,
    storeId,
    appointmentRequests,
    appointmentCards,
    getDishEntityById,
    beginChatRestoreTask,
    isCurrentChatRestoreTask,
    isStillActiveChatTarget,
    merchantSession,
    isAdminLoggedIn,
    previousScreen,
    chatContextSnapshotRef,
    chatSyncScopeRef,
    chatFocusedMessageId,
    setChatFindQuery,
    setChatScrollToMessageId,
    setChatScrollToMessageSignal,
    setChatFlashMessageId,
    setChatFlashSignal,
  })

  useEffect(() => {
    const onCacheFailure = () => showSnackbar('Device storage is unavailable. Offline changes may not be saved.')
    window.addEventListener(SHOWCASE_CACHE_WRITE_FAILED, onCacheFailure)
    return () => window.removeEventListener(SHOWCASE_CACHE_WRITE_FAILED, onCacheFailure)
  }, [])

  function showSnackbar(message: string): void {
    setSnackbarMessage(message)

    if (!isBrowser()) return

    if (snackbarTimerRef.current != null) {
      window.clearTimeout(snackbarTimerRef.current)
    }

    snackbarTimerRef.current = window.setTimeout(() => {
      setSnackbarMessage(null)
      snackbarTimerRef.current = null
    }, 3000)
  }

  function guardOfflineWriteOperation(
    message = 'You are offline. Please reconnect and try again.'
  ): boolean {
    if (!isOffline) {
      return false
    }

    setStatusMessage(message)
    showSnackbar(message)
    return true
  }

  useEffect(() => {
    if (!isBrowser()) return

    const syncOfflineState = (): void => {
      setIsOffline(window.navigator.onLine === false)
    }

    const handleOffline = (): void => {
      setIsOffline(true)
    }

    const handleOnline = (): void => {
      setIsOffline(false)
      showSnackbar('Back online. You can continue.')
    }

    syncOfflineState()

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)

    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  

  function triggerChatScrollToBottomForOwnSend(): void {
    setChatScrollToBottomSignal(Date.now())
  }

  function sortedDishesForStorage(items: DemoDish[]): DemoDish[] {
    return sortCatalogDishesForStorage(items)
  }

  function sortedHomeDishesForDisplay(items: DemoDish[]): DemoDish[] {
    return sortCatalogHomeDishesForDisplay(items)
  }

  async function ensureDishEntityLoaded(dishIdInput: string | null | undefined): Promise<DemoDish | null> {
    const dishId = String(dishIdInput || '').trim()

    if (!dishId) return null

    const cachedDish = getDishEntityById(dishId)

    if (cachedDish) return cachedDish

    const items = await repository.fetchDishesByIds(storeId, [dishId])
    const dish = items[0] || null

    if (dish) {
      mergeDishEntities([dish])
    }

    return dish
  }

  function dishIdsFromItems(itemsInput: DemoDish[]): string[] {
    return catalogDishIdsFromItems(itemsInput)
  }

  function removeDishIdFromList(currentIds: string[], dishIdInput: string | null | undefined): string[] {
    return removeCatalogDishIdFromList(currentIds, dishIdInput)
  }

  function removeDishEntityById(dishIdInput: string | null | undefined): void {
    const dishId = String(dishIdInput || '').trim()

    if (!dishId) return

    setDishEntitiesById(current => removeCatalogEntityById(current, dishId))
  }

  useShowcaseBusinessCacheHydration({
    currentScreenRef,
    appointmentCacheScope,
    businessCloudAppliedRef,
    clientId,
    previewMode: input.previewMode,
    announcementCloudLoadedStoreRef,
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
    setAppointmentRequests,
    hydrateAppointmentLinkedDishesFromRequests,
    computeAnnouncementsEntryDot: items => computeAnnouncementsEntryDot(items)
  })

  function getAdminEditableDishById(dishIdInput: string | null | undefined): DemoDish | null {
    return getAdminEditableCatalogItemById(dishIdInput, adminItemIds, dishes, dishEntitiesById)
  }

  function dishesFromIds(idsInput: string[]): DemoDish[] {
    return catalogItemsFromIds(idsInput, dishEntitiesById)
  }

  async function pickAndUploadImageWithVariants(input: {
    bucket: 'dish' | 'store' | 'announcement'
    pathPrefix: string
    file: File | Blob
    fileName?: string | null
    contentType?: string | null
  }): Promise<UploadedShowcaseImage | null> {
    return runShowcaseCloudImageUploadWithVariants({
      storeId,
      repository,
      guardOfflineWriteOperation,
      ensureValidMerchantSessionLoadedForCloud,
      merchantSessionEnsureSnackbarMessage,
      showSnackbar,
      retryMerchantCloudOperationAfterAuthRefresh
    }, input)
  }

  function setPendingShowcasePushRoute(route: PendingShowcasePushRoute | null): void {
    pendingPushRouteRef.current = route
    setPendingPushRoute(route)
  }

  async function consumePendingPushRouteAfterAuthRestore(): Promise<void> {
    await consumePendingPushRouteAfterAuthRestoreInBootstrap({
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
    })
  }

  function openDetail(dishId: string): void {
    const id = dishId.trim()

    if (!id) return

    const openResolvedDetail = (dish: DemoDish): void => {
      if (screen !== ShowcaseScreens.Detail) {
        detailBackTargetRef.current = screen
      }

      const clickedDish = {
        ...dish,
        clickCount: Math.max(0, Number(dish.clickCount || 0) + 1)
      }

      setDishes(current => current.map(item => {
        if (item.id !== id) return item

        return {
          ...item,
          clickCount: Math.max(0, Number(item.clickCount || 0) + 1)
        }
      }))

      mergeDishEntities([clickedDish])
      void repository.incrementDishClickCount(storeId, id)

      setSelectedDishId(id)
      setDetailImageIndex(0)
      setStatusMessage(null)
      setPreviousScreen(screen)
      setScreen('Detail')
    }

    const cachedDish = getDishEntityById(id)

    if (cachedDish) {
      openResolvedDetail(cachedDish)
      // Refresh the displayed item without delaying navigation or replacing local edits.
      void repository.fetchDishesByIds(storeId, [id]).then(items => {
        const latest = items[0]
        if (!latest || latest.isHidden) return
        setDishEntitiesById(current => {
          const existing = current[id]
          if (!existing || existing.dirty || Number(existing.updatedAt || 0) > Number(latest.updatedAt || 0)) return current
          return { ...current, [id]: { ...latest, clickCount: Math.max(existing.clickCount || 0, latest.clickCount || 0) } }
        })
      }).catch(() => {})
      return
    }

    void ensureDishEntityLoaded(id).then(dish => {
      if (!dish) {
        setStatusMessage('Item is no longer available.')
        return
      }

      openResolvedDetail(dish)
    })
  }

  function backToHome(): void {
    if (
      screen === ShowcaseScreens.Chat ||
      screen === ShowcaseScreens.ChatSearchResults ||
      screen === ShowcaseScreens.ChatMedia
    ) {
      stopChatPolling()
      stopChatDbObserve()

      const selectedCleared = exitSelectionInDomain(buildCurrentChatDomainState())
      const findCleared = closeFindInDomain(selectedCleared)
      const jumpCleared = clearJumpOnExit(findCleared)

      applyChatDomainInteractionState(jumpCleared)
      setChatSearchResults([])
      setChatMediaPreviewUrls([])
      setChatMediaPreviewIndex(0)

      void refreshChatEntryDotOnce()
    }

    snapshotCurrentChatContext()
    void restoreClientChatContext()

    setFocusedAnnouncementId(null)
    setLoginError(null)
    setPreviousScreen(screen)
    setScreen(ShowcaseScreens.Home)
  }

  function closeToHome(): void {
    if (screen === ShowcaseScreens.AdminBookingSettings && bookingSettingsEditor.requestExit('home')) return
    if (screen === ShowcaseScreens.ChangePassword && isChangingPassword) return
    if (screen === ShowcaseScreens.AdminBookingDetails && merchantBookingEditor.requestExit({ kind: 'home' })) return
    if (screen === ShowcaseScreens.AdminBookingDetails) {
      setRescheduleDraft(null)
      setRescheduleError(null)
    }
    backToHome()
  }

  function openBookingProduct(id: string): void {
    setRescheduleDraft(null)
    setRescheduleError(null)
    openDetail(id)
  }

  function backFromDetail(): void {
    const target = detailBackTargetRef.current || ShowcaseScreens.Home

    setSelectedDishId(null)
    setDetailImageIndex(0)
    setPreviousScreen(ShowcaseScreens.Home)
    setStatusMessage('Back from detail pressed')
    setScreenBack(target)
  }

  function backFromChat(): void {
    const selectedCleared = exitSelectionInDomain(buildCurrentChatDomainState())
    const findCleared = closeFindInDomain(selectedCleared)
    const jumpCleared = clearJumpOnExit(findCleared)
    const target = chatBackTargetRef.current || ShowcaseScreens.Home
    const isReturningToChatSearchResults = target === ShowcaseScreens.ChatSearchResults

    stopChatPolling()
    stopChatDbObserve()

    markRuntimeConversationRecentlySeen(activeConversationId)
    setRuntimeChatVisible(false)
    postChatVisibilityToServiceWorker({
      visible: false,
      conversationId: activeConversationId,
      screen,
      clientId,
      chatRole: currentChatRole()
    })
    applyChatDomainInteractionState(jumpCleared)

    if (!isReturningToChatSearchResults) {
      setChatSearchResults([])
    }

    setChatMediaPreviewUrls([])
    setChatMediaPreviewIndex(0)

    if (isReturningToChatSearchResults) {
      setChatFindQuery(chatSearchQueryBeforeOpenRef.current)
      setPreviousScreen(chatBackTargetBeforeSearchRef.current || ShowcaseScreens.MerchantChatList)
      setScreenBack(ShowcaseScreens.ChatSearchResults)
      return
    }

    snapshotCurrentChatContext()

    if (target === ShowcaseScreens.MerchantChatList) {
      void restoreMerchantChatContext(activeConversationId)
    } else {
      void restoreClientChatContext()
      void refreshChatEntryDotOnce()
    }

    setScreenBack(target)
  }

  function backFromCustomerBookings(): void {
    setScreenBack(ShowcaseScreens.Home)
  }

  function backFromMerchantChatList(): void {
    stopMerchantChatListDbObserve()
    stopMerchantChatListPolling()
    setScreenBack(merchantChatListBackTargetRef.current)
  }

  function closeMerchantChatListToHome(): void {
    stopMerchantChatListDbObserve()
    stopMerchantChatListPolling()
    closeToHome()
  }

  function backFromChangePassword(): void {
    if (isChangingPassword) return
    setChangePasswordCurrentDraft('')
    setChangePasswordNewDraft('')
    setChangePasswordConfirmDraft('')
    setChangePasswordError(null)
    setChangePasswordSuccess(null)
    setScreenBack(changePasswordBackTargetRef.current)
  }

  function backFromAdmin(): void {
    if (
      screen === 'AdminItems' ||
      screen === 'AdminCategories' ||
      screen === 'AdminAnnouncementEdit'
    ) {
      setScreenBack('Admin')
      void refreshAdminHomeCloudState(false)
      return
    }

    if (screen === 'Admin') {
      snapshotCurrentChatContext()
      void restoreClientChatContext()
      setLoginError(null)
      setScreenBack('Home')
      return
    }

    snapshotCurrentChatContext()
    void restoreClientChatContext()
    setLoginError(null)
    setScreenBack('Home')
  }

  function backFromAdminEmployeeManager(): void {
    setScreenBack('Admin')
    void refreshAdminHomeCloudState(false)
  }

  function backFromAdminAppointmentManager(): void {
    setAppointmentsRefreshing(false)
    setScreenBack('Admin')
    void refreshAdminHomeCloudState(false)
  }

  function backToAdminFromEdit(): void {
    clearEditDraftLocalImages(storeId)

    itemEditorImageDraftDirtyRef.current = false
    setEditDishId(null)
    setEditDishImageUrls([])
    setSelectedDishId(null)
    setEditValidationError(null)
    setIsSavingEditDish(false)
    setIsBlockingEditDish(false)
    setStatusMessage(null)

    const target = previousScreen && previousScreen !== 'Edit'
      ? previousScreen
      : 'Admin'

    setPreviousScreen('Admin')
    setScreenBack(target)
  }

  function backFromAppointments(): void {
    const target = appointmentBackTargetRef.current
    const safeTarget = target === ShowcaseScreens.Appointments ? ShowcaseScreens.Home : target

    if (safeTarget === ShowcaseScreens.Detail) {
      if (!appointmentSourceDishId) {
        setScreenBack(ShowcaseScreens.Home)
        setPreviousScreen(ShowcaseScreens.Home)
        return
      }
      setSelectedDishId(appointmentSourceDishId)
      detailBackTargetRef.current = appointmentDetailBackTargetRef.current
      setPreviousScreen(appointmentDetailBackTargetRef.current)
    } else {
      setPreviousScreen(ShowcaseScreens.Home)
    }
    setScreenBack(safeTarget)
  }

  function handleShowcaseBack(): boolean {
    if (screen === ShowcaseScreens.AdminBookingSettings && bookingSettingsEditor.requestExit('back')) return true
    if (screen === ShowcaseScreens.AdminBookingDetails && merchantBookingEditor.requestExit({ kind: 'back' })) return true
    if (screen === ShowcaseScreens.CustomerBookingDetails || screen === ShowcaseScreens.AdminBookingDetails) {
      setScreenBack(screen === ShowcaseScreens.CustomerBookingDetails
        ? ShowcaseScreens.CustomerBookings : ShowcaseScreens.AdminAppointmentManager)
      setBookingDetailsItem(null)
      setRescheduleDraft(null)
      setRescheduleError(null)
      return true
    }
    if (screen === ShowcaseScreens.StoreProfileView || screen === ShowcaseScreens.Login) {
      setScreenBack(ShowcaseScreens.Home)
      return true
    }
    if (screen === 'AdminCloudRenewal') {
      setScreenBack('Admin')
      void refreshAdminHomeCloudState(false)
      return true
    }
    return handleShowcaseBackInBootstrap({
      screen,
      backFromDetail,
      backFromAppointments,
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
    })
  }

  function updateChatDraftPersistence(
    nextDraft: string,
    nextImageUrls = chatDraftImageUrls,
    nextProduct = chatPendingProduct,
    nextQuotedMessageId = chatQuotedMessageId,
    nextAppointment = chatPendingAppointment
  ): void {
    writeChatDraft({
      storeId,
      conversationId: activeConversationId,
      draft: nextDraft,
      draftImageUrls: nextImageUrls,
      pendingProduct: nextProduct,
      pendingAppointment: nextAppointment,
      quotedMessageId: nextQuotedMessageId
    })
  }

  function openChangePasswordPage(): void {
    changePasswordBackTargetRef.current = screen

    setPreviousScreen(screen)
    setChangePasswordCurrentDraft('')
    setChangePasswordNewDraft('')
    setChangePasswordConfirmDraft('')
    setChangePasswordError(null)
    setChangePasswordSuccess(null)
    setIsChangingPassword(false)
    setScreen('ChangePassword')
  }

  async function openMerchantChatList(): Promise<void> {
    if (!isAdminLoggedIn) {
      setPreviousScreen(screen)
      prepareLoginScreen(null)
      setScreen('Login')
      return
    }

    merchantChatListBackTargetRef.current = 'Admin'
    setPreviousScreen('Admin')
    setStatusMessage(null)
    setScreen('MerchantChatList')
  }

  async function openCustomerChatFromScreen(
    backTarget: ShowcaseScreenName,
    pendingProduct: ShowcaseChatProductShare | null = null,
    pendingAppointment: ShowcaseChatAppointmentShare | null = null
  ): Promise<void> {
    if (!clientId) {
      setStatusMessage('Connecting your guest session. Please try again shortly.')
      showSnackbar('Connecting your guest session. Please try again shortly.')
      return
    }
    chatBackTargetRef.current = backTarget
    setPreviousScreen(backTarget)

    snapshotCurrentChatContext()

    stopMerchantChatListPolling()
    stopMerchantChatListDbObserve()
    stopChatPolling()
    stopChatDbObserve()

    setChatMode('Client')
    setChatStatusMessage(null)
    setChatOpeningState(true)
    setRuntimeChatVisible(true)
    setScreen(ShowcaseScreens.Chat)

    try {
      await restoreClientChatContext(pendingProduct, pendingAppointment)
      setChatStatusMessage(null)
      await syncChat()
      startChatDbObserve()
      startChatPolling()
    } catch (error) {
      console.warn('[NDJC_CHAT] Failed to open customer chat.', {
        storeId,
        backTarget,
        error
      })
      setChatStatusMessage('Chat is temporarily unavailable. Please try again.')
    } finally {
      setChatOpeningState(false)
    }
  }

  function openChatFromBottomBar(): void {
    const backTarget = screen || ShowcaseScreens.Home
    const pendingProduct = screen === ShowcaseScreens.Detail
      ? buildPendingFromSelectedDish()
      : null

    void openCustomerChatFromScreen(backTarget, pendingProduct)
  }

  function openChatFromCustomerBooking(appointmentIdInput: string): void {
    const appointmentId = appointmentIdInput.trim()
    if (!appointmentId) return

    const item = customerAppointmentCards.find(appointment => appointment.id === appointmentId) ||
      appointmentCards.find(appointment => appointment.id === appointmentId) ||
      null

    if (!item) {
      setStatusMessage('Booking is unavailable.')
      return
    }

    const pendingAppointment = buildPendingAppointmentFromCard(item)

    void openCustomerChatFromScreen(
      ShowcaseScreens.CustomerBookings,
      null,
      pendingAppointment
    )
  }

  function openNewDishScreen(): void {
    startNewDish()
  }

  function openMap(url: string): void {
    const clean = url.trim()
    if (isBrowser() && clean) {
      window.open(clean, '_blank', 'noopener,noreferrer')
    }
  }

  function openWebsite(url: string): void {
    const clean = url.trim()
    if (isBrowser() && clean) {
      window.open(clean, '_blank', 'noopener,noreferrer')
    }
  }

  function applyPriceRangeFromDrafts(
    minDraft: string,
    maxDraft: string,
    setMin: (value: number | null) => void,
    setMax: (value: number | null) => void
  ): void {
    const min = minDraft.trim() ? Number(minDraft) : null
    const max = maxDraft.trim() ? Number(maxDraft) : null

    const validMin = min != null && Number.isFinite(min) ? min : null
    const validMax = max != null && Number.isFinite(max) ? max : null

    if (validMin != null && validMax != null && validMin > validMax) {
      setMin(validMax)
      setMax(validMin)
      return
    }

    setMin(validMin)
    setMax(validMax)
  }

  function isBrowserOfflineNow(): boolean {
    if (typeof navigator === 'undefined') return false
    return navigator.onLine === false
  }

  const getShowcaseCloudLifecycleContext = (): ShowcaseCloudLifecycleContext => ({
    hasExpandedAnnouncementWindow,
    currentScreenRef,
    appointmentCacheScope,
    businessCloudAppliedRef,
    isAdminLoggedIn,
    sortedDishesForStorage,
    sortedHomeDishesForDisplay,
    mergeDishEntities,
    setDishEntitiesById,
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
    announcementCloudLoadedStoreRef,
    setAppointmentRequests,
    setStatusMessage,
    loadingSeqRef,
    screen,
    merchantSession,
    activeConversationId,
    chatPollingEnabled,
    chatEntryPollingEnabled,
    storeId,
    loadFromCloudRunningRef,
    setIsLoading,
    setIsCloudLoading,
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
    setCloudStatus,
    setStorePwaProfileCloud,
    setIsWriteAllowed,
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
    applyCloudAppointmentSettings,
    chatRepository,
    refreshMerchantChatListInternal,
    setMerchantChatThreads,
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
    homeMainRefreshInFlightRef,
    loadFromCloud,
    applySyncOverviewFromPendingOperations,
    showSnackbar,
    merchantSessionEnsureSnackbarMessage,
    markPendingSyncing,
    removePendingSync,
    uploadDishImageIfNeeded,
    retryMerchantCloudOperationAfterAuthRefresh,
    removeDishIdFromList,
    dishesFromIds,
    dishes,
    removeDishEntityById,
    setAdminSelectedDishIds,
    setEditDishId,
    setAppointmentSourceDishId,
    buildCloudStoreProfileFromDraft,
    adminAnnouncementDraftItems,
    currentAppointmentSettingsForCloud,
    markPendingSyncFailed,
    pendingSyncOperationsRef,
  })

  const loadFromCloud = useCallback(async (reason: ShowcaseRetryOp = ShowcaseRetryOps.LoadFromCloud): Promise<void> => runShowcaseLoadFromCloud(getShowcaseCloudLifecycleContext(), reason), [
    chatRepository,
    clientId,
    input.previewMode,
    isAdminLoggedIn,
    merchantSession,
    pendingSyncOperations.length,
    repository,
    screen,
    selectedCategory,
    selectedDishId,
    storeId,
    syncErrorMessage
  ])

  const refreshHomeMainData = useCallback(async (): Promise<boolean> => {
    const sequence = homeSearchRequestSeqRef.current
    const canReuseHomePage = !isAdminLoggedIn && !hasActiveHomeFilters && currentScreenRef.current === 'Home'
    let completed = false
    await runShowcaseRefreshHomeMainData({
      ...getShowcaseCloudLifecycleContext(),
      fetchInitialHomeCatalogPage: canReuseHomePage
        ? () => fetchHomeDishesFilteredPage(currentHomeDishCloudFilters(), 0, true)
        : undefined,
      completeInitialHomeCatalogPage: (itemCount: number) => {
        if (!canReuseHomePage || sequence !== homeSearchRequestSeqRef.current || currentScreenRef.current !== 'Home') return false
        setHomePagination(buildCatalogFirstPagePaginationState(itemCount, SHOWCASE_PAGE_SIZE.homeDishes))
        setHomeCatalogResolved(true)
        refreshHomeFilterMetadata()
        completed = true
        return true
      }
    })
    return completed
  }, [
    hasActiveHomeFilters,
    isAdminLoggedIn,
    merchantSession,
    pendingSyncOperations.length,
    repository,
    screen,
    selectedCategory,
    selectedDishId,
    storeId,
    syncErrorMessage
  ])

  const notificationBadgeEpochRef = useRef({ announcement: 0, booking: 0 })
  const lastAnnouncementBadgeRefreshRef = useRef(0)

  const refreshHomeBadgeData = useCallback(async (): Promise<void> => {
    if (!clientId || homeBadgeRefreshInFlightRef.current || document.visibilityState !== 'visible' || navigator.onLine === false) return

    homeBadgeRefreshInFlightRef.current = true

    ndjcTrace('ENTER refreshHomeBadgeData', {
      screen,
      isAdminLoggedIn,
      storeId
    })

    try {
      await Promise.allSettled([
        refreshChatEntryDotOnce(),
        refreshBookingsEntryDotOnce(),
        Date.now() - lastAnnouncementBadgeRefreshRef.current >= 60000
          ? (lastAnnouncementBadgeRefreshRef.current = Date.now(), refreshAnnouncementsEntryDotOnce())
          : Promise.resolve()
      ])
    } finally {
      ndjcTrace('EXIT refreshHomeBadgeData', {
        screen,
        isAdminLoggedIn,
        storeId
      })

      homeBadgeRefreshInFlightRef.current = false
    }
  }, [
    clientId,
    isAdminLoggedIn,
    screen,
    storeId
  ])

  const {
    ensureLoaded,
    refreshAdminHomeCloudState,
    tryLoadFromCloud,
    loadFromSources,
    retryLast,
  } = useShowcaseBootstrapModule({
    merchantBookingToday,
    hasExpandedAnnouncementWindow,
    adminHomeRefreshInFlightRef,
    adminHomeRefreshScopeRef,
    applyAdminPendingAppointmentCount,
    applyAdminUnreadConversationCount,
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
    refreshStoreProfile: () => refreshStoreProfile(),
    replaceDishPendingSyncOperations,
    repository,
    retryPendingSync: () => retryPendingSync(),
    screen,
    sortedDishesForStorage,
    selectedCategory,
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
    storeId
  }, {
    hasLoadedInitialCloudRef, currentScreenRef, refreshHomeMainData, refreshHomeBadgeData,
    refreshCurrentPage: () => refreshCurrentPageRef.current(),
    hasBusinessCloudApplied: () => businessCloudAppliedRef.current === storeId
  })

  const recoverShowcaseAfterLifecycleResume = useCallback(async (
    source: 'app-start' | 'foreground' | 'online' | 'manual'
  ): Promise<void> => {
    await recoverShowcaseAfterLifecycleResumeInBootstrap(source, {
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
      refreshCurrentPageRef,
    })
  }, [
    adminItemsAppliedMaxPrice,
    adminItemsAppliedMinPrice,
    adminItemsFilterDiscountOnly,
    adminItemsFilterDepositOnly,
    adminItemsFilterHiddenOnly,
    adminItemsFilterRecommended,
    adminItemsSearchQuery,
    adminItemsSelectedCategory,
    adminItemsSortMode,
    filterOnSaleOnly,
    filterRecommendedOnly,
    homeAppliedMaxPrice,
    homeAppliedMinPrice,
    refreshHomeBadgeData,
    searchQuery,
    selectedCategory,
    selectedTags,
    sortMode,
    storeId,
    tryLoadFromCloud
  ])

  const retryPendingSync = useCallback(async (): Promise<void> => runShowcaseRetryPendingSync(
    getShowcaseCloudLifecycleContext(), () => refreshCurrentPageRef.current(true)
  ), [
    adminAnnouncementDraftItems,
    appointmentAvailableHoursText,
    appointmentBookingWindowDays,
    appointmentClosedDays,
    appointmentMinimumNotice,
    appointmentSlotIntervalMinutes,
    appointmentsEnabled,
    dishes,
    loadFromCloud,
    merchantSession,
    pendingSyncOperations,
    repository,
    storeId
  ])

  useEffect(() => installShowcaseBootstrapRecovery({
      currentScreenRef,
      pendingSyncRetryInFlightRef,
      pendingSyncOperationsRef,
      applySyncOverviewFromPendingOperations,
      retryPendingSync,
      setSyncErrorMessage,
      setSyncOverviewState,
      recoverShowcaseAfterLifecycleResume,
      storeId,
      lastAppStartLifecycleRecoveryKeyRef,
    }), [
    recoverShowcaseAfterLifecycleResume,
    retryPendingSync,
    storeId
  ])

  function buildPendingFromSelectedDish(): ShowcaseChatProductShare | null {
    if (!selectedDish) return null

    return buildChatProductShareFromDish(selectedDish)
  }

  function clearAdminItemsSearchQuery(): void {
    setAdminItemsSearchQuery('')
  }

  async function confirmPendingDeleteCategory(): Promise<void> {
    await confirmDeleteCategory()
  }

  function dismissCategoryDeleteDialogs(): void {
    setAdminPendingDeleteCategory(null)
    setAdminCannotDeleteCategory(null)
  }

  const paymentAction = useCallback((action: string, payload?: Record<string, unknown>) => {
    if (!isWriteAllowed && !['status', 'deposit_status', 'deposit_snapshot', 'deposit_items', 'retry_refund', 'payment_accounts_status', 'paypal_account_status'].includes(action)) {
      return Promise.reject(new Error('This store is read-only.'))
    }
    return repository.bookingPaymentAction(storeId, action, payload)
  }, [repository, storeId, isWriteAllowed])
  const stripeAccounts = useShowcaseStripeAccountSettings(paymentAction, null)
  const paypalAccounts = useShowcasePaypalAccountSettings(paymentAction,
    screen === 'AdminPaymentSettings' && isAdminLoggedIn ? stripeAccountStatusScope(storeId, merchantSession?.authUserId || null) : null)
  const depositSettings = useShowcaseDepositConfiguration(paymentAction, screen, storeId,
    isAdminLoggedIn ? merchantSession?.authUserId || null : null)

  const [editDepositDraft, setEditDepositDraft] = useState<ServiceDepositDraft>(defaultServiceDepositDraft)
  const depositCurrency = depositSettings.status?.settings?.currency ?? 'usd'

  const editDishBaselineRef = useRef<string | null>(null)
  const editDishSourceRef = useRef<DemoDish | null>(null)

  function hasUnsavedEditDraft(): boolean {
    return dishEditFingerprint({
      name: editDishName,
      description: editDishDescription,
      category: editDishCategory,
      originalPrice: editDishOriginalPrice,
      discountPrice: editDishDiscountPrice,
      bookingDuration: editDishBookingDuration,
      bookingDepositRequired: editDishBookingDepositRequired,
      depositDraft: editDepositDraft,
      recommended: editDishRecommended,
      hidden: editDishHidden,
      images: editDishImageUrls
    }) !== (editDishBaselineRef.current ?? EMPTY_DISH_EDIT_FINGERPRINT)
  }

  

  

  

  function mergeRemoteAndLocal(remoteItems: DemoDish[], localItems: DemoDish[]): DemoDish[] {
    return mergeCatalogRemoteAndLocal(remoteItems, localItems)
  }

  const {
    currentHomeDishCloudFilters,
    currentAdminItemsCloudFilters,
    fetchHomeDishesFilteredPage,
    refreshHomeFilterMetadata,
    refreshHomeDishesFilteredFirstPage,
    refreshAdminItemsFilteredFirstPage,
    refreshAdminCategoriesData,
    buildShowcaseCatalogUiActions,
    confirmDeleteCategory,
    uploadDishImageIfNeeded,
    requestEditDishExit,
    openFavorites,
    closeFavorites,
    startNewDish,
  } = createShowcaseCatalogActions({
    catalogReadCacheRef,
    setAdminItemsLoading,
    setAdminCategoriesLoading,
    adminCategoriesRefreshInFlightRef,
    categoryWriteRuntimeRef,
    isMerchantLoggedInInStoreSession,
    merchantSession,
    selectedCategory,
    setCloudStatus,
    setIsWriteAllowed,
    currentScreenRef,
    itemEditorImageDraftDirtyRef,
    isSavingEditDish,
    isBlockingEditDish,
    editDishPendingExitTarget,
    hasUnsavedEditDraft,
    editDishBaselineRef,
    editDishSourceRef,
    categories,
    setEditDishPendingExitTarget,
    closeToHome,
    backToAdminFromEdit,
    setPendingSyncOperations,
    screen,
    homePagination,
    adminItemsPagination,
    setHomePagination,
    setAdminItemsPagination,
    adminItemIds,
    ShowcaseRetryOps,
    ShowcaseScreens,
    SyncOverviewStates,
    adminItemsPriceMaxDraft,
    adminItemsPriceMinDraft,
    adminItemsSearchDebounceTimerRef,
    adminItemsSearchRequestSeqRef,
    adminItemsCloudFiltersRef,
    adminPendingDeleteCategory,
    adminSelectedDishIds,
    adminVisibleDishes,
    applyPriceRangeFromDrafts,
    bindMerchantSessionToRepository,
    categorySubmittingAction,
    clearEditDraftLocalImages,
    cloudCategoriesToManualCategoryNames,
    createRemoteOnlyImageVariants,
    decorateCloudHomeResults,
    deleteAppOwnedLocalFileUri,
    dishIdsFromItems,
    dishes,
    dishesFromIds,
    editDishCategory,
    editDishDescription,
    editDishDiscountPrice,
    editDishBookingDuration,
    editDishBookingDepositRequired,
    editDepositDraft, setEditDepositDraft, depositCurrency, depositSettings,
    editDishId,
    editDishImageUrls,
    editDishName,
    editDishOriginalPrice,
    editDishRecommended,
    editDishHidden,
    getEditDishState: () => editDishState,
    ensureValidMerchantSessionLoadedForCloud,
    favoriteAddedAt,
    favoriteIds,
    favoriteSnapshots,
    favoritesPriceMaxDraft,
    favoritesPriceMinDraft,
    favoritesSelectedIds,
    getAdminEditableDishById,
    getDishEntityById,
    guardOfflineWriteOperation,
    homeDishCloudFiltersRef,
    homeDishIds,
    homePriceMaxDraft,
    homePriceMinDraft,
    homeSearchDebounceTimerRef,
    homeSearchRequestSeqRef,
    businessCloudAppliedRef,
    setHomeCatalogResolved,
    homeFilterMetadataRef,
    homeLoadMoreRequestRef,
    isAdminLoggedIn,
    isAppOwnedLocalFileUri,
    isBrowser,
    isLocalImageUri,
    isWriteAllowed,
    loadDishesFromStorage,
    manualCategories,
    merchantSessionEnsureFailureMessage,
    merchantSessionEnsureSnackbarMessage,
    mergeDishEntities,
    mergeRemoteAndLocal,
    normalizeSortMode,
    nowMillis,
    openDetail,
    parseHomePriceDraft,
    persistDishesLocally,
    persistFavoritesState,
    persistItemEditorDraftLocally,
    pickAndUploadImageWithVariants,
    validateShowcaseImageUploadFile,
    prepareLoginScreen,
    preserveFavoriteSnapshotsBeforeDishDelete,
    previousScreen,
    pushPendingSync,
    refreshAdminHomeCloudState,
    refreshFavoritesList,
    rememberLocalTempImage,
    removeDishEntityById,
    removeDishIdFromList,
    removePendingSync,
    replaceDishPendingSyncOperations,
    repository,
    resolveDishImages,
    retryMerchantCloudOperationAfterAuthRefresh,
    saveManualCategoriesToStorage,
    searchQuery,
    selectedTags,
    setAdminCannotDeleteCategory,
    setAdminItemIds,
    setAdminItemsAppliedMaxPrice,
    setAdminItemsAppliedMinPrice,
    setAdminItemsFilterDiscountOnly,
    setAdminItemsFilterDepositOnly,
    setAdminItemsFilterHiddenOnly,
    setAdminItemsFilterRecommended,
    setAdminItemsPriceMaxDraft,
    setAdminItemsPriceMinDraft,
    setAdminItemsSearchQuery,
    setAdminItemsSelectedCategory,
    setAdminItemsSortAscending,
    setAdminItemsSortMode,
    setAdminPendingDeleteCategory,
    setAdminSelectedDishIds,
    setAppointmentSourceDishId,
    setCategories,
    setCategorySubmittingAction,
    setDishEntitiesById,
    setDishes,
    setEditDishCategory,
    setEditDishDescription,
    setEditDishDiscountPrice,
    setEditDishBookingDuration,
    setEditDishBookingDepositRequired,
    setEditDishHidden,
    setEditDishId,
    setEditDishImageUrls,
    setEditDishName,
    setEditDishOriginalPrice,
    setEditDishRecommended,
    setEditValidationError,
    setEditImageUploadError,
    setFavoritesAppliedMaxPrice,
    setFavoritesAppliedMinPrice,
    setFavoritesFilterOnSaleOnly,
    setFavoritesFilterRecommendedOnly,
    setFavoritesPriceMaxDraft,
    setFavoritesPriceMinDraft,
    setFavoritesQuery,
    setFavoritesSelectedCategory,
    setFavoritesSelectedIds,
    setFavoritesShowFilterMenu,
    setFavoritesShowPriceMenu,
    setFavoritesShowSortMenu,
    setFavoritesSortMode,
    setFilterOnSaleOnly,
    setFilterRecommendedOnly,
    setHomeAppliedMaxPrice,
    setHomeAppliedMinPrice,
    setHomeDishIds,
    setHomePriceMaxDraft,
    setHomePriceMinDraft,
    setHomeShowFilterMenu,
    setHomeShowPriceMenu,
    setHomeShowSortMenu,
    setIsBlockingEditDish,
    setIsSavingEditDish,
    setLastRetryOp,
    setLastSyncAt,
    setPendingDeleteDishId,
    setPreviousScreen,
    setScreen,
    setScreenBack,
    setSearchQuery,
    setSelectedCategory,
    setSelectedDishId,
    setSelectedTags,
    setSortMode,
    setStatusMessage,
    setStoreMerchantSessionFromAuthSession,
    setSyncErrorMessage,
    setSyncOverviewState,
    showSnackbar,
    sortMode,
    sortedDishesForStorage,
    storeId,
    visibleDishesForUi,
    setHomeDishFilterRows,
    setHomeFilterMetadataResolved,
    isBrowserOfflineNow,
  })

  function onDetailImageIndexChanged(index: number): void {
    setDetailImageIndex(clampIndex(index, selectedDishImages.length))
  }

  const refreshCurrentPageRef = useRef<(background?: boolean) => Promise<void>>(async () => {})
  refreshCurrentPageRef.current = refresh

  async function refresh(background = false): Promise<void> {
    if (screen === 'AdminCloudRenewal') {
      await cloudRenewal.refresh()
      return
    }
    if (screen === ShowcaseScreens.Admin) {
      await refreshAdminHomeCloudState(true)
      return
    }

    if (screen === ShowcaseScreens.Home) {
      await refreshHomeDishesFilteredFirstPage(currentHomeDishCloudFilters(), undefined, true, background)
      void refreshHomeBadgeData()
      return
    }

    if (screen === ShowcaseScreens.AdminItems) {
      await refreshAdminItemsFilteredFirstPage(currentAdminItemsCloudFilters(), undefined, background)
      return
    }

    if (screen === ShowcaseScreens.CustomerBookings || screen === ShowcaseScreens.CustomerBookingDetails) {
      await refreshCustomerAppointmentsFromCloud(null, currentCustomerAppointmentCloudFilters(), background)
      return
    }

    if (screen === ShowcaseScreens.AdminAppointmentManager || screen === ShowcaseScreens.AdminBookingDetails) {
      if (background && screen === ShowcaseScreens.AdminAppointmentManager) setCalendarRefreshRevision(n => n + 1)
      await refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters(), background)
      return
    }
    if (screen === ShowcaseScreens.AdminBookingSettings && background) {
      const settings = await repository.fetchAppointmentSettings(storeId)
      if (settings && currentScreenRef.current === screen) applyCloudAppointmentSettings(settings)
      return
    }
    if (screen === ShowcaseScreens.AdminEmployeeManager && background) {
      setEmployeeRefreshRevision(n => n + 1)
      return
    }

    if (screen === ShowcaseScreens.AdminCategories) {
      await refreshAdminCategoriesData(background)
    } else if (screen === ShowcaseScreens.Announcements) {
      await refreshAnnouncements(background)
    } else if (screen === ShowcaseScreens.MerchantChatList) {
      await refreshMerchantChatListByUser()
    } else if (screen === ShowcaseScreens.Chat) {
      await refreshChatLatest()
    } else if (screen === ShowcaseScreens.ChatSearchResults) {
      await rebuildChatSearchResultsForQuery(chatFindQuery)
    } else if (screen === ShowcaseScreens.ChatMedia) {
      await loadInitialChatMediaItems()
    } else if (screen === ShowcaseScreens.StoreProfileView) {
      await refreshStoreProfile(background)
    } else if (screen === ShowcaseScreens.Favorites) {
      if (favoriteIds.length) {
        const items = await repository.fetchDishesByIds(storeId, favoriteIds, true)
        mergeDishEntities(items)
        refreshFavoritesList(items)
      }
    } else if (screen === ShowcaseScreens.Detail && selectedDishId) {
      const items = await repository.fetchDishesByIds(storeId, [selectedDishId], true)
      mergeDishEntities(items)
    }
    // Forms and settings retain their local drafts until explicitly saved or reopened.
  }

  

  
  

  
  

  

  function stopBookingsEntryPolling(): void {
    if (bookingsEntryPollingTimerRef.current != null && isBrowser()) {
      window.clearInterval(bookingsEntryPollingTimerRef.current)
      bookingsEntryPollingTimerRef.current = null
    }
  }

  function startHomeBadgePolling(intervalMillis = 10000): void {
    if (!isBrowser()) return

    const safeIntervalMillis = Math.max(5000, Math.round(intervalMillis))

    if (
      homeBadgePollingTimerRef.current != null &&
      homeBadgePollingIntervalMsRef.current === safeIntervalMillis
    ) {
      return
    }

    stopHomeBadgePolling()
    homeBadgePollingIntervalMsRef.current = safeIntervalMillis

    homeBadgePollingTimerRef.current = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshHomeBadgeData()
    }, safeIntervalMillis)
  }

  function stopHomeBadgePolling(): void {
    if (homeBadgePollingTimerRef.current != null && isBrowser()) {
      window.clearInterval(homeBadgePollingTimerRef.current)
      homeBadgePollingTimerRef.current = null
    }

    homeBadgePollingIntervalMsRef.current = 0
  }

  function startAdminHomePolling(intervalMillis = 60000): void {
    if (!isBrowser()) return

    const safeIntervalMillis = Math.max(5000, Math.round(intervalMillis))

    if (
      adminHomePollingTimerRef.current != null &&
      adminHomePollingIntervalMsRef.current === safeIntervalMillis
    ) {
      return
    }

    stopAdminHomePolling()
    adminHomePollingIntervalMsRef.current = safeIntervalMillis

    void refreshAdminHomeCloudState(false)

    adminHomePollingTimerRef.current = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshAdminHomeCloudState(false)
        void cloudStatusDisplay.refresh()
      }
    }, safeIntervalMillis)
  }

  function stopAdminHomePolling(): void {
    if (adminHomePollingTimerRef.current != null && isBrowser()) {
      window.clearInterval(adminHomePollingTimerRef.current)
      adminHomePollingTimerRef.current = null
    }

    adminHomePollingIntervalMsRef.current = 0
  }

  useEffect(() => installShowcaseBootstrapStartup({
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
    }), [])

  useEffect(() => {
    setStoreMerchantSessionFromAuthSession(merchantSession)
    bindMerchantSessionToRepository(repository)
  }, [merchantSession, repository])

  useEffect(persistStoreProfileDraft, [storeId, storeProfileDraft])

  useEffect(() => {
    updateChatDraftPersistence(chatDraft)
  }, [chatDraft, chatDraftImageUrls, chatPendingProduct, chatQuotedMessageId, activeConversationId])
  useShowcaseChatVisibilityEffects({
    screen,
    chatReadScopeRef,
    activeConversationId,
    activeConversationIdRef,
    clientId,
    chatMode,
    currentChatRole,
    startChatPolling,
    stopChatPolling,
    startChatDbObserve,
    stopChatDbObserve,
    syncChat,
    chatRepository,
    storeId,
    setMerchantChatThreads,
    acknowledgeVisibleClientConversation,
    refreshChatEntryDotOnce,
    refreshMerchantChatListSilently
  })
  useEffect(() => {
    if (screen !== ShowcaseScreens.Home) {
      stopHomeBadgePolling()
      return
    }

    return installShowcaseVisiblePolling({
      refresh: () => { void refreshHomeBadgeData() },
      start: () => startHomeBadgePolling(30000),
      stop: stopHomeBadgePolling
    })
  }, [screen, storeId, merchantSession, clientId])
  useEffect(() => {
    if (screen === 'MerchantChatList') {
      stopAdminHomePolling()
      startMerchantChatListDbObserve()
      const dispose = installShowcaseVisiblePolling({
        refresh: () => {},
        start: () => startMerchantChatListPolling(15000),
        stop: stopMerchantChatListPolling
      })
      return () => { dispose(); stopMerchantChatListDbObserve() }
    }

    if (screen === 'Admin') {
      stopMerchantChatListDbObserve()
      stopMerchantChatListPolling()
      return installShowcaseVisiblePolling({
        refresh: () => {},
        start: () => startAdminHomePolling(60000),
        stop: stopAdminHomePolling
      })
    }

    stopAdminHomePolling()
    stopMerchantChatListDbObserve()
    stopMerchantChatListPolling()
  }, [screen, storeId, merchantSession])

  function closeFavoritesPage(): void {
    closeFavorites()
  }

  const depositDish = screen === 'Detail' ? selectedDish : activeAppointmentDish
  const bookingDeposit = useShowcaseBookingDeposit(repository, storeId, clientId,
    screen === 'Detail' ? selectedDish?.id ?? null : appointmentSourceDishId,
    screen === 'Appointments' || screen === 'Detail' ? screen : null, depositDish?.bookingDepositQuote)
  const detailDeposit = bookingDeposit
  const {
    buildShowcaseBookingUiActions,
    saveAppointmentSettings,
    openAdminAppointmentManager,
    openCustomerBookings,
    openAppointmentFromSelectedDish,
    applyCloudAppointmentSettings,
    currentAppointmentSettingsForCloud,
    customerAppointmentDateChoices,
    customerAppointmentRuleSummary,
    customerAppointmentTimeOptions,
    filteredAdminAppointments,
    filteredCustomerAppointments,
    currentAdminAppointmentCloudFilters,
    currentCustomerAppointmentCloudFilters,
    appointmentFilterRowsToFutureDateOptions,
    appointmentFilterRowsToServiceOptions,
    refreshAdminAppointmentsFromCloud,
    refreshCustomerAppointmentsFromCloud,
    refreshBookingsEntryDotOnce,
    refreshAdminBookingBadge,
    markCustomerBookingsViewed,
    ensureAdminAppointmentPushTargetVisible,
    ensureCustomerAppointmentPushTargetVisible
  } = createShowcaseBookingActions({
    merchantBookingToday,
    notificationBadgeEpochRef,
    isWriteAllowed,
    mergeDishEntities,
    setUnavailableBookingDish,
    depositQuote: bookingDeposit.quote,
    depositQuoteCanAttempt: bookingDeposit.canAttempt,
    bookingItemVerified: bookingItemStatus === 'available',
    retryDepositQuote: bookingDeposit.retry,
    calendarRequestsRef,
    bookingListRequestSeqRef,
    bookingReadCacheRef,
    bookingDateCache: bookingDateCacheRef.current,
    appointmentCacheScope,
    invalidateBookingReadCaches,
    invalidateBookingCalendarCache,
    bookingMutationRef,
    bookingMutationStoreRef,
    isMountedRef,
    bookingSubmissionRef,
    rescheduleDraft,
    setRescheduleDraft,
    setRescheduleError,
    refreshReschedule,
    rescheduleUi,
    hasLoadedInitialCloudRef,
    ensureLoaded,
    prepareLoginScreen,
    currentChatRole,
    selectedDish,
    SHOWCASE_PAGE_SIZE,
    ShowcaseScreens,
    adminAppointmentsPagination,
    appointmentAdminDateFilter,
    appointmentAdminHistoryDateFilter,
    appointmentAdminServiceFilter,
    appointmentAdminEmployeeFilter,
    appointmentAdminStatusFilter,
    appointmentAvailableHoursText,
    appointmentBookingWindowDays,
    appointmentCards,
    appointmentClosedDays,
    appointmentCloudCancelledByFilterFromUi,
    appointmentCloudCancelledByNotFilterFromUi,
    appointmentCloudDateFiltersFromUi,
    appointmentCloudServiceFilterFromUi,
    appointmentCloudStatusFilterFromUi,
    appointmentContactDraft,
    appointmentCustomerDateFilter,
    appointmentCustomerServiceFilter,
    appointmentCustomerStatusFilter,
    appointmentDateDraft,
    appointmentDetailBackTargetRef,
    appointmentBackTargetRef,
    appointmentLocalDateKey,
    appointmentMinimumNotice,
    appointmentNameDraft,
    appointmentNoteDraft,
    appointmentRequests,
    appointmentServiceDraft,
    appointmentSettings,
    appointmentSlotIntervalMinutes,
    appointmentSourceDishId,
    appointmentStatusAlertKey,
    appointmentStatusSubmittingId,
    appointmentTimeDraft,
    appointmentsEnabled,
    appointmentsRefreshing,
    appointmentsStatusFromCloud,
    appointmentsStatusToCloud,
    bindMerchantSessionToRepository,
    canCustomerCancelAppointmentStatus,
    clientId,
    currentScreenRef,
    customerAppointmentCards,
    customerAppointmentDateOptions,
    customerAppointmentTimeOptionsForDate,
    bookingDateChoices,
    bookingTimeSlots,
    bookingTimeChoices,
    refreshBookingAvailability,
    customerAppointmentsPagination,
    defaultAppointmentSettings,
    detailBackTargetRef,
    encodeAppointmentPriceSnapshotFromDish,
    ensureDishEntityLoaded,
    ensureValidMerchantSessionLoadedForCloud,
    formatDateTimeText,
    formatShowcaseDateAndTimeParts,
    getDishEntityById,
    getDishTitle,
    guardOfflineWriteOperation,
    hydrateAppointmentLinkedDishesFromRequests,
    isAdminLoggedIn,
    isAdminLoggedInRef,
    isCustomerBookingAlertStatus,
    isMerchantLoggedInInStoreSession,
    loadAppointmentsFromStorage,
    loadSeenAppointmentStatusAlertKeys,
    merchantSessionEnsureFailureMessage,
    merchantSessionEnsureSnackbarMessage,
    mergeUniqueById,
    nowMillis,
    parseShowcaseDateInput,
    persistAppointmentsLocally,
    applyAdminPendingAppointmentCount,
    pruneBookingSeenWhenCompletePageLoaded,
    pushPendingSync,
    registerAppointmentClientPushDevice: (reason: string, force?: boolean) => registerAppointmentClientPushDevice(reason, force),
    removePendingSync,
    repository,
    resolveDishImage,
    retryMerchantCloudOperationAfterAuthRefresh,
    screen,
    setAdminAppointmentFilterRows,
    setAdminAppointmentsPagination,
    setAppointmentAdminDateFilter,
    setAppointmentAdminHistoryDateFilter,
    setAppointmentAdminServiceFilter,
    setAppointmentAdminEmployeeFilter,
    setAppointmentAdminStatusFilter,
    setAppointmentAvailableHoursText,
    setAppointmentBookingWindowDays,
    setAppointmentClosedDays,
    setAppointmentContactDraft,
    setAppointmentCustomerDateFilter,
    setAppointmentCustomerServiceFilter,
    setAppointmentCustomerStatusFilter,
    setAppointmentDateDraft,
    setAppointmentError,
    setAppointmentMinimumNotice,
    setAppointmentNameDraft,
    setAppointmentNoteDraft,
    setAppointmentRequests,
    setAppointmentServiceDraft,
    setAppointmentSettings,
    setAppointmentSettingsSubmitting,
    setAppointmentSlotIntervalMinutes,
    setAppointmentSourceDishId,
    setAppointmentStatusSubmittingId,
    setAppointmentSuccess,
    setAppointmentTimeDraft,
    setAppointmentsEnabled,
    setAppointmentsRefreshing,
    setBookingsEntryDotVisible: setBookingsEntryDotVisibleAndPersist,
    setCustomerAppointmentFilterRows,
    setCustomerAppointmentsPagination,
    setFocusedAdminAppointmentId,
    setFocusedCustomerAppointmentId,
    setPreviousScreen,
    setScreen,
    setStatusMessage,
    setStoreMerchantSessionFromAuthSession,
    showSnackbar,
    sortedAppointmentsForStorage,
    storeId
  })

  const lastMerchantBookingDay = useRef(merchantBookingToday)
  useEffect(() => {
    if (lastMerchantBookingDay.current === merchantBookingToday) return
    lastMerchantBookingDay.current = merchantBookingToday
    if (!isAdminLoggedIn) return
    void refreshAdminBookingBadge()
    if (screen === ShowcaseScreens.AdminAppointmentManager && appointmentAdminDateFilter === 'All' && !appointmentAdminHistoryDateFilter) {
      void refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters())
    }
  }, [merchantBookingToday, isAdminLoggedIn, screen, appointmentAdminDateFilter, appointmentAdminHistoryDateFilter, refreshAdminBookingBadge, refreshAdminAppointmentsFromCloud, currentAdminAppointmentCloudFilters])

  useEffect(() => {
    customerAppointmentsRefreshRef.current = async () => {
      await refreshCustomerAppointmentsFromCloud(null, currentCustomerAppointmentCloudFilters())
    }

    adminAppointmentsRefreshRef.current = async () => {
      await refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters())
    }

    return () => {
      customerAppointmentsRefreshRef.current = null
      adminAppointmentsRefreshRef.current = null
    }
  }, [
    appointmentAdminDateFilter,
    appointmentAdminHistoryDateFilter,
    appointmentAdminServiceFilter,
    appointmentAdminStatusFilter,
    appointmentCustomerDateFilter,
    appointmentCustomerServiceFilter,
    appointmentCustomerStatusFilter,
    currentAdminAppointmentCloudFilters,
    currentCustomerAppointmentCloudFilters,
    refreshAdminAppointmentsFromCloud,
    refreshCustomerAppointmentsFromCloud
  ])

  const {
    buildShowcaseAnnouncementUiActions,
    backFromAnnouncements,
    stopAnnouncementsEntryPolling,
    onAnnouncementPushArrived,
    requestAdminAnnouncementExit,
    openAdminAnnouncementPublisher,
    openAnnouncementsFromBottomBar,
    computeAnnouncementsEntryDot,
    shouldShowAnnouncementsEntryDot,
    shouldShowBookingsEntryDot,
    toPublishedAnnouncementEntity,
    getAdminDraftCardsForUi,
    refreshAnnouncementsEntryDotOnce,
    syncPublicAnnouncementsFromCloud,
    markAnnouncementPageViewed,
    refreshAnnouncements,
    hasUnsavedAdminAnnouncementDraft,
  } = createShowcaseAnnouncementActions({
    announcementReadCacheRef,
    announcementPushFocusRef,
    merchantSession,
    isAdminLoggedIn,
    notificationBadgeEpochRef,
    setPublicAnnouncementsLoading,
    clientId,
    setAnnouncementLoadError,
    announcementRetryTargetRef,
    announcementCloudLoadedStoreRef,
    announcementsEntryPollingTimerRef,
    setPendingShowcasePushRoute,
    pickAndUploadImageWithVariants,
    adminAnnouncementIsBlocking,
    adminAnnouncementPendingExitTarget,
    setAdminAnnouncementPendingExitTarget,
    closeToHome,
    SHOWCASE_PAGE_SIZE,
    SHOWCASE_PUBLISHED_ANNOUNCEMENTS_KEY,
    ShowcaseScreens,
    adminAnnouncementBodyDraft,
    adminAnnouncementComposerExpanded,
    adminAnnouncementCoverDraftUrl,
    adminAnnouncementDraftItems,
    adminAnnouncementEditingId,
    adminAnnouncementIsSubmitting,
    adminAnnouncementPreviewId,
    adminAnnouncementSelectedIds,
    adminAnnouncementsPagination,
    announcementClickCountInFlightRef,
    announcementListRequestsRef,
    announcementEditorRef,
    currentScreenRef,
    announcements,
    announcementsBackTargetRef,
    announcementsEntryDotVisible,
    bindMerchantSessionToRepository,
    bookingsEntryDotVisible,
    clearAdminAnnouncementDraftLocalImages,
    clearAdminAnnouncementEditorDraftLocally,
    createUuidLikeId,
    deleteAppOwnedLocalFileUri,
    ensureValidMerchantSessionLoadedForCloud,
    formatDateTimeText,
    guardOfflineWriteOperation,
    handleMerchantAuthExpiredIfNeeded,
    isAppOwnedLocalFileUri,
    isLocalImageUri,
    loadCountedAnnouncementClickIdsLocally,
    loadPublishedAnnouncementsLocally,
    loadViewedAnnouncementIdsLocally,
    merchantSessionEnsureFailureMessage,
    merchantSessionEnsureSnackbarMessage,
    mergeUniqueById,
    nowMillis,
    persistAdminAnnouncementEditorDraftLocally,
    persistPublishedAnnouncementsLocally,
    pruneAnnouncementMarksWhenCompletePageLoaded,
    publicAnnouncementsPagination,
    readJson,
    refreshAdminHomeCloudState,
    rememberLocalTempImage,
    removePendingSync,
    repository,
    retryMerchantCloudOperationAfterAuthRefresh,
    saveCountedAnnouncementClickIdsLocally,
    saveViewedAnnouncementIdsLocally,
    screen,
    seenAnnouncementIds,
    setAdminAnnouncementBodyDraft,
    setAdminAnnouncementComposerExpanded,
    setAdminAnnouncementCoverDraftUrl,
    setAdminAnnouncementDraftItems,
    setAdminAnnouncementEditingId,
    setAdminAnnouncementError,
    setAdminAnnouncementCoverUploadError,
    setAdminAnnouncementIsBlocking,
    setAdminAnnouncementIsSubmitting,
    setAdminAnnouncementPreviewId,
    setAdminAnnouncementSelectedIds,
    setAdminAnnouncementSubmittingAction,
    setAdminAnnouncementSuccess,
    setAdminAnnouncementsPagination,
    setAnnouncements,
    setAnnouncementsEntryDotVisible,
    setFocusedAnnouncementId,
    setUnavailableAnnouncementId,
    setPreviousScreen,
    setPublicAnnouncementsPagination,
    setPushTargetAnnouncementId,
    setScreen,
    setScreenBack,
    setSeenAnnouncementIds,
    setStatusMessage,
    setStoreMerchantSessionFromAuthSession,
    showSnackbar,
    storeId
  })

  const adminAnnouncementCards = useMemo<ShowcaseAnnouncementCard[]>(() => {
    return getAdminDraftCardsForUi()
  }, [adminAnnouncementDraftItems])

  
  

  

  function shouldShowChatEntryDot(): boolean {
    if (screen === ShowcaseScreens.Chat) {
      return false
    }

    return chatEntryDotVisible
  }

  

  

  const {
    registerChatClientPushDevice,
    registerAppointmentClientPushDevice,
    registerMerchantPushDevice,
    unregisterMerchantPushDevice
  } = useShowcasePushRegistration({
    storeId,
    clientId,
    screen,
    repository,
    merchantSession,
    isAdminLoggedIn,
    activeConversationId,
    activeConversationIdRef,
    currentChatRole
  })

  function normalizeChatPushTitleText(valueInput: string | null | undefined): string {
    const value = String(valueInput || '').replace(/\s+/g, ' ').trim()

    if (!value || value.toLowerCase() === 'null' || value.toLowerCase() === 'undefined') {
      return ''
    }

    return value
  }

  function resolveCustomerChatPushSenderName(conversationIdInput: string): string {
    const conversationId = String(conversationIdInput || '').trim()

    if (conversationId) {
      const thread = merchantChatThreads.find(item => item.conversationId === conversationId)
      const threadTitle = normalizeChatPushTitleText(thread?.title)

      if (threadTitle) return threadTitle
    }

    if (activeConversation?.id === conversationId) {
      const customerName = normalizeChatPushTitleText(activeConversation.customerName)

      if (customerName && customerName !== DEFAULT_CUSTOMER_NAME) return customerName

      const customerSeq = Number(activeConversation.customerSeq || 0)

      if (Number.isFinite(customerSeq) && customerSeq > 0) {
        return `Customer #${Math.trunc(customerSeq)}`
      }
    }

    return DEFAULT_CUSTOMER_NAME
  }

  async function resolveChatPushSenderName(senderRoleInput: string, conversationIdInput: string): Promise<string> {
    const senderRole = senderRoleInput.trim().toLowerCase()
    const conversationId = String(conversationIdInput || '').trim()

    if (senderRole === 'merchant') {
      return storeProfile?.displayName || storeProfileForUi.displayName || 'Store'
    }

    if (conversationId) {
      try {
        const merchantThreadTitle = normalizeChatPushTitleText(
          await chatRepository.resolveMerchantThreadPushDisplayName(storeId, conversationId)
        )

        if (
          merchantThreadTitle &&
          merchantThreadTitle !== 'New Customer' &&
          merchantThreadTitle !== DEFAULT_CUSTOMER_NAME
        ) {
          return merchantThreadTitle
        }
      } catch (error) {
      }
    }

    return resolveCustomerChatPushSenderName(conversationId)
  }

  async function handlePushRoute(routeInput: PendingShowcasePushRoute): Promise<void> {
    if (!clientId && ['customer', 'client'].includes(String(routeInput.openAs || '').toLowerCase())) {
      setPendingShowcasePushRoute(routeInput)
      return
    }
    await handleShowcasePushRouteInBootstrap(routeInput, {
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
    })
  }

  handlePushRouteRef.current = handlePushRoute

  useEffect(() => installShowcaseBootstrapPushRoutes({
      handlePushRouteRef,
      pushLocationSearchConsumedRef,
      announcementPushRoutesSeenRef,
    }), [storeId])

  
  
  

  

  

  

  

  function openProductFromChat(dishIdInput: string): void {
    const dishId = dishIdInput.trim()
    if (!dishId) return

    openDetail(dishId)
  }

  function setPendingProductForChat(product: ShowcaseChatProductShare | null): void {
    const result = applyPendingProductForChat({
      draftText: chatDraft,
      draftImageUris: chatDraftImageUrls,
      currentQuoteMessageId: chatQuotedMessageId,
      product
    })

    setChatPendingProduct(result.pendingProduct)
    setChatPendingAppointment(null)
    setChatQuotedMessageId(result.quoteMessageId)
    updateChatDraftPersistence(
      result.draftText,
      result.draftImageUris,
      result.pendingProduct,
      result.quoteMessageId,
      null
    )
  }

  function setPendingAppointmentForChat(appointment: ShowcaseChatAppointmentShare | null): void {
    const result = applyPendingAppointmentForChat({
      draftText: chatDraft,
      draftImageUris: chatDraftImageUrls,
      currentQuoteMessageId: chatQuotedMessageId,
      appointment
    })

    setChatPendingAppointment(result.pendingAppointment)
    setChatPendingProduct(null)
    setChatQuotedMessageId(result.quoteMessageId)
    updateChatDraftPersistence(
      result.draftText,
      result.draftImageUris,
      null,
      result.quoteMessageId,
      result.pendingAppointment
    )
  }

  function buildProductClipboardPayload(product: ShowcaseChatProductShare): string {
    return buildProductSharePayloadForClipboard(product)
  }

  function isProductAvailable(dishIdInput: string): boolean {
    const dish = getDishEntityById(dishIdInput)
    return Boolean(dish && !dish.isSoldOut && !dish.isHidden)
  }

  function resolvedStoreDisplayNameForChatSearch(): string {
    const name = String(storeProfileForUi.displayName || '').trim()

    return name || 'Store'
  }

  function resolvedCustomerDisplayNameForChatSearch(conversationIdInput: string | null | undefined): string {
    const conversationId = String(conversationIdInput || '').trim()

    if (!conversationId) {
      return activeConversation?.customerName?.trim() || DEFAULT_CUSTOMER_NAME
    }

    const fromMerchantThreads = merchantChatThreads
      .find(item => item.conversationId === conversationId)
      ?.title
      ?.trim()

    if (fromMerchantThreads) {
      return fromMerchantThreads
    }

    const fromMerchantSummaries = merchantThreadSummaries
      .find(item => item.conversationId === conversationId)
      ?.title
      ?.trim()

    if (fromMerchantSummaries) {
      return fromMerchantSummaries
    }

    if (conversationId === activeConversationId) {
      const fromActiveConversation = activeConversation?.customerName?.trim()

      if (fromActiveConversation) {
        return fromActiveConversation
      }
    }

    return DEFAULT_CUSTOMER_NAME
  }

  function resolvedSearchSenderLabelForEntity(
    message: ChatMessageEntity,
    thread: ChatThreadSummary | null | undefined
  ): string {
    const role = String(message.role || '').trim().toLowerCase()
    const currentRole = currentChatRole()

    if (currentRole === 'merchant') {
      if (role === 'merchant' || role === 'store') {
        return 'Me'
      }

      return resolvedCustomerDisplayNameForChatSearch(thread?.conversationId || message.conversationId)
    }

    if (role === 'client' || role === 'user' || role === 'customer') {
      return 'Me'
    }

    if (role === 'merchant' || role === 'store') {
      return resolvedStoreDisplayNameForChatSearch()
    }

    return role || 'Message'
  }

  function chatEntityToCloudMessage(entity: ChatMessageEntity): ChatMessage {
    return chatEntityToCloudMessageInDomain(entity, () => Date.now())
  }

  function buildChatQuotePreviewForSend(messageIdInput: string | null): string | null {
    return resolveChatQuotePreviewForSend({
      messageId: messageIdInput,
      messages: chatUiMessages
    })
  }

  function buildCurrentChatDomainState(): ShowcaseChatUiStateDomain {
    return buildShowcaseChatDomainState({ chat: chatRuntime, role: currentChatRole(), storeProfileForUi, chatUiMessages })
  }

  function buildChatProductClipboardPayload(product: ShowcaseChatProductShare): string {
    return buildProductClipboardPayload(product)
  }

  

  

  
  

  function resolveThreadForChatSearchResult(conversationIdInput: string): ChatThreadSummary | null {
    const conversationId = String(conversationIdInput || '').trim()

    if (!conversationId) return null

    return merchantChatThreads.find(thread => thread.conversationId === conversationId) || null
  }

  function buildChatSearchResultFromEntity(message: ChatMessageEntity): ChatSearchResult {
    const thread = resolveThreadForChatSearchResult(message.conversationId)
    return buildChatSearchResultFromEntityInDomain(
      message,
      resolvedSearchSenderLabelForEntity(message, thread)
    )
  }

  

  

  

  

  

  

  

  function chatOpenSearchResults(): void {
    snapshotCurrentChatContext()
    openChatSearchResults()
  }

  

  

  

  function chatUseProductCardAsPending(product: ShowcaseChatProductShare | null): void {
    setPendingProductForChat(product)
  }

  function saveChatPreviewImage(url: string): void {
    savePreviewImage(url)
  }

  function copyToClipboard(_label: string, value: string): void {
    const text = value.trim()
    if (!text) return

    if (isBrowser() && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => undefined)
      showSnackbar('Copied')
      return
    }

    if (isBrowser() && typeof document !== 'undefined') {
      const previousActiveElement = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null

      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.setAttribute('readonly', 'true')
      textarea.style.position = 'fixed'
      textarea.style.left = '0'
      textarea.style.top = '0'
      textarea.style.width = '1px'
      textarea.style.height = '1px'
      textarea.style.opacity = '0'
      textarea.style.pointerEvents = 'none'
      textarea.style.zIndex = '-1'

      document.body.appendChild(textarea)

      try {
        textarea.focus({ preventScroll: true })
      } catch {
        textarea.focus()
      }

      textarea.select()
      textarea.setSelectionRange(0, textarea.value.length)

      try {
        document.execCommand('copy')
      } catch {
      }

      document.body.removeChild(textarea)

      if (previousActiveElement) {
        try {
          previousActiveElement.focus({ preventScroll: true })
        } catch {
          previousActiveElement.focus()
        }
      }
    }

    showSnackbar('Copied')
  }

  function copyText(label: string, value: string): void {
    copyToClipboard(label, value)
  }

  const selectedDishDiscountInvalid = Boolean(editDishDiscountPrice.trim()) &&
    !Number.isFinite(Number(editDishDiscountPrice))

  const selectedDishOriginalPriceValue = Number(editDishOriginalPrice)
  const selectedDishDiscountPriceValue = Number(editDishDiscountPrice)

  const selectedDishDiscountGEPrice = Boolean(editDishDiscountPrice.trim()) &&
    Number.isFinite(selectedDishDiscountPriceValue) &&
    Number.isFinite(selectedDishOriginalPriceValue) &&
    selectedDishOriginalPriceValue > 0 &&
    selectedDishDiscountPriceValue >= selectedDishOriginalPriceValue

  const editDishCanSave = !isSavingEditDish && !isBlockingEditDish

  const activeProductForAppointment = appointmentProductFromDish(activeAppointmentDish)

  const dateFilterOptions = appointmentFilterRowsToFutureDateOptions(
    adminAppointmentFilterRows,
    appointmentAdminStatusFilter.trim() || 'All',
    appointmentAdminServiceFilter.trim() || 'All',
    merchantBookingToday
  )

  const customerDateFilterOptions = [
    ...appointmentFilterRowsToFutureDateOptions(
      customerAppointmentFilterRows,
      appointmentCustomerStatusFilter.trim() || 'All',
      appointmentCustomerServiceFilter.trim() || 'All'
    ),
    'History'
  ]

  const statusFilterOptions = ['All', 'Pending', 'Confirmed', 'Cancelled', 'Cancelled by customer', 'Completed', 'No-show']


  const adminServiceFilterOptions = ['All', ...Array.from(new Set([
    ...adminAppointmentFilterRows.map(row => row.serviceTitle.trim() || 'General appointment'),
    ...(appointmentAdminServiceFilter !== 'All' ? [appointmentAdminServiceFilter] : [])
  ])).sort((a, b) => a.localeCompare(b))]

  const selectedCustomerDateForServiceOptions = appointmentCustomerDateFilter.trim() || 'All'
  const selectedCustomerStatusForServiceOptions = appointmentCustomerStatusFilter.trim() || 'All'

  const customerServiceFilterOptions = Array.from(new Set([...appointmentFilterRowsToServiceOptions(
    customerAppointmentFilterRows,
    selectedCustomerDateForServiceOptions,
    selectedCustomerStatusForServiceOptions,
    null
  ), ...(appointmentCustomerServiceFilter !== 'All' ? [appointmentCustomerServiceFilter] : [])]))

  const filteredCustomerAppointmentCards = filteredCustomerAppointments()

  const filteredAdminAppointmentCards = filteredAdminAppointments()

  const storeProfileForUi = storeProfile || storeProfileFromCloud(storeProfileCloud)
  const storeProfileDraftForUi: ShowcaseStoreProfileDraft | null = storeProfileDraft
    ? {
        displayName: storeProfileDraft.displayName,
        tagline: storeProfileDraft.tagline,
        address: storeProfileDraft.address,
        businessHours: storeProfileDraft.businessHours,
        mapUrl: storeProfileDraft.mapUrl,
        isDirty: 'isDirty' in storeProfileDraft ? Boolean((storeProfileDraft as ShowcaseStoreProfileDraft).isDirty) : false
      }
    : null

  const {
    storeProfileActions,
    requestStoreProfileExit,
    openStoreProfileView,
    openStoreProfile,
    refreshStoreProfile,
    hasUnsavedStoreProfileDraft,
  } = createShowcaseStoreProfileActions({
    storeProfileRefreshRef,
    markStoreProfileDraftDirty,
    bottomNavigationActions,
    handleShowcaseBack,
    openMap,
    openWebsite,
    copyText,
    savePreviewImage,
    resetStoreProfileDraftDirty,
    storeProfileBackTargetRef,
    isSavingStoreProfile,
    isEditingStoreProfile,
    storeProfilePendingExitTarget,
    setStoreProfilePendingExitTarget,
    hasLoadedInitialCloudRef,
    ensureLoaded,
    closeToHome,
    setLastRetryOp,
    ShowcaseRetryOps,
    setIsRefreshingStoreProfile,
    repository,
    storeId,
    loadStoreProfileFromStorage,
    storeProfileFromCachedProfile,
    setStoreProfile,
    setStoreProfileServices,
    setStoreProfileExtraContacts,
    setStoreProfileCoverUrl,
    setStoreProfileLogoUrl,
    setDraftStoreProfileCoverUrl,
    setDraftStoreProfileLogoUrl,
    setDraftStoreProfileDescription,
    setDraftBusinessStatus,
    setDraftStoreProfileServices,
    setDraftStoreProfileExtraContacts,
    setStoreProfileDraft,
    storeProfileCloud,
    storeProfileEditVersionRef,
    storeProfileSaveInFlightRef,
    setIsEditingStoreProfile,
    screen,
    ShowcaseScreens,
    storeProfileDraftFromProfile,
    setStatusMessage,
    setSyncErrorMessage,
    storeProfileServices,
    storeProfileExtraContacts,
    storeProfileCoverUrl,
    storeProfileLogoUrl,
    parseJsonStringArray,
    parseExtraContacts,
    serializeServices,
    serializeExtraContacts,
    applyCloudStoreProfile,
    persistStoreProfileLocally,
    storeProfileDraft,
    setStoreProfileSaveError,
    setStoreProfileLogoUploadError,
    setStoreProfileCoverUploadError,
    draftStoreProfileExtraContacts,
    createId,
    draftStoreProfileServices,
    draftStoreProfileDescription,
    guardOfflineWriteOperation,
    setIsSavingStoreProfile,
    setStoreProfileSaveSuccess,
    isWriteAllowed,
    ensureValidMerchantSessionLoadedForCloud,
    merchantSessionEnsureFailureMessage,
    showSnackbar,
    merchantSessionEnsureSnackbarMessage,
    setStoreMerchantSessionFromAuthSession,
    bindMerchantSessionToRepository,
    draftStoreProfileLogoUrl,
    isLocalImageUri,
    createRemoteOnlyImageVariants,
    draftStoreProfileCoverUrl,
    nowMillis,
    retryMerchantCloudOperationAfterAuthRefresh,
    clearStoreProfileDraftLocalImages,
    storeProfileFromCloud,
    setStoreProfileCloud,
    writePersistedStoreProfileDraft,
    setLastSyncAt,
    removePendingSync,
    pushPendingSync,
    draftBusinessStatus,
    storeProfile,
    rememberLocalTempImage,
    isBrowser,
    pickAndUploadImageWithVariants,
    validateShowcaseImageUploadFile,
    isAppOwnedLocalFileUri,
    deleteAppOwnedLocalFileUri,
    storeProfileDraftForUi,
    setPreviousScreen,
    setScreen,
    setScreenBack,
  })

  const cloudStatusUi = cloudStatusToUi(cloudStatus?.storeId === storeId ? cloudStatus : null, storeId)
  const adminCloudStatusUi = cloudStatusToUi(cloudStatusDisplay.status, storeId) ?? {
    storeId, planLabel: '', canWrite: false, statusTone: 'muted' as const,
    statusLabel: cloudStatusDisplay.failed ? 'Unavailable' : 'Loading…',
    daysRemainingLabel: '—', serviceEndAtLabel: '—', deleteAtLabel: '—'
  }

  const syncNoticeLabel = formatSyncNoticeLabel(
    syncOverviewState,
    syncErrorMessage,
    pendingSyncOperations.length
  )

  const bottomBarState = {
    showAppointments: appointmentsEnabled,
    showChatDot: shouldShowChatEntryDot(),
    showBookingsDot: shouldShowBookingsEntryDot(),
    showAnnouncementsDot: shouldShowAnnouncementsEntryDot()
  }

  const offlineBannerMessage = useMemo(() => {
    if (!isOffline) {
      return null
    }

    const writeHeavyScreens: ShowcaseScreenName[] = [
      'Admin',
      'AdminItems',
      'AdminCategories',
      'Edit',
      'StoreProfile',
      'ChangePassword',
      'AdminAppointmentManager',
      'AdminBookingDetails',
      'AdminBookingSettings',
      'AdminPaymentSettings',
      'AdminCloudRenewal',
      'AdminEmployeeManager',
      'AdminAnnouncementEdit',
      'Chat',
      'Appointments'
    ]

    return writeHeavyScreens.includes(screen)
      ? 'Offline · Changes need a connection'
      : 'Offline · Viewing cached data'
  }, [isOffline, screen])

  const offlineStatus: ShowcaseOfflineStatusUi = {
    isOffline,
    bannerMessage: offlineBannerMessage
  }

  const resolveCatalogImage = useShowcaseCatalogImageAccess({
    storeId,
    merchantId: isAdminLoggedIn ? merchantSession?.authUserId || null : null,
    clientId,
    urls: [
      ...effectiveHomeDishesForUi.flatMap(catalogImageFieldUrls),
      ...adminVisibleDishes.flatMap(catalogImageFieldUrls),
      ...favoriteCards.flatMap(catalogImageFieldUrls),
      ...editDishImageUrls,
      ...selectedDishImages,
      ...customerAppointmentCards.flatMap(catalogImageFieldUrls),
      ...appointmentCards.flatMap(catalogImageFieldUrls),
      ...filteredAdminAppointmentCards.flatMap(catalogImageFieldUrls),
      ...[activeProductForAppointment, chatPendingProduct, chatPendingAppointmentWithImage].flatMap(item =>
        item ? catalogImageFieldUrls(item) : []),
      ...chatUiMessages.flatMap(message => [message.product, message.appointment, message.quoteDisplay?.product]
        .flatMap(item => item ? catalogImageFieldUrls(item) : [])),
      ...(bookingDetailsItem ? catalogImageFieldUrls(bookingDetailsItem) : [])
    ]
  })

  const homeState = { ...buildShowcaseHomeUiState({
    effectiveHomeDishesForUi: effectiveHomeDishesForUi.map(item => resolveCatalogImageFields(item, resolveCatalogImage)),
    selectedCategory,
    homeVisibleCategories,
    isLoading,
    isCloudLoading,
    statusMessage,
    snackbarMessage,
    storeProfileForUi,
    searchQuery,
    sortMode,
    filterRecommendedOnly,
    filterOnSaleOnly,
    homePriceMinDraft,
    homePriceMaxDraft,
    homeAppliedMinPrice,
    homeAppliedMaxPrice,
    allTags,
    selectedTags,
    homeShowSortMenu,
    homeShowFilterMenu,
    homeShowPriceMenu,
    bottomBarState,
    homePagination,
  }), isInitialLoading: !homeCatalogResolved && effectiveHomeDishesForUi.length === 0 }

  const loginState = buildShowcaseLoginUiState({
    recoveryMode, recoveryConfirm, recoveryNotice,
    isLoginLoading,
    loginError,
    loginUsernameDraft,
    loginPasswordDraft,
    loginRememberMeDraft,
    canLogin,
  })

  const rawDetailState = buildShowcaseDetailUiState({
    unavailable: unavailableBookingDish?.storeId === storeId && unavailableBookingDish.id === selectedDishId,
    statusMessage,
    bottomBarState,
    selectedDish,
    favoriteIds,
    selectedDishOriginalPrice,
    selectedDishHasDiscount,
    selectedDishDiscount,
    selectedDishImages,
    safeDetailImageIndex,
    detailImageIndex,
    appointmentsEnabled,
  })
  const detailState = { ...resolveCatalogImageFields(rawDetailState, resolveCatalogImage),
    imageUrls: rawDetailState.imageUrls.map(url => resolveCatalogImage(url) || ''),
    imageDisplayUrls: rawDetailState.imageDisplayUrls?.map(url => resolveCatalogImage(url) || ''),
    depositQuote: detailDeposit.quote, depositQuoteFailed: detailDeposit.failed && !detailDeposit.quote }

  const storeProfileState = buildShowcaseStoreProfileUiState({
    bottomBarState,
    isAdminLoggedIn,
    storeProfileForUi,
    storeProfileCloud,
    draftStoreProfileDescription,
    storeProfileServices,
    storeProfileExtraContacts,
    draftBusinessStatus,
    storePwaProfileCloud,
    assemblyAppName,
    assemblyMerchantEmail,
    assemblyPrivacyUrl,
    storeId,
    storeProfileLogoUrl,
    storeProfileCoverUrl,
    isEditingStoreProfile,
    storeProfileDraftForUi,
    draftStoreProfileLogoUrl,
    draftStoreProfileCoverUrl,
    draftStoreProfileServices,
    draftStoreProfileExtraContacts,
    storeProfileSaveError,
    storeProfileLogoUploadError,
    storeProfileCoverUploadError,
    isSavingStoreProfile,
    isRefreshingStoreProfile,
    statusMessage,
    storeProfileSaveSuccess,
    hasUnsavedStoreProfileDraft,
    storeProfilePendingExitTarget,
  })

  const favoritesState = buildShowcaseFavoritesUiState({
    bottomBarState,
    favoritesQuery,
    favoriteCards: favoriteCards.map(item => resolveCatalogImageFields(item, resolveCatalogImage)),
    favoritesSelectedIds,
    favoriteIds,
    favoritesSortMode,
    favoritesFilterRecommendedOnly,
    favoritesFilterOnSaleOnly,
    favoritesPriceMinDraft,
    favoritesPriceMaxDraft,
    favoritesAppliedMinPrice,
    favoritesAppliedMaxPrice,
    favoritesShowSortMenu,
    favoritesShowFilterMenu,
    favoritesShowPriceMenu,
    validFavoriteCategory,
    favoriteCategories,
    statusMessage,
    snackbarMessage,
  })

  const baseAppointmentsState = buildShowcaseAppointmentsUiState({
    appointmentsEnabled,
    activeProductForAppointment,
    appointmentServiceDraft,
    appointmentNameDraft,
    appointmentContactDraft,
    appointmentDateDraft,
    appointmentTimeDraft,
    appointmentNoteDraft,
    appointmentError,
    appointmentSuccess,
    appointmentSourceDishId,
    customerAppointmentDateChoices,
    customerAppointmentTimeOptions,
    appointmentsRefreshing,
    customerAppointmentRuleSummary,
    availabilityMessage,
    availabilityFailed,
  })
  const appointmentsState = {
    ...baseAppointmentsState,
    product: baseAppointmentsState.product ? resolveCatalogImageFields(baseAppointmentsState.product, resolveCatalogImage) : null,
    timeSlots: bookingTimeSlots,
    depositQuote: bookingDeposit.quote,
    depositQuoteFailed: bookingDeposit.failed && bookingDeposit.quote?.required !== false,
    depositQuoteLoading: bookingDeposit.loading,
    bookingItemStatus,
    canSubmit: baseAppointmentsState.canSubmit && bookingItemStatus === 'available' && !availabilityFailed && bookingDeposit.canAttempt,
  }

  const listLoading = screen === 'AdminItems' ? adminItemsLoading
    : screen === 'AdminCategories' ? adminCategoriesLoading
    : screen === 'AdminAppointmentManager' || screen === 'CustomerBookings' ? appointmentsRefreshing
    : screen === 'MerchantChatList' ? merchantChatListRefreshing
    : screen === 'Chat' ? chatIsOpening
    : screen === 'ChatSearchResults' ? chatSearchPagination.isLoadingMore
    : screen === 'ChatMedia' ? chatMediaPagination.isLoadingMore
    : screen === 'Announcements' ? publicAnnouncementsLoading : false
  const listHasData = screen === 'AdminItems' ? adminVisibleDishes.length > 0
    : screen === 'AdminCategories' ? adminCategories.length > 0
    : screen === 'AdminAppointmentManager' ? filteredAdminAppointmentCards.length > 0
    : screen === 'CustomerBookings' ? filteredCustomerAppointmentCards.length > 0
    : screen === 'MerchantChatList' ? merchantThreadSummaries.length > 0
    : screen === 'Chat' ? chatUiMessages.length > 0
    : screen === 'ChatSearchResults' ? chatSearchResults.length > 0
    : screen === 'ChatMedia' ? chatMediaItems.length > 0
    : screen === 'Announcements' ? announcementCards.length > 0 : false
  const listKey = storeId + ':' + screen + (screen === 'Chat' || screen === 'ChatMedia' || screen === 'ChatSearchResults'
    ? ':' + activeConversationId : '') + (screen === 'ChatSearchResults' ? ':' + chatFindQuery.trim() : '')
  const initialListLoading = useShowcaseInitialListLoading(listKey, listLoading, listHasData)

  const customerBookingsState = { ...buildShowcaseCustomerBookingsUiState({
    bottomBarState,
    appointmentsEnabled,
    filteredCustomerAppointmentCards,
    statusMessage,
    snackbarMessage,
    appointmentsRefreshing,
    appointmentStatusSubmittingId,
    focusedCustomerAppointmentId,
    customerDateFilterOptions,
    statusFilterOptions,
    customerServiceFilterOptions,
    appointmentCustomerDateFilter,
    appointmentCustomerStatusFilter,
    appointmentCustomerServiceFilter,
    customerAppointmentsPagination,
  }),
    initialListLoading,
    items: filteredCustomerAppointmentCards.map(item => resolveCatalogImageFields(item, resolveCatalogImage)),
    detailItem: screen === ShowcaseScreens.CustomerBookingDetails
      ? (() => { const item = customerAppointmentCards.find(item => item.id === bookingDetailsItem?.id) || bookingDetailsItem
        return item ? resolveCatalogImageFields(item, resolveCatalogImage) : null })() : null
  }

  const adminDetailItem = screen === ShowcaseScreens.AdminBookingDetails
    ? appointmentCards.find(item => item.id === bookingDetailsItem?.id) || bookingDetailsItem : null
  const merchantBookingEditor = useShowcaseMerchantBookingEditor(adminDetailItem, rescheduleUi, employeeId => {
    setRescheduleDraft(current => current ? { ...current, employeeId: employeeId || null } : null)
    setRescheduleError(null)
  })
  const bookingEditorStartedRef = useRef('')
  const adminAppointmentsState = { ...buildShowcaseAdminAppointmentsUiState({
    appointmentsEnabled,
    filteredAdminAppointmentCards: filteredAdminAppointmentCards.map(item => resolveCatalogImageFields(item, resolveCatalogImage)),
    statusMessage,
    snackbarMessage,
    appointmentsRefreshing,
    appointmentStatusSubmittingId,
    appointmentSettingsSubmitting,
    focusedAdminAppointmentId,
    appointmentBookingWindowDays,
    appointmentAvailableHoursText,
    appointmentSlotIntervalMinutes,
    appointmentClosedDays,
    appointmentMinimumNotice,
    appointmentSettings,
    dateFilterOptions,
    statusFilterOptions,
    adminServiceFilterOptions,
    appointmentAdminDateFilter,
    appointmentAdminStatusFilter,
    appointmentAdminServiceFilter,
    appointmentAdminEmployeeFilter,
    appointmentAdminHistoryDateFilter,
    adminAppointmentsPagination,
  }),
    bookingToday: merchantBookingToday,
    deviceBookingTimeZone,
    initialListLoading,
    detailItem: adminDetailItem ? resolveCatalogImageFields(adminDetailItem, resolveCatalogImage) : null,
    editor: merchantBookingEditor.state,
    settingsReadOnly: !isWriteAllowed,
    reschedule: rescheduleUi
  }

  const resolveAnnouncementImage = useShowcaseAnnouncementImageAccess({
    storeId,
    merchantId: isAdminLoggedIn ? merchantSession?.authUserId || null : null,
    urls: [
      ...announcementCards.flatMap(card => [card.coverUrl, card.cardCoverUrl, card.feedCoverUrl]),
      ...adminAnnouncementCards.flatMap(card => [card.coverUrl, card.cardCoverUrl, card.feedCoverUrl]),
      adminAnnouncementCoverDraftUrl
    ]
  })
  const displayAnnouncementCards = announcementCards.map(card => resolveAnnouncementCardImages(card, resolveAnnouncementImage))
  const displayAdminAnnouncementCards = adminAnnouncementCards.map(card => resolveAnnouncementCardImages(card, resolveAnnouncementImage))

  const announcementsState = { ...buildShowcaseAnnouncementsUiState({
    bottomBarState,
    storeProfileForUi,
    announcementCards: displayAnnouncementCards,
    isLoading,
    statusMessage,
    snackbarMessage,
    focusedAnnouncementId,
    unavailableAnnouncementId,
    announcementLoadError,
    publicAnnouncementsPagination,
  }), initialListLoading }

  
  
  
  
  

  const announcementEditState = buildShowcaseAnnouncementEditUiState({
    adminAnnouncementSelectedIds,
    adminAnnouncementComposerExpanded,
    adminAnnouncementCoverDraftUrl: resolveAnnouncementImage(adminAnnouncementCoverDraftUrl),
    adminAnnouncementBodyDraft,
    adminAnnouncementEditingId,
    adminAnnouncementError,
    adminAnnouncementSuccess,
    statusMessage,
    adminAnnouncementCoverUploadError,
    adminAnnouncementIsSubmitting,
    adminAnnouncementIsBlocking,
    adminAnnouncementSubmittingAction,
    adminAnnouncementCards: displayAdminAnnouncementCards,
    adminAnnouncementPreviewId,
    hasUnsavedAdminAnnouncementDraft,
    adminAnnouncementPendingExitTarget,
    adminAnnouncementsPagination,
  })

  

  const resolveChatImage = useShowcaseChatImageAccess({
    storeId,
    role: chatMode === 'Merchant' ? 'merchant' : 'user',
    identity: chatMode === 'Merchant' ? merchantSession?.authUserId || '' : clientId,
    urls: [
      ...chatUiMessages.flatMap(message => [
        ...message.imageUrls,
        ...(message.imageVariants || []).flatMap(variant => [
          variant.originalUrl, variant.largeUrl, variant.mediumUrl, variant.thumbUrl, variant.blurDataUrl
        ].filter((url): url is string => Boolean(url)))
      ]),
      ...chatMediaItems.map(item => item.url),
      ...chatMediaPreviewUrls
    ]
  })

  const chatState = buildShowcaseChatUiState({
    currentChatRole,
    merchantThreadSummaries,
    activeConversationId,
    storeProfileForUi,
    activeConversation,
    chatUiMessages,
    chatDraft,
    chatDraftImageUrls,
    chatPendingProduct,
    chatPendingAppointment,
    chatQuotedMessageId,
    chatIsSending,
    chatIsOpening,
    chatStatusMessage,
    snackbarMessage,
    chatPollingEnabled,
    chatEntryPollingEnabled,
    chatSelectedMessageIds,
    chatFindQuery,
    chatFindResultIds,
    chatFocusedMessageId,
    chatScrollToMessageId,
    chatScrollToMessageSignal,
    chatScrollToBottomSignal,
    chatFlashMessageId,
    chatFlashSignal,
    chatSearchResults,
    chatMediaItems,
    chatMediaPreviewUrls,
    chatMediaPreviewIndex,
    chatPinned,
    chatMessageWindow,
    chatMessagesPagination,
    chatSearchPagination,
    chatMediaPagination,
  })

  // Only display signed chat images. Keep the original references in messages and storage.
  const secureChatState = {
    ...chatState,
    scrollRestorePosition: chatScrollPositionRef.current?.restore &&
      chatScrollPositionRef.current.conversationId === activeConversationId
      ? chatScrollPositionRef.current.position
      : null,
    pendingProduct: chatState.pendingProduct ? resolveCatalogImageFields(chatState.pendingProduct, resolveCatalogImage) : null,
    pendingAppointment: chatPendingAppointmentWithImage ? resolveCatalogImageFields(chatPendingAppointmentWithImage, resolveCatalogImage) : null,
    composerQuoteDisplay: chatState.composerQuoteDisplay ? { ...chatState.composerQuoteDisplay,
      product: chatState.composerQuoteDisplay.product ? resolveCatalogImageFields(chatState.composerQuoteDisplay.product, resolveCatalogImage) : null
    } : chatState.composerQuoteDisplay,
    initialListLoading,
    messages: chatState.messages.map(message => ({
      ...message,
      product: message.product ? resolveCatalogImageFields(message.product, resolveCatalogImage) : null,
      appointment: message.appointment ? resolveCatalogImageFields(message.appointment, resolveCatalogImage) : null,
      quoteDisplay: message.quoteDisplay ? { ...message.quoteDisplay,
        product: message.quoteDisplay.product ? resolveCatalogImageFields(message.quoteDisplay.product, resolveCatalogImage) : null
      } : undefined,
      imageUrls: message.imageUrls.map(resolveChatImage).filter((url): url is string => Boolean(url)),
      mediaDisplay: message.mediaDisplay ? {
        ...message.mediaDisplay,
        thumbnailUrls: message.mediaDisplay.thumbnailUrls.map(resolveChatImage).filter((url): url is string => Boolean(url)),
        previewUrls: message.mediaDisplay.previewUrls.map(resolveChatImage).filter((url): url is string => Boolean(url)),
        blurDataUrls: message.mediaDisplay.blurDataUrls.map(resolveChatImage)
      } : undefined,
      imageVariants: message.imageVariants?.map(variant => ({
        originalUrl: resolveChatImage(variant.originalUrl),
        largeUrl: resolveChatImage(variant.largeUrl),
        mediumUrl: resolveChatImage(variant.mediumUrl),
        thumbUrl: resolveChatImage(variant.thumbUrl),
        blurDataUrl: resolveChatImage(variant.blurDataUrl)
      })) || null
    })),
    mediaItems: chatState.mediaItems.flatMap(item => {
      const url = resolveChatImage(item.url)
      return url ? [{ ...item, url }] : []
    }),
    mediaPreviewUrls: chatState.mediaPreviewUrls.map(url => resolveChatImage(url) || '')
  }

  const adminState: ShowcaseAdminUiState = {
    initialListLoading,
    snackbarMessage,
    isLoading,
    statusMessage,
    cloudStatus: adminCloudStatusUi,
    cloudStatusRefreshFailed: cloudStatusDisplay.failed,

    itemsSortMode: adminItemsSortMode,
    itemsSortAscending: adminItemsSortAscending,
    itemsSearchQuery: adminItemsSearchQuery,
    filterRecommended: adminItemsFilterRecommended,
    filterHiddenOnly: adminItemsFilterHiddenOnly,
    filterDiscountOnly: adminItemsFilterDiscountOnly,
    filterDepositOnly: adminItemsFilterDepositOnly,

    priceMinDraft: adminItemsPriceMinDraft,
    priceMaxDraft: adminItemsPriceMaxDraft,
    appliedMinPrice: adminItemsAppliedMinPrice,
    appliedMaxPrice: adminItemsAppliedMaxPrice,

    selectedCategory: adminItemsSelectedCategory,
    manualCategories,
    adminCategories,
    dishes: adminVisibleDishes.map(item => resolveCatalogImageFields(item, resolveCatalogImage)),
    pendingDeleteDishId,
    selectedDishIds: adminSelectedDishIds,

    storeProfile: storeProfileForUi,
    storeProfileDraft: storeProfileDraftForUi,
    isSavingStoreProfile,
    storeProfileSaveError,
    storeProfileSaveSuccess,

    pendingSyncCount: pendingSyncOperations.length,
    syncErrorMessage,
    syncOverviewState,
    syncNoticeLabel,

    adminUsernameDraft,
    adminPasswordDraft,

    pendingDeleteCategory: adminPendingDeleteCategory?.name || null,
    cannotDeleteCategory: adminCannotDeleteCategory,
    categorySubmittingAction,

    appointmentsEnabled,
    appointmentCount: appointmentRequests.length,
    pendingAppointmentCount: adminPendingAppointmentCountSnapshot,
    unreadMessageCount: adminUnreadMessageCountSnapshot,

    itemsPagination: pageStateForUi(adminItemsPagination)
  }

  

  

  

  

  

  

  

  

  

  

  

const editDishState = { ...buildShowcaseEditDishUiState({
    editValidationError,
    editDishName,
    editDishOriginalPrice,
    editDishDescription,
    editDishCategory,
    editDishImageUrls,
    editDishId,
    manualCategories,
    editDishDiscountPrice,
    editDishBookingDuration,
    editDishBookingDepositRequired,
    canEnableBookingDeposit: appointmentsEnabled && depositSettings.canEnable && Boolean(depositSettings.status?.settings?.enabled),
    editDishRecommended,
    editDishHidden,
    getDishEntityById,
    isSavingEditDish,
    isBlockingEditDish,
    statusMessage,
    selectedDishDiscountInvalid,
    selectedDishDiscountGEPrice,
    editImageUploadError,
    editDishCanSave,
    hasUnsavedEditDraft,
    editDishPendingExitTarget,
  }),
    imageDisplayUrls: editDishImageUrls.map(url => resolveCatalogImage(url) || url),
    depositMode: editDepositDraft.mode,
    depositInput: serviceDepositInput(editDepositDraft, depositCurrency),
    depositCurrency,
    depositDefaultText: depositSettings.status?.settings?.default_mode === 'percent'
      ? String(depositSettings.status.settings.default_value ?? 20) + '%'
      : formatDepositAmount(depositSettings.status?.settings?.default_value ?? (depositCurrency === 'jpy' ? 20 : 2000), depositCurrency) + ' ' + depositCurrency.toUpperCase(),
    depositPreviewText: (() => {
      const settings = depositSettings.status?.settings
      const amount = serviceDepositPreview(editDepositDraft, depositCurrency,
        Number(editDishDiscountPrice || editDishOriginalPrice), settings?.default_mode ?? 'fixed',
        settings?.default_value ?? (depositCurrency === 'jpy' ? 20 : 2000))
      return amount === null ? null : formatDepositAmount(amount, depositCurrency) + ' ' + depositCurrency.toUpperCase()
    })(),
    depositInvalid: Boolean(editDishBookingDepositRequired && depositSettings.status?.settings &&
      serviceDepositPreview(editDepositDraft, depositCurrency, Number(editDishDiscountPrice || editDishOriginalPrice),
        depositSettings.status.settings.default_mode ?? 'fixed', depositSettings.status.settings.default_value ?? 2000) === null)
  }

  const changePasswordState = buildShowcaseChangePasswordUiState({
    changePasswordCurrentDraft,
    changePasswordNewDraft,
    changePasswordConfirmDraft,
    isChangingPassword,
    changePasswordError,
    changePasswordSuccess,
  })

  const showcaseState: ShowcaseUiState = {
    dishes,
    manualCategories,
    adminCategories,
    selectedCategory,

    loginUsernameDraft,
    loginPasswordDraft,
    loginRememberMeDraft,

    changePasswordCurrentDraft,
    changePasswordNewDraft,
    changePasswordConfirmDraft,
    changePasswordError,
    changePasswordSuccess,

    screen: screen as ShowcaseScreen,
    isAdminLoggedIn,
    pendingDeleteDishId,
    adminEntryMode,

    isLoading,
    isCloudLoading,
    isSavingEditDish,
    isBlockingEditDish,
    statusMessage,
    snackbarMessage,
    cloudStatus: cloudStatusUi,
    editValidationError,
    editImageUploadError,
    loginError,

    selectedDish,
    detailImageIndex,
    favoriteIds,

    searchQuery,
    sortMode,
    adminItemsSortMode,
    adminItemsSearchQuery,
    adminItemsFilterRecommended,
    adminItemsFilterHiddenOnly,
    adminItemsFilterDiscountOnly,
    adminItemsFilterDepositOnly,
    adminItemsSortAscending,
    adminItemsPriceMinDraft,
    adminItemsPriceMaxDraft,
    adminItemsAppliedMinPrice,
    adminItemsAppliedMaxPrice,
    adminSelectedDishIds,

    favoritesQuery,
    favoritesSelectedIds,
    favoritesSortMode,
    favoritesFilterRecommendedOnly,
    favoritesFilterOnSaleOnly,
    favoritesPriceMinDraft,
    favoritesPriceMaxDraft,
    favoritesAppliedMinPrice,
    favoritesAppliedMaxPrice,
    favoritesShowSortMenu,
    favoritesShowFilterMenu,
    favoritesShowPriceMenu,
    favoritesSelectedCategory,
    favoriteCategories,

    filterRecommendedOnly,
    filterOnSaleOnly,

    homeShowSortMenu,
    homeShowFilterMenu,
    homePriceMinDraft,
    homePriceMaxDraft,
    homeAppliedMinPrice,
    homeAppliedMaxPrice,
    homeShowPriceMenu,

    adminUsernameDraft,
    adminPasswordDraft,
    adminPendingDeleteCategory: adminPendingDeleteCategory?.name || null,
    adminCannotDeleteCategory,
    categorySubmittingAction,

    selectedTags,

    syncOverviewState: syncOverviewState as SyncOverviewState,
    lastSyncAt,
    pendingSyncCount: pendingSyncOperations.length,
    syncErrorMessage,
    lastRetryOp,

    storeProfile: storeProfileForUi,
    storeProfileDraft: storeProfileDraftForUi,
    storeProfileDescription: storeProfileCloud?.description || '',
    storeProfileServices,
    storeProfileExtraContacts,
    storeProfileLogoUrl,
    storeProfileCoverUrl,
    draftStoreProfileDescription,
    draftStoreProfileServices,
    draftStoreProfileExtraContacts,
    draftStoreProfileLogoUrl,
    draftStoreProfileCoverUrl,
    draftBusinessStatus,
    isEditingStoreProfile,
    isSavingStoreProfile,
    isRefreshingStoreProfile,
    storeProfileSaveError,
    storeProfileLogoUploadError,
    storeProfileCoverUploadError,
    storeProfileSaveSuccess,

    chat: secureChatState,
    merchantChatThreads: merchantThreadSummaries,
    merchantChatListSearchQuery,
    merchantChatListRefreshing,
    merchantChatListInitialLoading: screen === 'MerchantChatList' && initialListLoading,
    merchantChatListPagination: pageStateForUi(
      merchantChatListSearchActive
        ? merchantChatListSearchPagination
        : merchantChatListPagination
    ),

    announcements: announcementCards,
    adminAnnouncementDraftItems: adminAnnouncementCards,
    adminAnnouncementComposerExpanded,
    adminAnnouncementCoverDraftUrl,
    adminAnnouncementBodyDraft,
    adminAnnouncementEditingId,
    adminAnnouncementSelectedIds,
    adminAnnouncementPreviewId,
    adminAnnouncementError,
    adminAnnouncementSuccess,
    adminAnnouncementCoverUploadError,
    adminAnnouncementIsSubmitting,
    adminAnnouncementIsBlocking,
    adminAnnouncementSubmittingAction,
    pushTargetAnnouncementId,

    appointmentsEnabled,
    appointments: appointmentCards as ShowcaseAppointment[],
    appointmentSourceDishId,
    appointmentProduct: activeProductForAppointment,
    appointmentServiceDraft,
    appointmentNameDraft,
    appointmentContactDraft,
    appointmentDateDraft,
    appointmentTimeDraft,
    appointmentNoteDraft,
    appointmentError,
    appointmentSuccess,
    appointmentsRefreshing,

    appointmentBookingWindowDays,
    appointmentAvailableHoursText,
    appointmentSlotIntervalMinutes,
    appointmentClosedDays,
    appointmentMinimumNotice,

    appointmentAdminDateFilter,
    appointmentAdminStatusFilter,
    appointmentAdminServiceFilter,
    appointmentAdminHistoryDateFilter,

    appointmentCustomerDateFilter,
    appointmentCustomerStatusFilter,
    appointmentCustomerServiceFilter
  }

  const showcaseWiring: ShowcaseUiWiring = createShowcaseUiWiring({
    uiState: showcaseState
  })

  const { homeActions, detailActions, favoritesActions, editDishActions, adminCatalogActions } = buildShowcaseCatalogUiActions({
    bottomNavigationActions,
    refresh,
    handleShowcaseBack,
    selectedDish,
    openCustomerChatFromScreen,
    buildPendingFromSelectedDish,
    selectedDishImages,
    onDetailImageIndexChanged,
    openAppointmentFromSelectedDish,
    savePreviewImage,
    clearAdminItemsSearchQuery,
    openNewDishScreen,
    pendingDeleteDishId,
    dismissCategoryDeleteDialogs,
    confirmPendingDeleteCategory,
  })

  const { loginActions, changePasswordActions } = buildShowcaseAuthUiActions({
    closeToHome,
    handleShowcaseBack,
  })

  const { appointmentsActions, customerBookingsActions, adminAppointmentsActions: bookingAdminActions } = buildShowcaseBookingUiActions({
    onOpenCustomerBookingDetails: item => {
      setBookingDetailsItem(item)
      setScreen(ShowcaseScreens.CustomerBookingDetails)
    },
    onOpenAdminBookingDetails: item => {
      setBookingDetailsItem(item)
      setScreen(ShowcaseScreens.AdminBookingDetails)
    },
    closeToHome,
    handleShowcaseBack,
    openDetail,
    bottomNavigationActions,
    copyText,
    setFocusedCustomerAppointmentId,
    openChatFromCustomerBooking,
    setFocusedAdminAppointmentId,
    openChatFromAppointment,
  })

  const [calendarRefreshRevision, setCalendarRefreshRevision] = useState(0)
  const [employeeRefreshRevision, setEmployeeRefreshRevision] = useState(0)
  const employeeCacheKey = showcaseReadKey(storeId, merchantSession?.authUserId ?? null, 'employees')
  const serviceCacheKey = showcaseReadKey(storeId, merchantSession?.authUserId ?? null, 'services')
  const bookingEmployeeCacheKey = showcaseReadKey(storeId, merchantSession?.authUserId ?? null, 'booking-employees')
  const loadBookingEmployees = useCallback(async () => {
    if (!isAdminLoggedIn || !merchantSession?.authUserId) throw new Error('Merchant login required.')
    const cache = employeeReadCacheRef.current
    const version = cache.version()
    const rows = await repository.loadBookingEmployees(storeId)
    cache.set(bookingEmployeeCacheKey, rows, version)
    return rows
  }, [isAdminLoggedIn, merchantSession?.authUserId, repository, storeId, bookingEmployeeCacheKey])
  const employeeManagement = useMemo(() => ({
    readCached: () => employeeReadCacheRef.current.get(employeeCacheKey) as import('@/contracts/showcase-ui/employees').ShowcaseEmployee[] | undefined,
    readCachedServices: () => employeeReadCacheRef.current.get(serviceCacheKey) as { id: string; name: string }[] | undefined,
    load: async () => {
      const cache = employeeReadCacheRef.current
      const version = cache.version()
      const rows = await repository.loadEmployees(storeId)
      cache.set(employeeCacheKey, rows, version)
      return rows
    },
    readCachedForBookings: () => isAdminLoggedIn && merchantSession?.authUserId
      ? (employeeReadCacheRef.current.get(bookingEmployeeCacheKey) ?? employeeReadCacheRef.current.get(employeeCacheKey)) as import('@/contracts/showcase-ui/employees').ShowcaseEmployee[] | undefined
      : undefined,
    loadForBookings: loadBookingEmployees,
    validate: employeeScheduleFieldErrors,
    loadServices: async () => {
      const cache = employeeReadCacheRef.current
      const version = cache.version()
      const services: { id: string; name: string }[] = []
      for (let offset = 0; ; offset += 200) {
        const page = await repository.fetchDishesPaged({ storeId, limit: 200, offset })
        services.push(...page.map(dish => ({ id: dish.id, name: dish.title || dish.name })))
        if (page.length < 200) {
          cache.set(serviceCacheKey, services, version)
          return services
        }
      }
    },
    save: async (employee: import('@/contracts/showcase-ui/employees').ShowcaseEmployee) => {
      if (!isWriteAllowed) throw new Error('This store is read-only.')
      const result = await repository.saveEmployee(storeId, employee)
      employeeReadCacheRef.current.clear()
      invalidateBookingCalendarCache()
      refreshBookingAvailability()
      return result
    },
    removalPlan: async (employee: import('@/contracts/showcase-ui/employees').ShowcaseEmployee) => {
      if (!isWriteAllowed) throw new Error('This store is read-only.')
      return repository.employeeRemovalPlan(storeId, employee)
    },
    remove: async (employee: import('@/contracts/showcase-ui/employees').ShowcaseEmployee) => {
      if (!isWriteAllowed) throw new Error('This store is read-only.')
      const result = await repository.removeEmployee(storeId, employee)
      employeeReadCacheRef.current.clear()
      invalidateBookingCalendarCache()
      refreshBookingAvailability()
      return result
    }
  }), [repository, storeId, isWriteAllowed, employeeCacheKey, serviceCacheKey, bookingEmployeeCacheKey, loadBookingEmployees, isAdminLoggedIn, merchantSession?.authUserId, invalidateBookingCalendarCache, refreshBookingAvailability])
  const paymentReturnHandled = useRef('')
  useEffect(() => {
    if (typeof window === 'undefined' || !clientId) return
    const url = new URL(window.location.href)
    const outcome = url.searchParams.get('ndjc_checkout')
    const bookingId = url.searchParams.get('booking_id')
    if (!outcome || !bookingId || paymentReturnHandled.current === bookingId) return
    paymentReturnHandled.current = bookingId
    url.searchParams.delete('ndjc_checkout')
    url.searchParams.delete('booking_id')
    window.history.replaceState(window.history.state, '', url.toString())
    let active = true
    void (async () => {
      try {
        if (outcome === 'cancel') {
          await refreshCustomerAppointmentsFromCloud()
          if (active) {
            setStatusMessage('Payment not completed. Check your bookings to continue or cancel.')
            setScreen(ShowcaseScreens.CustomerBookings)
          }
          return
        }
        if (outcome === 'success') {
          let paid = false
          for (let attempt = 0; attempt < 15 && active; attempt++) {
            const result = await repository.bookingPaymentAction(storeId, 'payment_status', { bookingId }, clientId) as
              { payment?: { state?: string } }
            if (result.payment?.state === 'paid') { paid = true; break }
            if (result.payment?.state !== 'awaiting') break
            await new Promise(resolve => window.setTimeout(resolve, 2000))
          }
          if (active) setStatusMessage(paid ? 'Deposit paid. Booking request sent.' : 'Payment is being checked. Check your bookings before paying again.')
        }
        if (active) {
          await refreshCustomerAppointmentsFromCloud()
          if (active) setScreen('CustomerBookings')
        }
      } catch {
        if (active) setStatusMessage('Unable to verify payment. Please check your bookings before paying again.')
      }
    })()
    return () => { active = false }
  }, [repository, storeId, clientId])

  useEffect(() => {
    if (!isAdminLoggedIn || typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (url.searchParams.get('ndjc_payments') !== '1') return
    url.searchParams.delete('ndjc_payments')
    window.history.replaceState(window.history.state, '', url.toString())
    setScreen('AdminPaymentSettings')
  }, [isAdminLoggedIn])
  const paymentSettingsActions = { paypal: paypalAccounts, accounts: stripeAccounts, readOnly: !isWriteAllowed, onBack: handleShowcaseBack, onBackToHome: closeToHome }
  const employeeManagerActions = {
    management: employeeManagement,
    refreshRevision: employeeRefreshRevision,
    readOnly: !isWriteAllowed,
    onBack: handleShowcaseBack,
    onBackToHome: closeToHome
  }
  const loadBookingCalendar = useCallback(async (range: BookingCalendarRange) => {
    if (!isAdminLoggedIn) throw new Error('Merchant login required.')
    const cache = calendarReadCacheRef.current
    const version = cache.version()
    const key = showcaseReadKey(storeId, merchantSession?.authUserId ?? null, range, appointmentSettings.employeeBookingEnabled)
    const [requests, employees] = await Promise.all([
      repository.fetchMerchantCalendarRequests(storeId, addCalendarDays(range.startDate, -1), range.endDate),
      appointmentSettings.employeeBookingEnabled ? loadBookingEmployees() : Promise.resolve([])
    ])
    if (calendarRequestsRef.current.storeId !== storeId) throw new Error('Store changed.')
    for (const request of requests) calendarRequestsRef.current.rows.set(request.id, request)
    const calendar = buildCalendarEntries(requests, range, request => appointmentToCard(
      request, request.sourceDishId ? dishEntitiesById[request.sourceDishId] || null : null
    ), true)
    const result = { ...calendar, employees }
    cache.set(key, result, version)
    return result
  }, [isAdminLoggedIn, repository, storeId, merchantSession?.authUserId, appointmentSettings.employeeBookingEnabled, dishEntitiesById, loadBookingEmployees])
  const readCachedBookingCalendar = useCallback((range: BookingCalendarRange) => {
    if (!isAdminLoggedIn || !merchantSession?.authUserId) return undefined
    return calendarReadCacheRef.current.get(showcaseReadKey(storeId, merchantSession.authUserId, range, appointmentSettings.employeeBookingEnabled))
  }, [isAdminLoggedIn, merchantSession?.authUserId, storeId, appointmentSettings.employeeBookingEnabled])
  useEffect(() => {
    if (!adminDetailItem) {
      bookingEditorStartedRef.current = ''
      return
    }
    if (!adminDetailItem.canReschedule || !merchantBookingEditor.state?.canEditSchedule || !isWriteAllowed || bookingEditorStartedRef.current === adminDetailItem.id) return
    bookingEditorStartedRef.current = adminDetailItem.id
    bookingAdminActions.onStartReschedule(adminDetailItem.id)
  }, [adminDetailItem?.id, adminDetailItem?.canReschedule, merchantBookingEditor.state?.canEditSchedule, isWriteAllowed])

  async function saveAllBookingSettings(value: import('@/contracts/showcase-ui/booking').ShowcaseAppointmentSettingsSaveInput, bookingChanged: boolean) {
      setStatusMessage(null)
      if (!isWriteAllowed || !depositSettings.validateGlobals()) return { bookingSaved: false, complete: false }
      const bookingSaved = bookingChanged && await saveAppointmentSettings(value, { quietSuccess: true, deferLocalUntilSaved: true })
      if (bookingChanged && !bookingSaved) return { bookingSaved: false, complete: false }
      const depositSaved = await depositSettings.saveGlobals({ quiet: true })
      if (!depositSaved) {
        if (bookingSaved) {
          setStatusMessage('Booking settings saved. Deposit settings were not saved.')
          showSnackbar('Booking settings saved. Deposit settings were not saved.')
        }
        return { bookingSaved, complete: false }
      }
      setStatusMessage('Settings saved.')
      showSnackbar('Settings saved.')
      return { bookingSaved, complete: true }
    }

  const bookingSettingsEditor = useShowcaseBookingSettingsEditor(adminAppointmentsState,
    screen === ShowcaseScreens.AdminBookingSettings, depositSettings, saveAllBookingSettings)

  const adminAppointmentsActions = {
    paymentAction, depositSettings,
    ...bookingAdminActions, employeeManagement, onLoadCalendar: loadBookingCalendar, readCachedCalendar: readCachedBookingCalendar,
    calendarRefreshRevision,
    onBookingStatusDraftChange: merchantBookingEditor.changeStatus,
    onBookingEmployeeDraftChange: merchantBookingEditor.changeEmployee,
    onSaveBookingEditor: () => merchantBookingEditor.save(bookingAdminActions.onSaveBookingChanges),
    onDismissBookingExit: merchantBookingEditor.dismissExit,
    onConfirmBookingExit: () => {
      const target = merchantBookingEditor.state?.pendingExit
      if (!target) return
      merchantBookingEditor.allowExit()
      if (target.kind === 'home') closeToHome()
      else if (target.kind === 'product') openBookingProduct(target.id)
      else handleShowcaseBack()
    },
    onOpenAppointmentProductDetail: (id: string) => {
      if (!merchantBookingEditor.requestExit({ kind: 'product', id })) openBookingProduct(id)
    },
    bookingSettingsEditor,
    onSaveAllBookingSettings: saveAllBookingSettings,
    onConfirmBookingSettingsExit: () => {
      const target = bookingSettingsEditor.takeExitTarget()
      if (target === 'home') backToHome()
      else if (target === 'back') backFromAdminAppointmentManager()
    },
    onAssignEmployee: async (id: string, employeeId: string, updatedAt: string) => {
      if (!isWriteAllowed) return false
      const saved = await repository.assignBookingEmployee(storeId, id, employeeId, updatedAt)
      if (saved) await refreshAdminAppointmentsFromCloud()
      return saved
    }
  }
  const customerAppointmentActions = { ...appointmentsActions, onRetryDepositQuote: bookingDeposit.retry, onRetryBookingItem: retryBookingItem }

  const { announcementsActions, announcementEditActions } = buildShowcaseAnnouncementUiActions({
    bottomNavigationActions,
    handleShowcaseBack,
  })

  const cloudRenewal = useCloudRenewal({
    storeId, enabled: screen === 'AdminCloudRenewal' && isAdminLoggedIn,
    merchantId: isAdminLoggedIn ? merchantSession?.authUserId || null : null,
    cloudStatus: cloudStatusDisplay.status,
    refreshCloudStatus: cloudStatusDisplay.refresh,
    refresh: () => refreshAdminHomeCloudState(false)
  })

  const adminActions: ShowcaseAdminActions = {
    ...adminCatalogActions,
    onRetryCloudStatus: cloudStatusDisplay.retry,

    onBackToHome: closeToHome,

    onBack: handleShowcaseBack,

    onLogout: () => {
      void adminLogout()
    },

    onRefresh: () => refresh(),

    onOpenStoreProfile: () => {
      void openStoreProfile()
    },

    onOpenChangePassword: () => {
      openChangePasswordPage()
    },

    onOpenMerchantChatList: () => {
      void openMerchantChatList()
    },

    onRetryPendingSync: () => {
      void retryLast()
    },

    onAdminUsernameDraftChange,

    onAdminPasswordDraftChange,

    onSaveAdminCredentials: () => {
      void saveAdminCredentialsFromDraft()
    },

    onSetAdminCredentials: (username, password) => {
      void setAdminCredentials(username, password)
    },

    onOpenAnnouncementPublisher: () => {
      void openAdminAnnouncementPublisher()
    },

    onOpenEmployeeManager: () => {
      if (!isAdminLoggedIn) {
        setPreviousScreen(screen)
        prepareLoginScreen(null)
        setScreen('Login')
        return
      }
      setPreviousScreen(screen)
      setStatusMessage(null)
      setScreen('AdminEmployeeManager')
    },

    onOpenCloudRenewal: () => {
      if (!isAdminLoggedIn) return
      setPreviousScreen(screen)
      setStatusMessage(null)
      setScreen('AdminCloudRenewal')
    },

    onOpenPaymentSettings: () => {
      if (!isAdminLoggedIn) {
        setPreviousScreen(screen)
        prepareLoginScreen(null)
        setScreen('Login')
        return
      }
      setPreviousScreen(screen)
      setStatusMessage(null)
      setScreen('AdminPaymentSettings')
    },

    onOpenBookingSettings: () => {
      if (!isAdminLoggedIn) {
        setPreviousScreen(screen)
        prepareLoginScreen(null)
        setScreen('Login')
        return
      }
      setPreviousScreen(screen)
      setStatusMessage(null)
      setScreen('AdminBookingSettings')
    },

    onOpenAppointmentManager: () => {
      void openAdminAppointmentManager()
    }
  }

  const storeUnavailableState: ShowcaseStoreUnavailableUiState = {
    visible: storeUnavailable,
    title: 'App not available',
    message: 'This store app is not active or has not been set up yet.\nPlease check the link, or register your store at www.thinkitdoneapp.com'
  }

  useEffect(() => {
    const page = screen === ShowcaseScreens.CustomerBookingDetails ? ShowcaseScreens.CustomerBookings
      : screen === ShowcaseScreens.CustomerBookings || screen === ShowcaseScreens.Announcements ? screen : ''
    if (!page || !clientId.trim()) return

    let active = true
    let completed = false
    let pending = false
    let retry: ReturnType<typeof setTimeout> | undefined

    const acknowledge = async () => {
      if (!active || completed || pending || document.visibilityState !== 'visible') return
      pending = true
      const ok = page === ShowcaseScreens.CustomerBookings
        ? await markCustomerBookingsViewed()
        : await markAnnouncementPageViewed()
      pending = false
      if (!active) return
      completed = ok
      if (!ok) retry = setTimeout(() => { void acknowledge() }, 5000)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        if (retry) clearTimeout(retry)
        void acknowledge()
      }
    }
    void acknowledge()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    return () => {
      active = false
      if (retry) clearTimeout(retry)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
    }
  }, [screen, storeId, clientId])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onNotification = (event: MessageEvent) => {
      const message = event.data
      if (!message || message.type !== 'NDJC_NOTIFICATION_RECEIVED' || message.store_id !== storeId) return
      const type = String(message.push_type || '')
      if (type === 'announcement' || type === 'announcements') {
        void refreshAnnouncementsEntryDotOnce()
        if (screen === ShowcaseScreens.Announcements) void syncPublicAnnouncementsFromCloud()
      } else if (type.startsWith('appointment') || type === 'booking') {
        clearCustomerBookingSnapshots(storeId, clientId)
        void refreshBookingsEntryDotOnce()
        if (screen === ShowcaseScreens.CustomerBookings || screen === ShowcaseScreens.CustomerBookingDetails) void refreshCustomerAppointmentsFromCloud()
        if (isAdminLoggedIn) void refreshAdminBookingBadge()
        if (screen === ShowcaseScreens.AdminAppointmentManager || screen === ShowcaseScreens.AdminBookingDetails) void refreshAdminAppointmentsFromCloud()
      }
    }
    navigator.serviceWorker.addEventListener('message', onNotification)
    return () => navigator.serviceWorker.removeEventListener('message', onNotification)
  }, [storeId, clientId, screen, isAdminLoggedIn])

  const navigationContext = {
    dishId: selectedDishId, detailImageIndex, appointmentSourceDishId, bookingDetailsItem,
    detailTarget: detailBackTargetRef.current,
    appointmentTarget: appointmentBackTargetRef.current,
    appointmentDetailTarget: appointmentDetailBackTargetRef.current,
    chatTarget: chatBackTargetRef.current,
    chatSearchTarget: chatSearchBackTargetRef.current,
    chatBeforeSearch: chatBackTargetBeforeSearchRef.current,
    chatMediaTarget: chatMediaBackTargetRef.current,
    storeProfileTarget: storeProfileBackTargetRef.current,
    announcementsTarget: announcementsBackTargetRef.current,
    passwordTarget: changePasswordBackTargetRef.current,
    merchantChatTarget: merchantChatListBackTargetRef.current
  }
  const navigationKey = screen === ShowcaseScreens.Detail ? 'Detail:' + (selectedDishId || '') :
    screen === ShowcaseScreens.Appointments ? 'Appointments:' + (appointmentSourceDishId || '') :
    screen === ShowcaseScreens.CustomerBookingDetails || screen === ShowcaseScreens.AdminBookingDetails
      ? screen + ':' + (bookingDetailsItem?.id || '') : screen
  backNavigationRef.current = useShowcaseScreenHistory({
    screen, key: navigationKey, context: navigationContext
  }, handleShowcaseBack, target => {
    const context = target.context
    setSelectedDishId(target.screen === 'Home' ? null : context.dishId)
    setDetailImageIndex(context.detailImageIndex)
    setAppointmentSourceDishId(context.appointmentSourceDishId)
    setBookingDetailsItem(target.screen === 'CustomerBookingDetails' || target.screen === 'AdminBookingDetails'
      ? context.bookingDetailsItem : null)
    detailBackTargetRef.current = context.detailTarget
    appointmentBackTargetRef.current = context.appointmentTarget
    appointmentDetailBackTargetRef.current = context.appointmentDetailTarget
    chatBackTargetRef.current = context.chatTarget
    chatSearchBackTargetRef.current = context.chatSearchTarget
    chatBackTargetBeforeSearchRef.current = context.chatBeforeSearch
    chatMediaBackTargetRef.current = context.chatMediaTarget
    storeProfileBackTargetRef.current = context.storeProfileTarget
    announcementsBackTargetRef.current = context.announcementsTarget
    changePasswordBackTargetRef.current = context.passwordTarget
    merchantChatListBackTargetRef.current = context.merchantChatTarget
  }, value => setScreen(value as ShowcaseScreenName))

  return {
    screen,
    showcaseWiring,
    offlineStatus,
    cloudRenewal: {
      state: { ...cloudRenewal.state, cloudStatusRefreshFailed: cloudStatusDisplay.failed },
      actions: {
        onBack: handleShowcaseBack, onBackToHome: closeToHome,
        onSelect: cloudRenewal.select, onCheckout: cloudRenewal.checkout,
        onResume: cloudRenewal.resume, onCancel: cloudRenewal.cancel,
        onRetry: cloudRenewal.retry, onRetryCloudStatus: cloudStatusDisplay.retry
      }
    },
    storeUnavailableState,
    handleShowcaseBack,

    homeState,
    homeActions,

    loginState,
    loginActions,

    adminState,
    adminActions,

    editDishState,
    editDishActions,

    detailState,
    detailActions,

    storeProfileState: {
      ...storeProfileState,
      startupDiagnosticsEnabled: bootDiagnostics.enabled,
      startupDiagnosticsError: bootDiagnostics.error
    },
    storeProfileActions: {
      ...storeProfileActions,
      onStartupDiagnosticsChange: bootDiagnostics.setEnabled
    },

    changePasswordState,
    changePasswordActions,

    favoritesState,
    favoritesActions,

    appointmentsState,
    appointmentsActions: customerAppointmentActions,

    customerBookingsState,
    customerBookingsActions,

    employeeManagerActions,
    paymentSettingsActions,
    adminAppointmentsState,
    adminAppointmentsActions,

    announcementsState,
    announcementsActions,

    announcementEditState,
    announcementEditActions,

    chatState: secureChatState,
    chatActions,

    chatMediaActions,

    merchantChatListActions
  }
}
