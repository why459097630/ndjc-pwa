import { type ShowcaseBottomNavigationActions, type ShowcaseHomeActions, type ShowcaseChatProductShare, type ShowcaseChatAppointmentShare, type ShowcaseDetailActions, type ShowcaseFavoritesActions, type ShowcaseEditDishActions, type ShowcaseAdminActions } from '../showcaseUiContract'
import { type ShowcaseCatalogItem } from '@/contracts/showcase-ui/catalog'
import { dishEditFingerprint } from '../catalog/showcaseDishEditFingerprint'
import { buildPendingDishSyncOperations, type PendingSyncOperation } from '../sync/showcaseSyncDomain'
import { buildCatalogFirstPagePaginationState, buildCatalogNextPagePaginationState, filterLocalAdminItems as filterCatalogLocalAdminItems, filterLocalHomeDishes as filterCatalogLocalHomeDishes, mergeCatalogItemsById, sortedHomeDishesForDisplay } from '../catalog/showcaseCatalogDomain'
import { SHOWCASE_PAGE_SIZE } from '../showcaseCloudConfig'
import { ndjcTrace, ndjcTraceError, normalizeText, normalizeNullableText, normalizeNumber, createUuidLikeId, loadItemEditorDraftLocally, clearItemEditorDraftLocally, formatPlainNumber, manualCategoryNamesToCloudCategories } from './showcaseViewModelUtils'
import { loadManualCategoriesFromStorage, mergeUniqueById, normalizeDishBookingDurationMinutes, type DemoDish, type ShowcaseFavoriteSnapshot, type SyncState } from '../showcaseModels'
import type { ShowcaseEditDishUiState, ShowcaseHomeSortMode, ShowcaseScreenName } from '../showcaseUiContract'
import type { CloudCategory } from '../repositories/showcaseRepositoryCommon'
import type { CloudStoreServiceStatus, MerchantAuthSession, ShowcaseCloudRepository } from '../showcaseCloudRepository'
import type { useShowcaseCatalogState } from './useShowcaseCatalogState'
import type { DishCloudQueryFilters, ShowcasePaginationRuntimeState, UploadedShowcaseImage } from './showcaseViewModelUtils'
import {
  addFavorite,
  isFavorite,
  removeFavorites,
  toggleFavoriteSelectionId
} from '../favorites/showcaseFavoritesDomain'

type StateSetter = {
  (updater: (current: any) => any): void
  (value: any): void
}

type MutableRefLike<T = any> = { current: T }

type ShowcaseCatalogActionsContext = Pick<ReturnType<typeof useShowcaseCatalogState>, 'setHomeDishFilterRows'> & {
  isBrowserOfflineNow: () => boolean
  repository: ShowcaseCloudRepository
  bindMerchantSessionToRepository: (repository: ShowcaseCloudRepository) => void
  ensureValidMerchantSessionLoadedForCloud: () => Promise<MerchantAuthSession | null>
  dishIdsFromItems: (items: DemoDish[]) => string[]
  sortedDishesForStorage: (items: DemoDish[]) => DemoDish[]
  replaceDishPendingSyncOperations: (items: DemoDish[]) => void
  homePagination: ShowcasePaginationRuntimeState
  adminItemsPagination: ShowcasePaginationRuntimeState
  setHomePagination: (value: ShowcasePaginationRuntimeState | ((current: ShowcasePaginationRuntimeState) => ShowcasePaginationRuntimeState)) => void
  setAdminItemsPagination: (value: ShowcasePaginationRuntimeState | ((current: ShowcasePaginationRuntimeState) => ShowcasePaginationRuntimeState)) => void
  adminItemIds: string[]
  currentScreenRef: { current: ShowcaseScreenName }
  categories: CloudCategory[]
  editDishBaselineRef: { current: string | null }
  itemEditorImageDraftDirtyRef: { current: boolean }
  editDishRecommended: boolean
  editDishHidden: boolean
  editDishName: string
  editDishOriginalPrice: string
  editDishDiscountPrice: string
  editDishBookingDuration: string
  editDishDescription: string
  editDishCategory: string | null
  isSavingEditDish: boolean
  isBlockingEditDish: boolean
  editDishPendingExitTarget: 'back' | 'home' | null
  hasUnsavedEditDraft: () => boolean
  setEditDishPendingExitTarget: (target: 'back' | 'home' | null) => void
  closeToHome: () => void
  backToAdminFromEdit: () => void
  mergeDishEntities: (items: DemoDish[]) => void
  setPendingSyncOperations: (operations: PendingSyncOperation[]) => void
  adminCategoriesRefreshInFlightRef: { current: boolean }
  isMerchantLoggedInInStoreSession: () => boolean
  merchantSession: MerchantAuthSession | null
  selectedCategory: string | null
  setCloudStatus: (status: CloudStoreServiceStatus | null) => void
  setIsWriteAllowed: (allowed: boolean) => void
  refreshFavoritesList: (sourceDishes?: DemoDish[]) => void
  screen: ShowcaseScreenName
  storeId: string
  [key: string]: any
  adminItemsSearchDebounceTimerRef: MutableRefLike<number | null>
  adminItemsSearchRequestSeqRef: MutableRefLike<number>
  adminItemsCloudFiltersRef: MutableRefLike<DishCloudQueryFilters>
  homeSearchDebounceTimerRef: MutableRefLike<number | null>
  homeSearchRequestSeqRef: MutableRefLike<number>
  homeDishCloudFiltersRef: MutableRefLike<DishCloudQueryFilters>
  adminSelectedDishIds: string[]
  adminVisibleDishes: DemoDish[]
  dishes: DemoDish[]
  editDishId: string | null
  editDishImageUrls: string[]
  favoriteAddedAt: Record<string, number>
  favoriteIds: string[]
  favoriteSnapshots: Record<string, ShowcaseFavoriteSnapshot>
  favoritesSelectedIds: string[]
  nowMillis: () => number
  persistFavoritesState: (
    ids: string[],
    addedAt: Record<string, number>,
    snapshots: Record<string, ShowcaseFavoriteSnapshot>
  ) => void
  homeDishIds: string[]
  manualCategories: string[]
  selectedTags: string[]
  loadDishesFromStorage: (storeId: string) => DemoDish[]
  getDishEntityById: (dishId: string | null | undefined) => DemoDish | null
  getAdminEditableDishById: (dishId: string | null | undefined) => DemoDish | null
  setAdminCannotDeleteCategory: StateSetter
  setAdminItemIds: StateSetter
  setAdminItemsAppliedMaxPrice: StateSetter
  setAdminItemsAppliedMinPrice: StateSetter
  setAdminItemsFilterDiscountOnly: StateSetter
  setAdminItemsFilterHiddenOnly: StateSetter
  setAdminItemsFilterRecommended: StateSetter
  setAdminItemsPriceMaxDraft: StateSetter
  setAdminItemsPriceMinDraft: StateSetter
  setAdminItemsSearchQuery: StateSetter
  setAdminItemsSelectedCategory: StateSetter
  setAdminItemsSortAscending: StateSetter
  setAdminItemsSortMode: StateSetter
  setAdminPendingDeleteCategory: StateSetter
  setAdminSelectedDishIds: StateSetter
  setAppointmentSourceDishId: StateSetter
  setCategories: StateSetter
  setCategorySubmittingAction: StateSetter
  setDishEntitiesById: StateSetter
  setDishes: (value: DemoDish[] | ((current: DemoDish[]) => DemoDish[])) => void
  setEditDishCategory: StateSetter
  setEditDishDescription: StateSetter
  setEditDishDiscountPrice: StateSetter
  setEditDishBookingDuration: StateSetter
  setEditDishHidden: StateSetter
  setEditDishId: StateSetter
  setEditDishImageUrls: (value: string[] | ((current: string[]) => string[])) => void
  setEditDishName: StateSetter
  setEditDishOriginalPrice: StateSetter
  setEditDishRecommended: StateSetter
  setEditValidationError: StateSetter
  setEditImageUploadError: StateSetter
  setFavoritesAppliedMaxPrice: StateSetter
  setFavoritesAppliedMinPrice: StateSetter
  setFavoritesFilterOnSaleOnly: StateSetter
  setFavoritesFilterRecommendedOnly: StateSetter
  setFavoritesPriceMaxDraft: StateSetter
  setFavoritesPriceMinDraft: StateSetter
  setFavoritesQuery: StateSetter
  setFavoritesSelectedCategory: StateSetter
  setFavoritesSelectedIds: StateSetter
  setFavoritesShowFilterMenu: StateSetter
  setFavoritesShowPriceMenu: StateSetter
  setFavoritesShowSortMenu: StateSetter
  setFavoritesSortMode: StateSetter
  setFilterOnSaleOnly: StateSetter
  setFilterRecommendedOnly: StateSetter
  setHomeAppliedMaxPrice: StateSetter
  setHomeAppliedMinPrice: StateSetter
  setHomeDishIds: StateSetter
  setHomePriceMaxDraft: StateSetter
  setHomePriceMinDraft: StateSetter
  setHomeShowFilterMenu: StateSetter
  setHomeShowPriceMenu: StateSetter
  setHomeShowSortMenu: StateSetter
  setIsBlockingEditDish: StateSetter
  setIsSavingEditDish: StateSetter
  setLastRetryOp: StateSetter
  setLastSyncAt: StateSetter
  setPendingDeleteDishId: StateSetter
  setPreviousScreen: StateSetter
  setScreen: StateSetter
  setSearchQuery: StateSetter
  setSelectedCategory: StateSetter
  setSelectedDishId: StateSetter
  setSelectedTags: StateSetter
  setSortMode: StateSetter
  setStatusMessage: StateSetter
  setStoreMerchantSessionFromAuthSession: (session: MerchantAuthSession | null) => void
  setSyncErrorMessage: StateSetter
  setSyncOverviewState: StateSetter
}

type ShowcaseAdminCatalogActions = Pick<ShowcaseAdminActions,
  | 'onLoadMoreItems'
  | 'onItemsSortModeChange'
  | 'onItemsSearchQueryChange'
  | 'onClearItemsSearchQuery'
  | 'onItemsFilterRecommendedChange'
  | 'onItemsFilterHiddenOnlyChange'
  | 'onItemsFilterDiscountOnlyChange'
  | 'onApplyItemsFilters'
  | 'onPriceMinDraftChange'
  | 'onPriceMaxDraftChange'
  | 'onApplyPriceRange'
  | 'onClearPriceRange'
  | 'onSelectCategory'
  | 'onAddCategory'
  | 'onDeleteCategory'
  | 'onRenameCategory'
  | 'onMoveCategory'
  | 'onOpenItemsManager'
  | 'onOpenCategoriesManager'
  | 'onAddNewDish'
  | 'onEditDish'
  | 'onDeleteDish'
  | 'onToggleSelectDish'
  | 'onClearSelectedDishes'
  | 'onDeleteSelectedDishes'
  | 'onDismissPendingDelete'
  | 'onConfirmPendingDelete'
  | 'onRequestDeleteCategory'
  | 'onDismissCategoryDeleteDialogs'
  | 'onConfirmPendingDeleteCategory'
>

type ShowcaseCatalogUiActionsInput = {
  bottomNavigationActions: ShowcaseBottomNavigationActions
  refresh: () => Promise<void>
  handleShowcaseBack: () => boolean
  selectedDish: ShowcaseCatalogItem | null
  openCustomerChatFromScreen: (backTarget: ShowcaseScreenName, pendingProduct?: ShowcaseChatProductShare | null, pendingAppointment?: ShowcaseChatAppointmentShare | null) => Promise<void>
  buildPendingFromSelectedDish: () => ShowcaseChatProductShare | null
  selectedDishImages: string[]
  onDetailImageIndexChanged: (index: number) => void
  openAppointmentFromSelectedDish: () => void
  savePreviewImage: (urlInput: string) => void
  clearAdminItemsSearchQuery: () => void
  openNewDishScreen: () => void
  pendingDeleteDishId: string | null
  dismissCategoryDeleteDialogs: () => void
  confirmPendingDeleteCategory: () => Promise<void>
}

export function createShowcaseCatalogActions(ctx: ShowcaseCatalogActionsContext) {
  const {
    isBrowserOfflineNow,
    setHomeDishFilterRows,
    homePagination,
    adminItemsPagination,
    setHomePagination,
    setAdminItemsPagination,
    adminItemIds,
    currentScreenRef,
    itemEditorImageDraftDirtyRef,
    editDishBaselineRef,
    categories,
    isSavingEditDish,
    isBlockingEditDish,
    editDishPendingExitTarget,
    hasUnsavedEditDraft,
    setEditDishPendingExitTarget,
    closeToHome,
    backToAdminFromEdit,
    setPendingSyncOperations,
    adminCategoriesRefreshInFlightRef,
    isMerchantLoggedInInStoreSession,
    merchantSession,
    selectedCategory,
    setCloudStatus,
    setIsWriteAllowed,
    screen,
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
    editDishId,
    editDishImageUrls,
    editDishName,
    editDishOriginalPrice,
    editDishRecommended,
    editDishHidden,
    getEditDishState,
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
    setAdminCannotDeleteCategory,
    setAdminItemIds,
    setAdminItemsAppliedMaxPrice,
    setAdminItemsAppliedMinPrice,
    setAdminItemsFilterDiscountOnly,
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
    setEditDishHidden,
    setEditDishId,
    setEditDishImageUrls: setEditDishImageUrlsState,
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
    visibleDishesForUi
  } = ctx

  function buildDishFromEditForm(existing: DemoDish | null): DemoDish {
    const originalPrice = normalizeNumber(editDishOriginalPrice, existing?.originalPrice || 0)
    const discountPrice = editDishDiscountPrice.trim()
      ? normalizeNumber(editDishDiscountPrice, 0)
      : null

    const name = (editDishName.trim() || existing?.name || existing?.title || 'Untitled item').trim()
    const id = editDishId || existing?.id || createUuidLikeId()
    const savedAt = nowMillis()
    const createdAt = Number.isFinite(Number(existing?.createdAt))
      ? Number(existing?.createdAt)
      : Number.isFinite(Number(existing?.updatedAt))
        ? Number(existing?.updatedAt)
        : savedAt
    const imageUrls = editDishImageUrls
      .map(item => item.trim())
      .filter(Boolean)
      .filter((item, index, all) => all.indexOf(item) === index)
      .slice(0, 9)

    return {
      id,
      name,
      title: name,
      description: editDishDescription.trim().slice(0, 200),
      category: editDishCategory?.trim() || '',
      originalPrice,
      discountPrice,
      bookingDurationMinutes: normalizeDishBookingDurationMinutes(Number(editDishBookingDuration.trim())),
      isRecommended: editDishRecommended,
      isSoldOut: existing?.isSoldOut || false,
      isHidden: editDishHidden,
      imageUri: imageUrls[0] || null,
      imageUrls,
      imageVariants: existing?.imageVariants ?? null,
      tags: existing?.tags || [],
      clickCount: existing?.clickCount || 0,
      createdAt,
      updatedAt: savedAt,
      syncState: 'Pending',
      dirty: true,
      isFavorite: favoriteIds.includes(id)
    }
  }

  function validateEditDish(): string | null {
    const name = editDishName.trim()
    if (!name) return 'Please enter Name.'

    const priceText = editDishOriginalPrice.trim()
    if (!priceText) return 'Please enter Price.'

    const originalPrice = Number(priceText)
    if (!Number.isFinite(originalPrice) || originalPrice <= 0) {
      return 'Please enter a valid Price.'
    }

    const description = editDishDescription.trim()
    if (!description) return 'Please enter Description.'

    const category = editDishCategory?.trim() || ''
    if (!category) return 'Please enter Category.'

    const imageUrls = editDishImageUrls
      .map(item => item.trim())
      .filter(Boolean)

    if (!imageUrls.length) return 'Please add at least 1 image.'

    const durationText = editDishBookingDuration.trim()
    if (durationText && (!/^\d+$/.test(durationText) || normalizeDishBookingDurationMinutes(Number(durationText)) === null)) {
      return 'Enter a whole service duration from 1 to 1440 minutes.'
    }

    const discountText = editDishDiscountPrice.trim()
    if (discountText) {
      const discount = Number(discountText)

      if (!Number.isFinite(discount)) {
        return 'Invalid discount price.'
      }

      if (discount <= 0) {
        return 'Discount price must be > 0.'
      }

      if (discount >= originalPrice) {
        return 'Discount price must be lower than price.'
      }
    }

    return null
  }

  function createEditDishLocalPreviewUrl(value: File | Blob | string): string | null {
    if (typeof value === 'string') {
      const url = value.trim()
      if (!url) return null

      if (isLocalImageUri(url)) {
        rememberLocalTempImage(storeId, 'edit-dish', url)
      }

      return url
    }

    if (!isBrowser()) return null

    try {
      const url = window.URL.createObjectURL(value)
      rememberLocalTempImage(storeId, 'edit-dish', url)
      return url
    } catch {
      return null
    }
  }

  function shouldProtectEditDishImagesFromExternalHydration(dishId: string | null | undefined): boolean {
    return currentScreenRef.current === 'Edit' &&
      itemEditorImageDraftDirtyRef.current &&
      Boolean(editDishId) &&
      Boolean(dishId) &&
      editDishId === dishId
  }

  function setEditDishImageUrls(
    value: string[] | ((current: string[]) => string[])
  ): void {
    itemEditorImageDraftDirtyRef.current = true
    setEditDishImageUrlsState(value)
  }

  function resetEditDishForm(): void {
    editDishBaselineRef.current = null
    const draft = loadItemEditorDraftLocally(storeId, 'new')

    itemEditorImageDraftDirtyRef.current = false
    setEditDishId(null)
    setEditDishName(normalizeText(draft?.name))
    setEditDishDescription(normalizeText(draft?.description))
    setEditDishCategory(normalizeNullableText(draft?.category))
    setEditDishOriginalPrice(draft?.price || '')
    setEditDishDiscountPrice(draft?.discountPrice || '')
    setEditDishBookingDuration(draft?.bookingDuration || '')
    setEditDishRecommended(false)
    setEditDishHidden(false)
    setEditDishImageUrlsState([])
    setEditValidationError(null)
    setEditImageUploadError(null)
    setIsSavingEditDish(false)
    setIsBlockingEditDish(false)
  }

  function fillEditDishForm(dish: DemoDish): void {
    const cached = loadItemEditorDraftLocally(storeId, 'edit')
    const useCachedForEdit = Boolean(cached && cached.editingId === dish.id)
    const shouldKeepCurrentImages = shouldProtectEditDishImagesFromExternalHydration(dish.id)

    editDishBaselineRef.current = dishEditFingerprint({
      name: dish.name || dish.title || '',
      description: dish.description || '',
      category: dish.category || null,
      originalPrice: formatPlainNumber(dish.originalPrice),
      discountPrice: dish.discountPrice ? formatPlainNumber(dish.discountPrice) : '',
      bookingDuration: dish.bookingDurationMinutes?.toString() || '',
      recommended: Boolean(dish.isRecommended),
      hidden: Boolean(dish.isHidden),
      images: resolveDishImages(dish)
    })

    setEditDishId(dish.id)
    setEditDishName(useCachedForEdit ? cached?.name || '' : dish.name || dish.title || '')
    setEditDishDescription(useCachedForEdit ? cached?.description || '' : dish.description || '')
    setEditDishCategory(useCachedForEdit ? cached?.category || null : dish.category || null)
    setEditDishOriginalPrice(useCachedForEdit ? cached?.price || '' : formatPlainNumber(dish.originalPrice))
    setEditDishDiscountPrice(useCachedForEdit ? cached?.discountPrice || '' : dish.discountPrice ? formatPlainNumber(dish.discountPrice) : '')
    setEditDishBookingDuration(useCachedForEdit ? cached?.bookingDuration ?? dish.bookingDurationMinutes?.toString() ?? '' : dish.bookingDurationMinutes?.toString() || '')
    setEditDishRecommended(Boolean(dish.isRecommended))
    setEditDishHidden(Boolean(dish.isHidden))

    if (!shouldKeepCurrentImages) {
      itemEditorImageDraftDirtyRef.current = false
      setEditDishImageUrlsState(resolveDishImages(dish))
    }

    setEditValidationError(null)
    setEditImageUploadError(null)
    setIsSavingEditDish(false)
    setIsBlockingEditDish(false)
  }

  function persistCurrentItemEditorDraftLocally(): void {
    persistItemEditorDraftLocally(storeId, {
      editingId: editDishId?.trim() || null,
      isNew: !editDishId,
      name: editDishName.trim(),
      price: editDishOriginalPrice.trim(),
      discountPrice: editDishDiscountPrice.trim(),
      bookingDuration: editDishBookingDuration.trim(),
      description: editDishDescription.trim(),
      category: editDishCategory?.trim() || null
    })
  }

  function clearCurrentItemEditorDraftLocally(): void {
    clearItemEditorDraftLocally(storeId)
    clearEditDraftLocalImages(storeId)
  }

  function requestEditDishExit(target: 'back' | 'home'): void {
    if (isSavingEditDish || isBlockingEditDish) return

    if (hasUnsavedEditDraft()) {
      setEditDishPendingExitTarget(target)
      return
    }

    if (target === 'home') {
      closeToHome()
      return
    }

    backToAdminFromEdit()
  }

  function confirmEditDishExit(): void {
    const target = editDishPendingExitTarget
    setEditDishPendingExitTarget(null)

    if (target === 'home') {
      closeToHome()
      return
    }

    backToAdminFromEdit()
  }

  async function openAdminItemsScreen(): Promise<void> {
    const localDishes = loadDishesFromStorage(storeId)
    const localManualCategories = loadManualCategoriesFromStorage(storeId)

    if (localDishes.length) {
      mergeDishEntities(localDishes)
      setDishes(localDishes)
      setPendingSyncOperations(buildPendingDishSyncOperations(localDishes, nowMillis))
    }

    if (localManualCategories.length) {
      setCategories(manualCategoryNamesToCloudCategories(localManualCategories))
    }

    setLastRetryOp(ShowcaseRetryOps.LoadFromCloud)
    setPreviousScreen(screen)
    setScreen('AdminItems')

    void refreshAdminItemsFilteredFirstPage(currentAdminItemsCloudFilters())
  }

  async function refreshAdminCategoriesData(): Promise<void> {
    if (adminCategoriesRefreshInFlightRef.current) return

    adminCategoriesRefreshInFlightRef.current = true

    ndjcTrace('ENTER refreshAdminCategoriesData', {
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

      const localManualCategories = loadManualCategoriesFromStorage(storeId)

      const [serviceStatus, cloudCategories] = await Promise.all([
        repository.fetchStoreServiceStatus(storeId),
        repository.fetchCategories(storeId)
      ])

      const cloudManualCategories = cloudCategories
        .map(item => item.name.trim())
        .filter(Boolean)

      const effectiveManualCategories = cloudManualCategories.length
        ? cloudManualCategories
        : localManualCategories

      setCloudStatus(serviceStatus)
      setIsWriteAllowed(serviceStatus ? serviceStatus.isWriteAllowed : await repository.isStoreWriteAllowed(storeId))
      setCategories(cloudCategories.length ? cloudCategories : manualCategoryNamesToCloudCategories(effectiveManualCategories))

      if (effectiveManualCategories.length) {
        saveManualCategoriesToStorage(storeId, effectiveManualCategories)
      }

      if (selectedCategory && !effectiveManualCategories.includes(selectedCategory)) {
        setSelectedCategory(null)
      }

      setLastSyncAt(nowMillis())
      setSyncErrorMessage(null)
    } catch (error) {
      ndjcTraceError('ERROR refreshAdminCategoriesData', error, {
        screen,
        isAdminLoggedIn,
        hasMerchantSession: Boolean(merchantSession?.accessToken),
        storeId
      })

      const localManualCategories = loadManualCategoriesFromStorage(storeId)

      if (localManualCategories.length) {
        setCategories(manualCategoryNamesToCloudCategories(localManualCategories))
      }

      setSyncErrorMessage('Failed to refresh categories from cloud.')
      setSyncOverviewState(SyncOverviewStates.Failed)
      setLastRetryOp(ShowcaseRetryOps.LoadFromCloud)
    } finally {
      ndjcTrace('EXIT refreshAdminCategoriesData', {
        screen,
        isAdminLoggedIn,
        storeId
      })

      adminCategoriesRefreshInFlightRef.current = false
    }
  }

  async function openAdminCategoriesScreen(): Promise<void> {
    setLastRetryOp(ShowcaseRetryOps.LoadFromCloud)
    setPreviousScreen(screen)
    setScreen('AdminCategories')

    void refreshAdminCategoriesData()
  }

  function openFavorites(): void {
    if (screen === ShowcaseScreens.Favorites) {
      refreshFavoritesList()
      return
    }

    setPreviousScreen(screen)
    setScreen(ShowcaseScreens.Favorites)
    refreshFavoritesList()
  }

  function closeFavorites(): void {
    setFavoritesSelectedIds([])
    setScreen(ShowcaseScreens.Home)
  }

  function currentHomeDishCloudFilters(input: Partial<DishCloudQueryFilters> = {}): DishCloudQueryFilters {
    const currentFilters = homeDishCloudFiltersRef.current

    return {
      categoryName: input.categoryName === undefined ? currentFilters.categoryName : input.categoryName,
      searchQuery: input.searchQuery === undefined ? currentFilters.searchQuery : input.searchQuery,
      selectedTags: input.selectedTags === undefined ? currentFilters.selectedTags : input.selectedTags,
      recommendedOnly: input.recommendedOnly === undefined ? currentFilters.recommendedOnly : input.recommendedOnly,
      onSaleOnly: input.onSaleOnly === undefined ? currentFilters.onSaleOnly : input.onSaleOnly,
      minPrice: input.minPrice === undefined ? currentFilters.minPrice : input.minPrice,
      maxPrice: input.maxPrice === undefined ? currentFilters.maxPrice : input.maxPrice,
      includeHidden: false,
      hiddenOnly: false,
      sortMode: input.sortMode === undefined ? currentFilters.sortMode : input.sortMode
    }
  }

  function currentAdminItemsCloudFilters(input: Partial<DishCloudQueryFilters> = {}): DishCloudQueryFilters {
    const currentFilters = adminItemsCloudFiltersRef.current

    return {
      categoryName: input.categoryName === undefined ? currentFilters.categoryName : input.categoryName,
      searchQuery: input.searchQuery === undefined ? currentFilters.searchQuery : input.searchQuery,
      selectedTags: [],
      recommendedOnly: input.recommendedOnly === undefined ? currentFilters.recommendedOnly : input.recommendedOnly,
      onSaleOnly: input.onSaleOnly === undefined ? currentFilters.onSaleOnly : input.onSaleOnly,
      minPrice: input.minPrice === undefined ? currentFilters.minPrice : input.minPrice,
      maxPrice: input.maxPrice === undefined ? currentFilters.maxPrice : input.maxPrice,
      includeHidden: true,
      hiddenOnly: input.hiddenOnly === undefined ? currentFilters.hiddenOnly : input.hiddenOnly,
      sortMode: input.sortMode === undefined ? currentFilters.sortMode : input.sortMode
    }
  }

  function resetHomePaginationForFirstPage(itemsLength: number): void {
    setHomePagination(
      buildCatalogFirstPagePaginationState(itemsLength, SHOWCASE_PAGE_SIZE.homeDishes)
    )
  }

  function resetAdminItemsPaginationForFirstPage(itemsLength: number): void {
    setAdminItemsPagination(
      buildCatalogFirstPagePaginationState(itemsLength, SHOWCASE_PAGE_SIZE.adminItems)
    )
  }

  async function fetchHomeDishesFilteredPage(
    filters: DishCloudQueryFilters,
    offset: number
  ): Promise<DemoDish[]> {
    const items = await repository.fetchDishesFilteredPage({
      storeId,
      categoryName: filters.categoryName,
      searchQuery: filters.searchQuery,
      selectedTags: filters.selectedTags,
      recommendedOnly: filters.recommendedOnly,
      onSaleOnly: filters.onSaleOnly,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      includeHidden: false,
      hiddenOnly: false,
      sortMode: filters.sortMode,
      limit: SHOWCASE_PAGE_SIZE.homeDishes,
      offset
    })

    mergeDishEntities(items)

    return items
  }

  async function fetchAdminItemsFilteredPage(
    filters: DishCloudQueryFilters,
    offset: number
  ): Promise<DemoDish[]> {
    const items = await repository.fetchDishesFilteredPage({
      storeId,
      categoryName: filters.categoryName,
      searchQuery: filters.searchQuery,
      selectedTags: filters.selectedTags,
      recommendedOnly: filters.recommendedOnly,
      onSaleOnly: filters.onSaleOnly,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      includeHidden: true,
      hiddenOnly: filters.hiddenOnly,
      sortMode: filters.sortMode,
      limit: SHOWCASE_PAGE_SIZE.adminItems,
      offset
    })

    mergeDishEntities(items)

    return items
  }

  function filterLocalHomeDishes(items: DemoDish[], filters: DishCloudQueryFilters): DemoDish[] {
    return filterCatalogLocalHomeDishes(items, filters)
  }

  function filterLocalAdminItems(items: DemoDish[], filters: DishCloudQueryFilters): DemoDish[] {
    return filterCatalogLocalAdminItems(items, filters)
  }

  async function refreshHomeDishesFilteredFirstPage(
    filtersInput: DishCloudQueryFilters = currentHomeDishCloudFilters(),
    requestSeq?: number
  ): Promise<void> {
    try {
      const cloudLoadStartedAt = Date.now()
      const localDishes = loadDishesFromStorage(storeId)
      const localFallbackDishes = filterLocalHomeDishes(localDishes, filtersInput)

      const filterRows = await repository.fetchDishFilterRows({
        storeId,
        includeHidden: false,
        hiddenOnly: false
      })

      if (requestSeq != null && requestSeq !== homeSearchRequestSeqRef.current) return

      if (filterRows.length) {
        setHomeDishFilterRows(filterRows)
      }

      const items = await fetchHomeDishesFilteredPage(filtersInput, 0)

      if (requestSeq != null && requestSeq !== homeSearchRequestSeqRef.current) return

      const browserOffline = isBrowserOfflineNow()
      const cloudReadFailed = repository.lastReadFailureAt >= cloudLoadStartedAt
      const cloudUnavailable = browserOffline || cloudReadFailed
      const shouldUseLocalDishCache = cloudUnavailable && !items.length && localFallbackDishes.length > 0
      const sourceItems = shouldUseLocalDishCache ? localFallbackDishes : items
      const orderedHomeItems = filtersInput.sortMode === 'Default'
        ? sortedHomeDishesForDisplay(sourceItems)
        : sourceItems
      const merged = sortedDishesForStorage(sourceItems)

      mergeDishEntities(merged)
      setHomeDishIds(dishIdsFromItems(orderedHomeItems))
      setDishes(current => mergeCatalogItemsById(current, merged))
      refreshFavoritesList(merged)
      replaceDishPendingSyncOperations(merged)
      resetHomePaginationForFirstPage(sourceItems.length)
      setStatusMessage(
        shouldUseLocalDishCache
          ? 'Cloud unavailable, loaded from local cache.'
          : items.length
            ? 'Loaded from cloud.'
            : 'No data.'
      )
    } catch (error) {
      if (requestSeq != null && requestSeq !== homeSearchRequestSeqRef.current) return

      const localDishes = loadDishesFromStorage(storeId)
      const localFallbackDishes = filterLocalHomeDishes(localDishes, filtersInput)

      if (localFallbackDishes.length) {
        const orderedHomeItems = filtersInput.sortMode === 'Default'
          ? sortedHomeDishesForDisplay(localFallbackDishes)
          : localFallbackDishes
        const merged = sortedDishesForStorage(localFallbackDishes)

        mergeDishEntities(merged)
        setHomeDishIds(dishIdsFromItems(orderedHomeItems))
        setDishes(current => mergeCatalogItemsById(current, merged))
        refreshFavoritesList(merged)
        replaceDishPendingSyncOperations(merged)
        resetHomePaginationForFirstPage(localFallbackDishes.length)
        setStatusMessage('Cloud unavailable, loaded from local cache.')
        return
      }

      setHomePagination(current => ({
        nextOffset: current.nextOffset,
        hasMore: current.hasMore,
        isLoadingMore: false
      }))
      setStatusMessage(error instanceof Error ? error.message : 'Failed to refresh items.')
    }
  }

  async function refreshAdminItemsFilteredFirstPage(
    filtersInput: DishCloudQueryFilters = currentAdminItemsCloudFilters(),
    requestSeq?: number
  ): Promise<void> {
    try {
      const cloudLoadStartedAt = Date.now()
      const localDishes = loadDishesFromStorage(storeId)
      const localFallbackDishes = filterLocalAdminItems(localDishes, filtersInput)

      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        if (localFallbackDishes.length) {
          const merged = sortedDishesForStorage(localFallbackDishes)

          setAdminItemIds(dishIdsFromItems(merged))
          setDishes(current => mergeCatalogItemsById(current, merged))
          refreshFavoritesList(merged)
          replaceDishPendingSyncOperations(merged)
          resetAdminItemsPaginationForFirstPage(localFallbackDishes.length)
          setStatusMessage('Cloud unavailable, loaded from local cache.')
          return
        }

        setStatusMessage(merchantSessionEnsureFailureMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const items = await fetchAdminItemsFilteredPage(filtersInput, 0)

      if (requestSeq != null && requestSeq !== adminItemsSearchRequestSeqRef.current) return

      const browserOffline = isBrowserOfflineNow()
      const cloudReadFailed = repository.lastReadFailureAt >= cloudLoadStartedAt
      const cloudUnavailable = browserOffline || cloudReadFailed
      const shouldUseLocalDishCache = cloudUnavailable && !items.length && localFallbackDishes.length > 0
      const sourceItems = shouldUseLocalDishCache ? localFallbackDishes : items
      const merged = sortedDishesForStorage(sourceItems)

      setAdminItemIds(dishIdsFromItems(merged))
      setDishes(current => mergeCatalogItemsById(current, merged))
      refreshFavoritesList(merged)
      replaceDishPendingSyncOperations(merged)
      resetAdminItemsPaginationForFirstPage(sourceItems.length)
      setStatusMessage(
        shouldUseLocalDishCache
          ? 'Cloud unavailable, loaded from local cache.'
          : items.length
            ? 'Loaded from cloud.'
            : 'No data.'
      )
    } catch (error) {
      if (requestSeq != null && requestSeq !== adminItemsSearchRequestSeqRef.current) return

      const localDishes = loadDishesFromStorage(storeId)
      const localFallbackDishes = filterLocalAdminItems(localDishes, filtersInput)

      if (localFallbackDishes.length) {
        const merged = sortedDishesForStorage(localFallbackDishes)

        setAdminItemIds(dishIdsFromItems(merged))
        setDishes(current => mergeCatalogItemsById(current, merged))
        refreshFavoritesList(merged)
        replaceDishPendingSyncOperations(merged)
        resetAdminItemsPaginationForFirstPage(localFallbackDishes.length)
        setStatusMessage('Cloud unavailable, loaded from local cache.')
        return
      }

      setAdminItemsPagination(current => ({
        nextOffset: current.nextOffset,
        hasMore: current.hasMore,
        isLoadingMore: false
      }))
      setStatusMessage(error instanceof Error ? error.message : 'Failed to refresh items.')
    }
  }

  async function loadMoreHomeDishes(): Promise<void> {
  if (homePagination.isLoadingMore || !homePagination.hasMore) return

  setHomePagination(current => ({
    nextOffset: current.nextOffset,
    hasMore: current.hasMore,
    isLoadingMore: true
  }))

  try {
    const filters = currentHomeDishCloudFilters()
    const nextItems = await fetchHomeDishesFilteredPage(
      filters,
      homePagination.nextOffset
    )
    const currentItems = dishesFromIds(homeDishIds)
    const merged = filters.sortMode === 'Default'
      ? sortedHomeDishesForDisplay(mergeUniqueById(currentItems, nextItems))
      : mergeUniqueById(currentItems, nextItems)

    setHomeDishIds(dishIdsFromItems(merged))
    setDishes(current => mergeCatalogItemsById(current, merged))
    refreshFavoritesList(merged)
    replaceDishPendingSyncOperations(merged)

    setHomePagination(
      buildCatalogNextPagePaginationState(
        homePagination,
        nextItems.length,
        SHOWCASE_PAGE_SIZE.homeDishes
      )
    )
  } catch (error) {
    setHomePagination(current => ({
      nextOffset: current.nextOffset,
      hasMore: current.hasMore,
      isLoadingMore: false
    }))
    setStatusMessage(error instanceof Error ? error.message : 'Failed to load more items.')
  }
}

  async function loadMoreAdminItems(): Promise<void> {
  if (adminItemsPagination.isLoadingMore || !adminItemsPagination.hasMore) return

  setAdminItemsPagination(current => ({
    nextOffset: current.nextOffset,
    hasMore: current.hasMore,
    isLoadingMore: true
  }))

  try {
    const validSession = await ensureValidMerchantSessionLoadedForCloud()

    if (!validSession) {
      setStatusMessage(merchantSessionEnsureFailureMessage())
      setAdminItemsPagination(current => ({
        nextOffset: current.nextOffset,
        hasMore: current.hasMore,
        isLoadingMore: false
      }))
      return
    }

    setStoreMerchantSessionFromAuthSession(validSession)
    bindMerchantSessionToRepository(repository)

    const filters = currentAdminItemsCloudFilters()
    const nextItems = await fetchAdminItemsFilteredPage(
      filters,
      adminItemsPagination.nextOffset
    )
    const currentItems = dishesFromIds(adminItemIds)
    const merged = filters.sortMode === 'Default'
      ? sortedDishesForStorage(mergeUniqueById(currentItems, nextItems))
      : mergeUniqueById(currentItems, nextItems)

    setAdminItemIds(dishIdsFromItems(merged))
    setDishes(current => mergeCatalogItemsById(current, merged))
    refreshFavoritesList(merged)
    replaceDishPendingSyncOperations(merged)

    setAdminItemsPagination(
      buildCatalogNextPagePaginationState(
        adminItemsPagination,
        nextItems.length,
        SHOWCASE_PAGE_SIZE.adminItems
      )
    )
  } catch (error) {
    setAdminItemsPagination(current => ({
      nextOffset: current.nextOffset,
      hasMore: current.hasMore,
      isLoadingMore: false
    }))
    setStatusMessage(error instanceof Error ? error.message : 'Failed to load more items.')
  }
}

  function openEditDish(dishIdInput: string): void {
    const dishId = dishIdInput.trim()
    if (!dishId) return

    const dish = getAdminEditableDishById(dishId)
    if (!dish) return

    fillEditDishForm(dish)

    if (screen !== 'Edit') {
      setPreviousScreen(screen)
    }

    setSelectedDishId(dish.id)
    setStatusMessage(null)
    setEditValidationError(null)
    setScreen('Edit')
  }

  function startNewDish(): void {
    resetEditDishForm()
    setSelectedDishId(null)

    if (screen !== 'Edit') {
      setPreviousScreen(screen)
    }

    setStatusMessage(null)
    setEditValidationError(null)
    setScreen('Edit')
  }

  function onAdminItemsApplyPriceRange(): void {
    const min = parseHomePriceDraft(adminItemsPriceMinDraft)
    const max = parseHomePriceDraft(adminItemsPriceMaxDraft)
    const nextMin = min != null && max != null && min > max ? max : min
    const nextMax = min != null && max != null && min > max ? min : max

    setAdminItemsAppliedMinPrice(nextMin)
    setAdminItemsAppliedMaxPrice(nextMax)

    void refreshAdminItemsFilteredFirstPage(updateAdminItemsCloudFilters({
      minPrice: nextMin,
      maxPrice: nextMax
    }))
  }

  function onAdminItemsClearPriceRange(): void {
    setAdminItemsPriceMinDraft('')
    setAdminItemsPriceMaxDraft('')
    setAdminItemsAppliedMinPrice(null)
    setAdminItemsAppliedMaxPrice(null)

    void refreshAdminItemsFilteredFirstPage(updateAdminItemsCloudFilters({
      minPrice: null,
      maxPrice: null
    }))
  }

  function onAdminItemsFilterDiscountOnlyChange(_value: boolean): void {
    return
  }

  function onAdminItemsFilterHiddenOnlyChange(_value: boolean): void {
    return
  }

  function onAdminItemsFilterRecommendedChange(_value: boolean): void {
    return
  }

  function onAdminItemsApplyFilters(value: {
    recommendedOnly: boolean
    hiddenOnly: boolean
    discountOnly: boolean
    minPriceDraft: string
    maxPriceDraft: string
  }): void {
    const min = parseHomePriceDraft(value.minPriceDraft)
    const max = parseHomePriceDraft(value.maxPriceDraft)
    const nextMin = min != null && max != null && min > max ? max : min
    const nextMax = min != null && max != null && min > max ? min : max

    setAdminItemsFilterRecommended(value.recommendedOnly)
    setAdminItemsFilterHiddenOnly(value.hiddenOnly)
    setAdminItemsFilterDiscountOnly(value.discountOnly)
    setAdminItemsPriceMinDraft(value.minPriceDraft)
    setAdminItemsPriceMaxDraft(value.maxPriceDraft)
    setAdminItemsAppliedMinPrice(nextMin)
    setAdminItemsAppliedMaxPrice(nextMax)

    void refreshAdminItemsFilteredFirstPage(updateAdminItemsCloudFilters({
      recommendedOnly: value.recommendedOnly,
      hiddenOnly: value.hiddenOnly,
      onSaleOnly: value.discountOnly,
      minPrice: nextMin,
      maxPrice: nextMax
    }))
  }

  function onAdminItemsPriceMaxDraftChange(value: string): void {
    setAdminItemsPriceMaxDraft(value)
  }

  function onAdminItemsPriceMinDraftChange(value: string): void {
    setAdminItemsPriceMinDraft(value)
  }

  function onAdminItemsSearchQueryChange(value: string): void {
    setAdminItemsSearchQuery(value)

    adminItemsSearchRequestSeqRef.current += 1
    const requestSeq = adminItemsSearchRequestSeqRef.current

    if (adminItemsSearchDebounceTimerRef.current != null && isBrowser()) {
      window.clearTimeout(adminItemsSearchDebounceTimerRef.current)
      adminItemsSearchDebounceTimerRef.current = null
    }

    const nextFilters = updateAdminItemsCloudFilters({
      searchQuery: value
    })

    if (!isBrowser()) {
      void refreshAdminItemsFilteredFirstPage(nextFilters, requestSeq)
      return
    }

    adminItemsSearchDebounceTimerRef.current = window.setTimeout(() => {
      void refreshAdminItemsFilteredFirstPage(nextFilters, requestSeq)
    }, 350)
  }

  function onAdminItemsSortModeChange(value: ShowcaseHomeSortMode): void {
    const nextMode = normalizeSortMode(value)
    const nextAscending = nextMode !== 'PriceDesc'

    setAdminItemsSortMode(nextMode)
    setAdminItemsSortAscending(nextAscending)

    void refreshAdminItemsFilteredFirstPage(updateAdminItemsCloudFilters({
      sortMode: nextMode
    }))
  }

  async function removeCategory(nameInput: string): Promise<void> {
    if (categorySubmittingAction) return

    const name = nameInput.trim()
    if (!name) return

    if (guardOfflineWriteOperation()) {
      return
    }

    setCategorySubmittingAction('delete')

    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const categoryId = await repository.getCategoryIdByName(storeId, name)

      if (!categoryId) {
        setStatusMessage('Failed to delete category.')
        return
      }

      const hasRef = await repository.hasAnyDishReferencingCategoryId(storeId, categoryId)

      if (hasRef) {
        setAdminCannotDeleteCategory(name)
        setAdminPendingDeleteCategory(null)
        setStatusMessage(null)
        return
      }

      let result = await repository.deleteCategoryByName(storeId, name)

      if (!result.ok) {
        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error(`${result.errorCode} ${result.errorBody || ''}`),
          operation: () => repository.deleteCategoryByName(storeId, name),
          isSuccess: (value: any) => value.ok
        })

        if (retry.status === 'handled_without_retry') return

        if (retry.status === 'retried_success' && retry.value) {
          result = retry.value
        } else {
          setStatusMessage(result.errorMessage || 'Failed to delete category.')
          return
        }
      }

      const [cloudDishes, cloudCategories] = await Promise.all([
        repository.fetchDishes(storeId),
        repository.fetchCategories(storeId)
      ])

      const localDishes = loadDishesFromStorage(storeId)
      const finalDishes = cloudDishes.length
        ? mergeRemoteAndLocal(cloudDishes, localDishes)
        : dishes

      const allCategoryNames = cloudCategoriesToManualCategoryNames(cloudCategories)

      const sortedFinalDishes = sortedDishesForStorage(finalDishes)

      mergeDishEntities(sortedFinalDishes)
      setAdminItemIds(dishIdsFromItems(sortedFinalDishes))
      setHomeDishIds(dishIdsFromItems(sortedDishesForStorage(sortedFinalDishes.filter((item: any) => !item.isHidden))))
      setDishes(sortedFinalDishes)
      setCategories(cloudCategories)
      replaceDishPendingSyncOperations(sortedFinalDishes)
      setSelectedCategory((current: any) => String(current || '').trim() === name ? null : current)
      setEditDishCategory((current: any) => String(current || '').trim() === name ? null : current)
      setAdminPendingDeleteCategory(null)
      setStatusMessage(null)

      persistDishesLocally(storeId, finalDishes)
      saveManualCategoriesToStorage(storeId, allCategoryNames)
      setLastSyncAt(nowMillis())
    } catch {
      setStatusMessage('Failed to delete category.')
    } finally {
      setCategorySubmittingAction(null)
    }
  }

  async function addCategory(nameInput: string): Promise<void> {
    if (categorySubmittingAction) return

    const name = nameInput.trim()
    if (!name) return

    const existing = Array.from(
      new Set(
        manualCategories
          .map((item: any) => item.trim())
          .filter(Boolean)
      )
    )

    if (existing.includes(name)) return

    if (guardOfflineWriteOperation()) {
      return
    }

    setCategorySubmittingAction('add')

    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      let result = await repository.ensureCategoryExists(storeId, name)

      if (!result.ok) {
        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error(`${result.errorCode} ${result.errorBody || ''}`),
          operation: () => repository.ensureCategoryExists(storeId, name),
          isSuccess: (value: any) => value.ok
        })

        if (retry.status === 'handled_without_retry') return

        if (retry.status === 'retried_success' && retry.value) {
          result = retry.value
        } else {
          setStatusMessage(result.errorMessage || 'Failed to add category.')
          return
        }
      }

      const [cloudDishes, cloudCategories] = await Promise.all([
        repository.fetchDishes(storeId),
        repository.fetchCategories(storeId)
      ])

      const localDishes = loadDishesFromStorage(storeId)
      const finalDishes = cloudDishes.length
        ? mergeRemoteAndLocal(cloudDishes, localDishes)
        : dishes

      const allCategoryNames = cloudCategoriesToManualCategoryNames(cloudCategories)

      const sortedFinalDishes = sortedDishesForStorage(finalDishes)

      mergeDishEntities(sortedFinalDishes)
      setAdminItemIds(dishIdsFromItems(sortedFinalDishes))
      setHomeDishIds(dishIdsFromItems(sortedDishesForStorage(sortedFinalDishes.filter((item: any) => !item.isHidden))))
      setDishes(sortedFinalDishes)
      setCategories(cloudCategories)
      replaceDishPendingSyncOperations(sortedFinalDishes)
      setStatusMessage(null)

      persistDishesLocally(storeId, finalDishes)
      saveManualCategoriesToStorage(storeId, allCategoryNames)
      setLastSyncAt(nowMillis())
    } catch (error) {
      console.error('[CategoryTrace] addCategory failed', error)
      setStatusMessage(
        error instanceof Error
          ? `Failed to add category. ${error.message}`
          : 'Failed to add category.'
      )
    } finally {
      setCategorySubmittingAction(null)
    }
  }

  function requestDeleteCategory(nameInput: string): void {
    const name = nameInput.trim()
    if (!name) return

    setAdminPendingDeleteCategory({
      name,
      id: null
    })
    setAdminCannotDeleteCategory(null)
  }

  async function confirmDeleteCategory(): Promise<void> {
    if (categorySubmittingAction) return

    const pending = adminPendingDeleteCategory
    if (!pending) return

    const name = pending.name.trim()
    if (!name) {
      setAdminPendingDeleteCategory(null)
      return
    }

    await removeCategory(name)
  }

  async function renameCategory(oldName: string, newName: string): Promise<void> {
    if (categorySubmittingAction) return

    const from = oldName.trim()
    const to = newName.trim()

    if (!from || !to || from === to) return

    if (guardOfflineWriteOperation()) {
      return
    }

    setCategorySubmittingAction('rename')

    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const categoryId = await repository.getCategoryIdByName(storeId, from)

      if (!categoryId) {
        setStatusMessage('Update category failed. Category id was not found in cloud.')
        return
      }

      let result = await repository.renameCategoryById({
        storeId,
        categoryId,
        newName: to
      })

      if (!result.ok) {
        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error(`${result.errorCode} ${result.errorBody || ''}`),
          operation: () => repository.renameCategoryById({
            storeId,
            categoryId,
            newName: to
          }),
          isSuccess: (value: any) => value.ok
        })

        if (retry.status === 'handled_without_retry') return

        if (retry.status === 'retried_success' && retry.value) {
          result = retry.value
        } else {
          setStatusMessage(result.errorMessage || 'Failed to update category.')
          return
        }
      }

      const [cloudDishes, cloudCategories] = await Promise.all([
        repository.fetchDishes(storeId),
        repository.fetchCategories(storeId)
      ])

      const localDishes = loadDishesFromStorage(storeId)
      const mergedDishes = cloudDishes.length
        ? mergeRemoteAndLocal(cloudDishes, localDishes)
        : dishes

      const finalDishes = mergedDishes.map((item: any) => {
        if (String(item.category || '').trim() !== from) return item

        return {
          ...item,
          category: to,
          updatedAt: item.updatedAt || nowMillis()
        }
      })

      const allCategoryNames = cloudCategoriesToManualCategoryNames(cloudCategories)

      const sortedFinalDishes = sortedDishesForStorage(finalDishes)

      mergeDishEntities(sortedFinalDishes)
      setAdminItemIds(dishIdsFromItems(sortedFinalDishes))
      setHomeDishIds(dishIdsFromItems(sortedDishesForStorage(sortedFinalDishes.filter((item: any) => !item.isHidden))))
      setDishes(sortedFinalDishes)
      setCategories(cloudCategories)
      replaceDishPendingSyncOperations(sortedFinalDishes)
      setSelectedCategory((current: any) => String(current || '').trim() === from ? to : current)
      setEditDishCategory((current: any) => String(current || '').trim() === from ? to : current)
      setStatusMessage(null)

      persistDishesLocally(storeId, finalDishes)
      saveManualCategoriesToStorage(storeId, allCategoryNames)
      setLastSyncAt(nowMillis())
    } catch {
      setStatusMessage('Failed to update category.')
    } finally {
      setCategorySubmittingAction(null)
    }
  }

  async function moveCategory(name: string, direction: -1 | 1): Promise<void> {
    if (categorySubmittingAction || guardOfflineWriteOperation()) return

    const index = categories.findIndex(category => category.name === name)
    const target = index + direction
    if (index < 0 || target < 0 || target >= categories.length) return
    if (categories.some(category => category.id.startsWith('local-category-'))) {
      showSnackbar('Refresh categories from cloud before reordering.')
      return
    }

    const expectedIds: string[] = categories.map(category => category.id)
    const orderedIds = [...expectedIds]
    const previousId = orderedIds[index]
    orderedIds[index] = orderedIds[target]
    orderedIds[target] = previousId
    setCategorySubmittingAction('reorder')

    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (!validSession) {
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }
      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
      const operation = () => repository.reorderCategories({ storeId, expectedIds, orderedIds })
      let result = await operation()
      if (!result.ok) {
        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error(`${result.errorCode} ${result.errorBody || result.errorMessage || ''}`),
          operation,
          isSuccess: (value: any) => value.ok
        })
        if (retry.status === 'handled_without_retry') return
        if (retry.status === 'retried_success' && retry.value) result = retry.value
      }
      if (!result.ok) showSnackbar(result.errorMessage || 'Update category order failed.')
      const cloudCategories = await repository.fetchCategories(storeId)
      if (cloudCategories.length) {
        setCategories(cloudCategories)
        saveManualCategoriesToStorage(storeId, cloudCategoriesToManualCategoryNames(cloudCategories))
      }
    } finally {
      setCategorySubmittingAction(null)
    }
  }

  async function saveDishFromEditForm(): Promise<void> {
    const validationError = validateEditDish()
    if (validationError) {
      setEditValidationError(validationError)
      return
    }

    if (guardOfflineWriteOperation()) {
      setEditValidationError('You are offline. Please reconnect and try again.')
      return
    }

    const wasNew = !editDishId
    const existing = editDishId ? getAdminEditableDishById(editDishId) : null
    const draftDish = buildDishFromEditForm(existing)
    const backTarget = previousScreen && previousScreen !== 'Edit'
      ? previousScreen
      : 'Admin'
    let uploadedDraftDish: DemoDish | null = null
    let canQueueCloudFailure = false

    setIsSavingEditDish(true)
    setIsBlockingEditDish(true)
    setStatusMessage(null)
    setSyncOverviewState(SyncOverviewStates.Syncing)
    setSyncErrorMessage(null)
    setLastRetryOp(null)
    setEditValidationError(null)

    try {
      if (!isWriteAllowed) {
        throw new Error('Store is read-only.')
      }

      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setEditValidationError(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const uploadedImages: UploadedShowcaseImage[] = []

      for (const rawUrl of draftDish.imageUrls) {
        const uploadedImage = await uploadDishImageIfNeeded(rawUrl)

        if (!uploadedImage) {
          throw new Error('Image upload failed.')
        }

        uploadedImages.push(uploadedImage)
      }

      const finalImageUrls = uploadedImages
        .map((item: any) => item.url.trim())
        .filter(Boolean)
        .filter((item: any, index: number, all: any[]) => all.indexOf(item) === index)
        .slice(0, 9)

      if (!finalImageUrls.length) {
        throw new Error('Image upload failed.')
      }

      const nextDish: DemoDish = {
        ...draftDish,
        imageUri: finalImageUrls[0] || null,
        imageUrls: finalImageUrls,
        imageVariants: uploadedImages[0]?.variants ?? draftDish.imageVariants ?? null,
        updatedAt: nowMillis(),
        syncState: 'Pending',
        dirty: true
      }

      uploadedDraftDish = nextDish

      let ok = await repository.upsertDishFromDemo(storeId, nextDish)

      if (!ok) {
        const detail = repository.lastUpsertBody || 'Cloud save failed.'
        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error(detail),
          operation: () => repository.upsertDishFromDemo(storeId, nextDish),
          isSuccess: (value: any) => value
        })

        if (retry.status === 'handled_without_retry') {
          setIsSavingEditDish(false)
          setIsBlockingEditDish(false)
          setSyncOverviewState(SyncOverviewStates.Failed)
          return
        }

        if (retry.status === 'retried_success') {
          ok = true
        } else {
          const code = repository.lastUpsertCode
          canQueueCloudFailure = code === 0 || code === 408 || code === 429 || (code != null && code >= 500)
          throw new Error('Cloud save failed.')
        }
      }

      const selected: DemoDish = {
        ...nextDish,
        syncState: 'Synced' as SyncState,
        dirty: false
      }

      const finalDishes = sortedDishesForStorage([
        selected,
        ...dishes.filter((item: any) => item.id !== selected.id)
      ])

      persistDishesLocally(storeId, finalDishes)
      mergeDishEntities(finalDishes)
      setDishes(finalDishes)

      setHomeDishIds((current: any) => {
        if (selected.isHidden) {
          return removeDishIdFromList(current, selected.id)
        }

        const currentItems = dishesFromIds(current)
        const nextItems = sortedDishesForStorage([
          ...currentItems.filter((item: any) => item.id !== selected.id),
          selected
        ]).filter((item: any) => !item.isHidden)

        return dishIdsFromItems(nextItems)
      })

      await refreshAdminItemsFilteredFirstPage(updateAdminItemsCloudFilters())

      setSelectedDishId(selected.id)
      setEditDishId(selected.id)
      setLastSyncAt(nowMillis())
      removePendingSync(`dish-upsert:${selected.id}`)
      clearCurrentItemEditorDraftLocally()

      setSyncOverviewState(SyncOverviewStates.Idle)
      setSyncErrorMessage(null)
      setLastRetryOp(null)
      setStatusMessage(wasNew ? 'Item published.' : 'Item updated.')
      setEditValidationError(null)
      setEditImageUploadError(null)
      setIsSavingEditDish(false)
      setIsBlockingEditDish(false)

      const finishNavigation = () => {
        clearEditDraftLocalImages(storeId)

        if (backTarget === 'Detail') {
          setSelectedDishId(selected.id)
          setScreen('Detail')
        } else {
          setSelectedDishId(null)
          setScreen(backTarget)
        }

        setPreviousScreen('Admin')
        setStatusMessage(null)
        setEditValidationError(null)
        setEditImageUploadError(null)
      }

      if (isBrowser()) {
        window.setTimeout(finishNavigation, 800)
      } else {
        finishNavigation()
      }
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : String(error || '')
      const isImageUploadFailure = rawMessage.includes('Image upload failed')
      const isImageGuardFailure =
        rawMessage.includes('Image is too large') ||
        rawMessage.includes('Only JPG, PNG, or WebP images are supported') ||
        rawMessage.includes('Image compression failed')
      const failureMessage = isImageGuardFailure
        ? rawMessage
        : isImageUploadFailure
          ? 'Image upload failed. Please try again.'
          : 'Cloud save failed.'

      if (isImageGuardFailure || isImageUploadFailure || !uploadedDraftDish || !canQueueCloudFailure) {
        setStatusMessage(null)
        setSyncOverviewState(SyncOverviewStates.Failed)
        setSyncErrorMessage(failureMessage)
        setLastRetryOp(null)

        if (isImageGuardFailure) {
          setEditImageUploadError(failureMessage)
          setEditValidationError(null)
        } else {
          setEditValidationError(failureMessage)
        }

        setIsSavingEditDish(false)
        setIsBlockingEditDish(false)
        showSnackbar(failureMessage)
        return
      }

      const queuedDish: DemoDish = {
        ...uploadedDraftDish,
        updatedAt: nowMillis(),
        syncState: 'Pending',
        dirty: true
      }

      const finalDishes = sortedDishesForStorage([
        queuedDish,
        ...loadDishesFromStorage(storeId).filter((item: any) => item.id !== queuedDish.id)
      ])

      persistDishesLocally(storeId, finalDishes)
      mergeDishEntities(finalDishes)
      setDishes(finalDishes)
      refreshFavoritesList(finalDishes)

      // Unsynced changes remain in the merchant list until the cloud accepts them.
      setAdminItemIds((current: any) => {
        const currentItems = dishesFromIds(current)
        const nextItems = sortedDishesForStorage([
          ...currentItems.filter((item: any) => item.id !== queuedDish.id),
          queuedDish
        ])

        return dishIdsFromItems(nextItems)
      })

      pushPendingSync({
        id: `dish-upsert:${queuedDish.id}`,
        type: 'dish-upsert',
        dishId: queuedDish.id,
        createdAt: nowMillis()
      })

      setSelectedDishId(queuedDish.id)
      setEditDishId(queuedDish.id)
      setStatusMessage('Item saved locally. It will sync when the network is available.')
      setSyncOverviewState(SyncOverviewStates.HasPending)
      setSyncErrorMessage(failureMessage)
      setLastRetryOp(ShowcaseRetryOps.RetryPendingSync)
      setEditValidationError(null)
      setIsSavingEditDish(false)
      setIsBlockingEditDish(false)
      showSnackbar('Item queued for sync.')

      const finishNavigation = () => {
        if (backTarget === 'Detail') {
          setSelectedDishId(queuedDish.id)
          setScreen('Detail')
        } else {
          setSelectedDishId(null)
          setScreen(backTarget)
        }

        setPreviousScreen('Admin')
        setStatusMessage('Item saved locally. It will sync when the network is available.')
        setEditValidationError(null)
      }

      if (isBrowser()) {
        window.setTimeout(finishNavigation, 500)
      } else {
        finishNavigation()
      }
    }
  }

  async function deleteDish(dishIdInput: string): Promise<void> {
    const dishId = dishIdInput.trim()

    if (!dishId) {
      setPendingDeleteDishId(null)
      return
    }

    const dish = getAdminEditableDishById(dishId)

    if (!dish) {
      setPendingDeleteDishId(null)
      return
    }

    if (guardOfflineWriteOperation()) {
      setPendingDeleteDishId(null)
      return
    }

    setPendingDeleteDishId(null)
    setStatusMessage('Deleting from cloud...')
    setSyncOverviewState(SyncOverviewStates.Syncing)
    setSyncErrorMessage(null)
    setLastRetryOp(null)

    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setSyncOverviewState(SyncOverviewStates.Failed)
        setSyncErrorMessage(merchantSessionEnsureFailureMessage())
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const imageUrls = resolveDishImages(dish)
        .map((item: any) => item.trim())
        .filter(Boolean)
        .filter((item: any, index: number, all: any[]) => all.indexOf(item) === index)

      for (const url of imageUrls) {
        if (!isLocalImageUri(url)) {
          await repository.deleteDishImageByUrl(storeId, url)
        }
      }

      let ok = await repository.deleteDishById(storeId, dish.id)

      if (!ok) {
        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error('Cloud delete failed.'),
          operation: () => repository.deleteDishById(storeId, dish.id),
          isSuccess: (value: any) => value
        })

        if (retry.status === 'handled_without_retry') return

        if (retry.status === 'retried_success') {
          ok = true
        } else {
          throw new Error('Cloud delete failed.')
        }
      }

      preserveFavoriteSnapshotsBeforeDishDelete([dish])

      const finalDishes = dishes.filter((item: any) => item.id !== dish.id)

      removeDishEntityById(dish.id)
      setAdminItemIds((current: any) => removeDishIdFromList(current, dish.id))
      setHomeDishIds((current: any) => removeDishIdFromList(current, dish.id))
      setDishes(finalDishes)
      persistDishesLocally(storeId, finalDishes)
      refreshFavoritesList(finalDishes)
      removePendingSync(`dish-delete:${dish.id}`)
      removePendingSync(`dish-upsert:${dish.id}`)

      setSelectedDishId((current: any) => current === dish.id ? null : current)
      setEditDishId((current: any) => current === dish.id ? null : current)
      setAppointmentSourceDishId((current: any) => current === dish.id ? null : current)
      setAdminSelectedDishIds((current: any) => current.filter((id: string) => id !== dish.id))
      setLastSyncAt(nowMillis())
      setSyncOverviewState(SyncOverviewStates.Idle)
      setSyncErrorMessage(null)
      setStatusMessage('Dish deleted.')
    } catch {
      setStatusMessage('Cloud delete failed.')
      setSyncOverviewState(SyncOverviewStates.Failed)
      setSyncErrorMessage('Cloud delete failed.')
      setLastRetryOp(ShowcaseRetryOps.RetryPendingSync)

      pushPendingSync({
        id: `dish-delete:${dish.id}`,
        type: 'dish-delete',
        dishId: dish.id,
        createdAt: nowMillis()
      })
    }
  }

  function visibleDishes(includeHidden = false): DemoDish[] {
    if (includeHidden) {
      return decorateCloudHomeResults({
        dishes: dishesFromIds(homeDishIds),
        favoriteIds,
        sortMode
      })
    }

    return visibleDishesForUi
  }

  function visibleAdminItems(): DemoDish[] {
    return adminVisibleDishes
  }

  function clearAdminDishSelection(): void {
    setAdminSelectedDishIds((current: any) => {
      if (!current.length) return current
      return []
    })
  }

  function toggleAdminDishSelected(dishIdInput: string): void {
    const dishId = dishIdInput.trim()
    if (!dishId) return

    setAdminSelectedDishIds((current: string[]) => {
      const normalized = Array.from(
        new Set(
          current
            .map((id: string) => id.trim())
            .filter(Boolean)
        )
      )

      if (normalized.includes(dishId)) {
        return normalized.filter((id: string) => id !== dishId)
      }

      return [...normalized, dishId]
    })
  }

  async function deleteSelectedDishes(): Promise<void> {
    const ids = Array.from(
      new Set(
        adminSelectedDishIds
          .map((id: string) => id.trim())
          .filter(Boolean)
      )
    )

    if (!ids.length) return

    const toDelete = ids
      .map((id: string) => getAdminEditableDishById(id))
      .filter((item): item is DemoDish => Boolean(item))

    if (!toDelete.length) {
      setAdminSelectedDishIds([])
      return
    }

    if (guardOfflineWriteOperation()) {
      return
    }

    setAdminSelectedDishIds([])
    setPendingDeleteDishId(null)
    setStatusMessage(`Deleting ${toDelete.length} item(s) from cloud...`)
    setSyncOverviewState(SyncOverviewStates.Syncing)
    setSyncErrorMessage(null)
    setLastRetryOp(null)

    const deleted: DemoDish[] = []
    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setSyncOverviewState(SyncOverviewStates.Failed)
        setSyncErrorMessage(merchantSessionEnsureFailureMessage())
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      let allOk = true

      for (const dish of toDelete) {
        const imageUrls = resolveDishImages(dish)
          .map((item: any) => item.trim())
          .filter(Boolean)
          .filter((item: any, index: number, all: any[]) => all.indexOf(item) === index)

        let ok = await repository.deleteDishById(storeId, dish.id)

        if (!ok) {
          const retry = await retryMerchantCloudOperationAfterAuthRefresh({
            errorInput: new Error('Cloud delete failed.'),
            operation: () => repository.deleteDishById(storeId, dish.id),
            isSuccess: (value: any) => value
          })

          if (retry.status === 'handled_without_retry') {
            allOk = false
          } else if (retry.status === 'retried_success') {
            ok = true
          } else {
            allOk = false
          }
        }

        if (!ok) {
          allOk = false
          continue
        }
        deleted.push(dish)
        // The database cascades image rows after the dish is deleted. Only
        // remove storage objects once that deletion has succeeded.
        for (const url of imageUrls) {
          if (!isLocalImageUri(url)) {
            try { await repository.deleteDishImageByUrl(storeId, url) }
            catch (error) { console.warn('Deleted item image cleanup failed.', error) }
          }
        }
      }

      preserveFavoriteSnapshotsBeforeDishDelete(deleted)

      const deletingIds = new Set(deleted.map((item: any) => item.id))
      const finalDishes = dishes.filter((item: any) => !deletingIds.has(item.id))

      mergeDishEntities(finalDishes)

      deleted.forEach(dish => {
        removeDishEntityById(dish.id)
      })

      setAdminItemIds((current: any) => current.filter((id: string) => !deletingIds.has(id)))
      setHomeDishIds((current: any) => current.filter((id: string) => !deletingIds.has(id)))
      setDishes(finalDishes)
      persistDishesLocally(storeId, finalDishes)
      refreshFavoritesList(finalDishes)

      deleted.forEach(dish => {
        removePendingSync(`dish-delete:${dish.id}`)
        removePendingSync(`dish-upsert:${dish.id}`)
      })

      setSelectedDishId((current: any) => current && deletingIds.has(current) ? null : current)
      setEditDishId((current: any) => current && deletingIds.has(current) ? null : current)
      setAppointmentSourceDishId((current: any) => current && deletingIds.has(current) ? null : current)
      setLastSyncAt(nowMillis())
      setSyncOverviewState(allOk ? SyncOverviewStates.Idle : SyncOverviewStates.Failed)
      setSyncErrorMessage(allOk ? null : 'Some items could not be deleted.')
      setStatusMessage(allOk ? `Deleted ${deleted.length} item(s).` : `Deleted ${deleted.length} item(s). Some items could not be deleted.`)
      if (!allOk) {
        setLastRetryOp(ShowcaseRetryOps.RetryPendingSync)
        for (const dish of toDelete.filter(item => !deletingIds.has(item.id))) {
          pushPendingSync({ id: `dish-delete:${dish.id}`, type: 'dish-delete', dishId: dish.id, createdAt: nowMillis() })
        }
      }
    } catch {
      setStatusMessage('Cloud delete failed.')
      setSyncOverviewState(SyncOverviewStates.Failed)
      setSyncErrorMessage('Cloud delete failed.')
      setLastRetryOp(ShowcaseRetryOps.RetryPendingSync)

      toDelete.filter(dish => !deleted.some(item => item.id === dish.id)).forEach(dish => {
        pushPendingSync({
          id: `dish-delete:${dish.id}`,
          type: 'dish-delete',
          dishId: dish.id,
          createdAt: nowMillis()
        })
      })
    }
  }

  function requestDeleteDish(dishIdInput: string): void {
    const dishId = dishIdInput.trim()
    if (!dishId) return

    const exists = dishes.some((item: any) => item.id === dishId)
    if (!exists) return

    setPendingDeleteDishId(dishId)
  }

  function dismissPendingDelete(): void {
    setPendingDeleteDishId(null)
  }

  function updateEditDraft(patch: {
    name?: string
    description?: string
    category?: string | null
    originalPrice?: string
    discountPrice?: string
    bookingDuration?: string
    isRecommended?: boolean
    isHidden?: boolean
    imageUrls?: string[]
  }): void {
    const nextName = patch.name !== undefined ? patch.name : editDishName
    const nextDescription = patch.description !== undefined ? patch.description : editDishDescription
    const nextCategory = patch.category !== undefined ? patch.category : editDishCategory
    const nextOriginalPrice = patch.originalPrice !== undefined ? patch.originalPrice : editDishOriginalPrice
    const nextDiscountPrice = patch.discountPrice !== undefined ? patch.discountPrice : editDishDiscountPrice
    const nextBookingDuration = patch.bookingDuration !== undefined ? patch.bookingDuration : editDishBookingDuration

    if (patch.name !== undefined) setEditDishName(patch.name)
    if (patch.description !== undefined) setEditDishDescription(patch.description)
    if (patch.category !== undefined) setEditDishCategory(patch.category)
    if (patch.originalPrice !== undefined) setEditDishOriginalPrice(patch.originalPrice)
    if (patch.discountPrice !== undefined) setEditDishDiscountPrice(patch.discountPrice)
    if (patch.bookingDuration !== undefined) setEditDishBookingDuration(patch.bookingDuration)
    if (patch.isRecommended !== undefined) setEditDishRecommended(patch.isRecommended)
    if (patch.isHidden !== undefined) setEditDishHidden(patch.isHidden)
    if (patch.imageUrls !== undefined) setEditDishImageUrls(patch.imageUrls)

    persistItemEditorDraftLocally(storeId, {
      editingId: editDishId?.trim() || null,
      isNew: !editDishId,
      name: nextName.trim(),
      price: nextOriginalPrice.trim(),
      discountPrice: nextDiscountPrice.trim(),
      bookingDuration: nextBookingDuration.trim(),
      description: nextDescription.trim(),
      category: nextCategory?.trim() || null
    })

    setEditValidationError(null)
  }

  function onEditNameChange(value: string): void {
    updateEditDraft({
      name: value
    })
  }

  function onEditPriceChange(value: string): void {
    updateEditDraft({
      originalPrice: value
    })
  }

  function onEditDiscountPriceChange(value: string): void {
    updateEditDraft({
      discountPrice: value
    })
  }

  function onEditBookingDurationChange(value: string): void {
    updateEditDraft({ bookingDuration: value })
  }

  function onEditDescriptionChange(value: string): void {
    updateEditDraft({
      description: value.slice(0, 200)
    })
  }

  function onEditCategorySelected(value: string | null): void {
    updateEditDraft({
      category: value
    })
  }

  function onEditToggleRecommended(value: boolean): void {
    updateEditDraft({
      isRecommended: value
    })
  }

  function onEditToggleHidden(value: boolean): void {
    updateEditDraft({
      isHidden: value
    })
  }

  async function uploadDishImageIfNeeded(value: File | Blob | string): Promise<UploadedShowcaseImage | null> {
    if (typeof value === 'string') {
      const url = value.trim()
      if (!url) return null

      if (!isLocalImageUri(url)) {
        return {
          url,
          variants: createRemoteOnlyImageVariants(url)
        }
      }

      try {
        const response = await fetch(url)
        if (!response.ok) return null

        const blob = await response.blob()
        const uploadGuardMessage = validateShowcaseImageUploadFile(blob, 'dish')

        if (uploadGuardMessage) {
          throw new Error(uploadGuardMessage)
        }

        const uploaded = await pickAndUploadImageWithVariants({
          bucket: 'dish',
          pathPrefix: editDishId || 'draft',
          file: blob
        })

        if (uploaded) {
          rememberLocalTempImage(storeId, 'edit-dish', url)
        }

        return uploaded
      } catch (error) {
        if (error instanceof Error && error.message) {
          throw error
        }

        return null
      }
    }

    const uploadGuardMessage = validateShowcaseImageUploadFile(value, 'dish')

    if (uploadGuardMessage) {
      throw new Error(uploadGuardMessage)
    }

    return pickAndUploadImageWithVariants({
      bucket: 'dish',
      pathPrefix: editDishId || 'draft',
      file: value
    })
  }

  async function onEditImageSelected(value: File | Blob | string): Promise<void> {
    if (typeof value !== 'string') {
      const uploadGuardMessage = validateShowcaseImageUploadFile(value, 'dish')

      if (uploadGuardMessage) {
        setEditImageUploadError(uploadGuardMessage)
        showSnackbar(uploadGuardMessage)
        return
      }
    }

    setEditImageUploadError(null)

    const url = createEditDishLocalPreviewUrl(value)

    if (!url) {
      showSnackbar('Image selected failed.')
      return
    }

    setEditDishImageUrls((current: any) => {
      if (current.includes(url)) return current

      if (current.length >= 9) {
        if (isLocalImageUri(url)) {
          deleteAppOwnedLocalFileUri(storeId, url)
        }

        onEditImageLimitReached()
        return current
      }

      const next = [...current, url].slice(0, 9)

      persistCurrentItemEditorDraftLocally()
      showSnackbar('Image selected.')

      return next
    })
  }

  async function onEditImagesSelected(values: Array<File | Blob | string>): Promise<void> {
    for (const value of values) {
      await onEditImageSelected(value)
    }
  }

  function onEditRemoveImage(urlInput: string): void {
    const url = urlInput.trim()
    if (!url) return

    setEditImageUploadError(null)

    setEditDishImageUrls((current: any) => {
      const next = current.filter((item: any) => item !== url)
      if (next.length === current.length) return current

      persistCurrentItemEditorDraftLocally()
      showSnackbar('Image removed.')

      return next
    })

    if (isAppOwnedLocalFileUri(storeId, url)) {
      deleteAppOwnedLocalFileUri(storeId, url)
      return
    }

    if (!isLocalImageUri(url)) {
      void deleteDishImage(url)
    }
  }

  function onEditRemoveSelectedImage(urlInput?: string | null): void {
    const url = String(urlInput || '').trim() || editDishImageUrls[editDishImageUrls.length - 1] || ''
    if (!url) return

    onEditRemoveImage(url)
  }

  function onEditMoveImage(fromIndex: number, toIndex: number): void {
    console.log('[ImageDrag] onEditMoveImage called', {
      fromIndex,
      toIndex,
      before: editDishImageUrls
    })

    setEditDishImageUrls((current: any) => {
      if (fromIndex < 0 || fromIndex >= current.length) return current
      if (toIndex < 0 || toIndex >= current.length) return current
      if (fromIndex === toIndex) return current

      const next = [...current]
      const [item] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, item)

      console.log('[ImageDrag] onEditMoveImage next', {
        fromIndex,
        toIndex,
        before: current,
        after: next
      })

      return next
    })
  }

  function onEditPickImageClick(): void {
    showSnackbar('Choose item images in the connected UI.')
  }

  function onEditImageLimitReached(): void {
    showSnackbar('Reached max 9 images.')
  }

  async function updateDish(): Promise<void> {
    await saveDishFromEditForm()
  }

  async function onEditSave(): Promise<void> {
    await updateDish()
  }

  function deriveEditState(): ShowcaseEditDishUiState {
    return getEditDishState()
  }

  function getEditDeleteAction(): (() => void) | null {
    return null
  }

  async function incrementDishClick(dishId: string): Promise<void> {
    const id = dishId.trim()
    if (!id) return

    setDishes((current: any) => current.map((item: any) => {
      if (item.id !== id) return item

      return {
        ...item,
        clickCount: Math.max(0, Number(item.clickCount || 0) + 1)
      }
    }))

    setDishEntitiesById((current: any) => {
      const dish = current[id]

      if (!dish) return current

      return {
        ...current,
        [id]: {
          ...dish,
          clickCount: Math.max(0, Number(dish.clickCount || 0) + 1)
        }
      }
    })

    await repository.incrementDishClickCount(storeId, id)
  }

  async function deleteDishImage(url: string): Promise<void> {
    const clean = url.trim()
    if (!clean) return

    if (guardOfflineWriteOperation()) {
      return
    }

    const validSession = await ensureValidMerchantSessionLoadedForCloud()

    if (!validSession) {
      showSnackbar(merchantSessionEnsureSnackbarMessage())
      return
    }

    setStoreMerchantSessionFromAuthSession(validSession)
    bindMerchantSessionToRepository(repository)

    let ok = await repository.deleteDishImageByUrl(storeId, clean)

    if (!ok) {
      const detail = [
        repository.lastDeleteCode != null ? `code=${repository.lastDeleteCode}` : '',
        repository.lastDeleteBody ? `body=${repository.lastDeleteBody.slice(0, 300)}` : ''
      ].filter(Boolean).join(' ')

      const retry = await retryMerchantCloudOperationAfterAuthRefresh({
        errorInput: new Error(detail || 'Delete image failed.'),
        operation: () => repository.deleteDishImageByUrl(storeId, clean),
        isSuccess: (value: any) => value
      })

      if (retry.status === 'handled_without_retry') return

      if (retry.status === 'retried_success') {
        ok = true
      } else {
        showSnackbar('Delete image failed.')
        return
      }
    }

    setEditDishImageUrls((current: any) => current.filter((item: any) => item !== clean))
    setDishes((current: any) => current.map((item: any) => ({
      ...item,
      imageUrls: item.imageUrls.filter((imageUrl: string) => imageUrl !== clean),
      imageUri: item.imageUri === clean ? item.imageUrls.filter((imageUrl: string) => imageUrl !== clean)[0] || null : item.imageUri
    })))
    setDishEntitiesById((current: any) => {
      let changed = false
      const next: Record<string, DemoDish> = {}

      Object.entries(current as Record<string, DemoDish>).forEach(([id, dish]) => {
        const imageUrls = dish.imageUrls.filter((imageUrl: string) => imageUrl !== clean)
        const imageUri = dish.imageUri === clean ? imageUrls[0] || null : dish.imageUri

        if (imageUrls.length !== dish.imageUrls.length || imageUri !== dish.imageUri) {
          changed = true
          next[id] = {
            ...dish,
            imageUrls,
            imageUri
          }
          return
        }

        next[id] = dish
      })

      return changed ? next : current
    })
    showSnackbar('Image deleted.')
  }

  function toggleFavorite(dishIdInput: string): void {
    const dishId = dishIdInput.trim()
    if (!dishId) return

    const current = { favoriteIds, favoriteAddedAt, favoriteSnapshots }
    const isRemoving = isFavorite(favoriteIds, dishId)
    const next = isRemoving
      ? removeFavorites(current, [dishId])
      : addFavorite(current, dishId, getDishEntityById(dishId), nowMillis())

    persistFavoritesState(next.favoriteIds, next.favoriteAddedAt, next.favoriteSnapshots)

    if (isRemoving) {
      setFavoritesSelectedIds((ids: string[]) => ids.filter(id => id !== dishId))
      setStatusMessage('Removed from saved items.')
      return
    }

    setStatusMessage('Saved item.')
  }

  function clearFavoritesSelection(): void {
    setFavoritesSelectedIds([])
  }

  function toggleFavoriteSelection(dishIdInput: string): void {
    const dishId = dishIdInput.trim()
    if (!dishId) return

    setFavoritesSelectedIds((current: string[]) => toggleFavoriteSelectionId(current, dishId))
  }

  function deleteSelectedFavorites(): void {
    const selected = favoritesSelectedIds
      .map((id: string) => id.trim())
      .filter(Boolean)

    if (!selected.length) return

    const next = removeFavorites({ favoriteIds, favoriteAddedAt, favoriteSnapshots }, selected)
    persistFavoritesState(next.favoriteIds, next.favoriteAddedAt, next.favoriteSnapshots)
    setFavoritesSelectedIds([])

    const removedCount = selected.length
    setStatusMessage(removedCount === 1
      ? 'Removed from saved items.'
      : `Removed ${removedCount} saved items.`)
  }

  function clearHomeSortAndFilters(): void {
    setSearchQuery('')
    setSortMode('Default')
    setFilterRecommendedOnly(false)
    setFilterOnSaleOnly(false)
    setSelectedTags([])
    setHomePriceMinDraft('')
    setHomePriceMaxDraft('')
    setHomeAppliedMinPrice(null)
    setHomeAppliedMaxPrice(null)
    setHomeShowSortMenu(false)
    setHomeShowFilterMenu(false)
    setHomeShowPriceMenu(false)
  }

  function clearAdminItemsFilters(): void {
    setAdminItemsSearchQuery('')
    setAdminItemsSortMode('Default')
    setAdminItemsSortAscending(true)
    setAdminItemsFilterRecommended(false)
    setAdminItemsFilterHiddenOnly(false)
    setAdminItemsFilterDiscountOnly(false)
    setAdminItemsPriceMinDraft('')
    setAdminItemsPriceMaxDraft('')
    setAdminItemsAppliedMinPrice(null)
    setAdminItemsAppliedMaxPrice(null)
    setAdminItemsSelectedCategory(null)
  }

  function clearFavoritesFilters(): void {
    setFavoritesQuery('')
    setFavoritesSelectedCategory(null)
    setFavoritesSortMode('Default')
    setFavoritesFilterRecommendedOnly(false)
    setFavoritesFilterOnSaleOnly(false)
    setFavoritesPriceMinDraft('')
    setFavoritesPriceMaxDraft('')
    setFavoritesAppliedMinPrice(null)
    setFavoritesAppliedMaxPrice(null)
    setFavoritesShowSortMenu(false)
    setFavoritesShowFilterMenu(false)
    setFavoritesShowPriceMenu(false)
  }

  function updateHomeDishCloudFilters(input: Partial<DishCloudQueryFilters> = {}): DishCloudQueryFilters {
    const nextFilters = currentHomeDishCloudFilters(input)

    homeDishCloudFiltersRef.current = nextFilters

    return nextFilters
  }

  function invalidateHomeFilterRequests(): number {
    homeSearchRequestSeqRef.current += 1

    if (homeSearchDebounceTimerRef.current != null && isBrowser()) {
      window.clearTimeout(homeSearchDebounceTimerRef.current)
      homeSearchDebounceTimerRef.current = null
    }

    return homeSearchRequestSeqRef.current
  }

  function updateAdminItemsCloudFilters(input: Partial<DishCloudQueryFilters> = {}): DishCloudQueryFilters {
    const nextFilters = currentAdminItemsCloudFilters(input)

    adminItemsCloudFiltersRef.current = nextFilters

    return nextFilters
  }

  function toggleTag(tagInput: string): void {
    const tag = tagInput.trim()
    if (!tag) return

    setSelectedTags((current: any) => {
      if (current.includes(tag)) {
        return current.filter((item: any) => item !== tag)
      }

      return [...current, tag]
    })
  }

  function onToggleTag(tag: string): void {
    toggleTag(tag)
  }

  function onSelectedTagsChange(tags: string[]): void {
    const nextTags = Array.from(
      new Set(
        tags
          .map(tag => tag.trim())
          .filter(Boolean)
      )
    )

    const requestSeq = invalidateHomeFilterRequests()

    setSelectedTags(nextTags)
    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      selectedTags: nextTags
    }), requestSeq)
  }

  function onClearTags(): void {
    const requestSeq = invalidateHomeFilterRequests()

    setSelectedTags([])
    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      selectedTags: []
    }), requestSeq)
  }

  function onSearchQueryChange(value: string): void {
    setSearchQuery(value)

    const requestSeq = invalidateHomeFilterRequests()

    const nextFilters = updateHomeDishCloudFilters({
      searchQuery: value
    })

    if (!isBrowser()) {
      void refreshHomeDishesFilteredFirstPage(nextFilters, requestSeq)
      return
    }

    homeSearchDebounceTimerRef.current = window.setTimeout(() => {
      void refreshHomeDishesFilteredFirstPage(nextFilters, requestSeq)
    }, 350)
  }

  function onCategorySelected(value: string | null): void {
    const category = String(value || '').trim()
    const nextCategory = category || null
    const requestSeq = invalidateHomeFilterRequests()

    setSelectedCategory(nextCategory)

    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      categoryName: nextCategory
    }), requestSeq)
  }

  function onAdminItemsCategorySelected(value: string | null): void {
    const category = String(value || '').trim()
    const nextCategory = category || null

    setAdminItemsSelectedCategory(nextCategory)

    void refreshAdminItemsFilteredFirstPage(updateAdminItemsCloudFilters({
      categoryName: nextCategory
    }))
  }

  function onSortModeChange(value: ShowcaseHomeSortMode): void {
    const nextSortMode = normalizeSortMode(value)
    const requestSeq = invalidateHomeFilterRequests()

    setSortMode(nextSortMode)
    setHomeShowSortMenu(false)

    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      sortMode: nextSortMode
    }), requestSeq)
  }

  function onFilterRecommendedOnlyChange(value: boolean): void {
    const requestSeq = invalidateHomeFilterRequests()

    setFilterRecommendedOnly(value)
    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      recommendedOnly: value
    }), requestSeq)
  }

  function onFilterOnSaleOnlyChange(value: boolean): void {
    const requestSeq = invalidateHomeFilterRequests()

    setFilterOnSaleOnly(value)
    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      onSaleOnly: value
    }), requestSeq)
  }

  function onApplyHomeFilters(value: {
    recommendedOnly: boolean
    onSaleOnly: boolean
    minPriceDraft: string
    maxPriceDraft: string
  }): void {
    const min = parseHomePriceDraft(value.minPriceDraft)
    const max = parseHomePriceDraft(value.maxPriceDraft)
    const nextMin = min != null && max != null && min > max ? max : min
    const nextMax = min != null && max != null && min > max ? min : max
    const requestSeq = invalidateHomeFilterRequests()

    setFilterRecommendedOnly(value.recommendedOnly)
    setFilterOnSaleOnly(value.onSaleOnly)
    setHomePriceMinDraft(value.minPriceDraft)
    setHomePriceMaxDraft(value.maxPriceDraft)
    setHomeAppliedMinPrice(nextMin)
    setHomeAppliedMaxPrice(nextMax)
    setHomeShowFilterMenu(false)

    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      recommendedOnly: value.recommendedOnly,
      onSaleOnly: value.onSaleOnly,
      minPrice: nextMin,
      maxPrice: nextMax
    }), requestSeq)
  }

  function onHomeShowSortMenuChange(value: boolean): void {
    setHomeShowSortMenu(value)
  }

  function onHomeShowFilterMenuChange(value: boolean): void {
    setHomeShowFilterMenu(value)
  }

  function onHomeShowPriceMenuChange(value: boolean): void {
    setHomeShowPriceMenu(value)
  }

  function onHomePriceMinDraftChange(value: string): void {
    setHomePriceMinDraft(value)
  }

  function onHomePriceMaxDraftChange(value: string): void {
    setHomePriceMaxDraft(value)
  }

  function onHomeApplyPriceRange(): void {
    const min = parseHomePriceDraft(homePriceMinDraft)
    const max = parseHomePriceDraft(homePriceMaxDraft)
    const nextMin = min != null && max != null && min > max ? max : min
    const nextMax = min != null && max != null && min > max ? min : max
    const requestSeq = invalidateHomeFilterRequests()

    setHomeAppliedMinPrice(nextMin)
    setHomeAppliedMaxPrice(nextMax)
    setHomeShowPriceMenu(false)

    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      minPrice: nextMin,
      maxPrice: nextMax
    }), requestSeq)
  }

  function onHomeClearPriceRange(): void {
    const requestSeq = invalidateHomeFilterRequests()

    setHomePriceMinDraft('')
    setHomePriceMaxDraft('')
    setHomeAppliedMinPrice(null)
    setHomeAppliedMaxPrice(null)
    setHomeShowPriceMenu(false)

    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      minPrice: null,
      maxPrice: null
    }), requestSeq)
  }

  function onClearSortAndFilters(): void {
    const requestSeq = invalidateHomeFilterRequests()

    clearHomeSortAndFilters()

    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      searchQuery: '',
      selectedTags: [],
      recommendedOnly: false,
      onSaleOnly: false,
      minPrice: null,
      maxPrice: null,
      sortMode: 'Default'
    }), requestSeq)
  }

  function onClearAll(): void {
    const requestSeq = invalidateHomeFilterRequests()

    clearHomeSortAndFilters()
    setSelectedCategory(null)
    setSelectedTags([])
    setHomePriceMinDraft('')
    setHomePriceMaxDraft('')
    setHomeAppliedMinPrice(null)
    setHomeAppliedMaxPrice(null)
    setHomeShowPriceMenu(false)

    void refreshHomeDishesFilteredFirstPage(updateHomeDishCloudFilters({
      categoryName: null,
      searchQuery: '',
      selectedTags: [],
      recommendedOnly: false,
      onSaleOnly: false,
      minPrice: null,
      maxPrice: null,
      includeHidden: false,
      hiddenOnly: false,
      sortMode: 'Default'
    }), requestSeq)
  }

  function onHomeDishSelected(dishId: string): void {
    openDetail(dishId)
  }

  function onHomeProfileClick(): void {
    setPreviousScreen(ShowcaseScreens.Home)

    if (isAdminLoggedIn) {
      setScreen(ShowcaseScreens.Admin)
      void refreshAdminHomeCloudState(false)
      return
    }

    prepareLoginScreen(null)
    setScreen(ShowcaseScreens.Login)
  }

  function onFavoritesQueryChange(value: string): void {
    setFavoritesQuery(value)
  }

  function onFavoritesOpenDetail(dishId: string): void {
    openDetail(dishId)
  }

  function onFavoritesToggleSelect(dishId: string): void {
    toggleFavoriteSelection(dishId)
  }

  function onFavoritesClearSelection(): void {
    clearFavoritesSelection()
  }

  function onFavoritesDeleteSelected(): void {
    deleteSelectedFavorites()
  }

  function onFavoritesSortModeChange(value: ShowcaseHomeSortMode): void {
    setFavoritesSortMode(normalizeSortMode(value))
  }

  function onFavoritesFilterRecommendedOnlyChange(value: boolean): void {
    setFavoritesFilterRecommendedOnly(value)
  }

  function onFavoritesFilterOnSaleOnlyChange(value: boolean): void {
    setFavoritesFilterOnSaleOnly(value)
  }

  function onFavoritesClearSortAndFilters(): void {
    clearFavoritesFilters()
  }

  function onFavoritesShowSortMenuChange(value: boolean): void {
    setFavoritesShowSortMenu(value)
  }

  function onFavoritesShowFilterMenuChange(value: boolean): void {
    setFavoritesShowFilterMenu(value)
  }

  function onFavoritesShowPriceMenuChange(value: boolean): void {
    setFavoritesShowPriceMenu(value)
  }

  function onFavoritesPriceMinDraftChange(value: string): void {
    setFavoritesPriceMinDraft(value)
  }

  function onFavoritesPriceMaxDraftChange(value: string): void {
    setFavoritesPriceMaxDraft(value)
  }

  function onFavoritesApplyPriceRange(drafts?: { min: string; max: string }): void {
    applyPriceRangeFromDrafts(
      drafts?.min ?? favoritesPriceMinDraft,
      drafts?.max ?? favoritesPriceMaxDraft,
      setFavoritesAppliedMinPrice,
      setFavoritesAppliedMaxPrice
    )
    setFavoritesShowPriceMenu(false)
    setFavoritesShowFilterMenu(false)
  }

  function onFavoritesClearPriceRange(): void {
    setFavoritesPriceMinDraft('')
    setFavoritesPriceMaxDraft('')
    setFavoritesAppliedMinPrice(null)
    setFavoritesAppliedMaxPrice(null)
  }

  function onFavoritesCategorySelected(value: string | null): void {
    const category = String(value || '').trim()
    setFavoritesSelectedCategory(category || null)
  }

  function buildShowcaseCatalogUiActions(input: ShowcaseCatalogUiActionsInput) {
    const {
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
    } = input

    const { closeToHome, ShowcaseScreens, setEditDishPendingExitTarget, setEditValidationError } = ctx

    const homeActions: ShowcaseHomeActions = {
      ...bottomNavigationActions,

      onRefresh: () => {
        void refresh()
      },

      onLoadMore: () => {
        void loadMoreHomeDishes()
      },

      onCategorySelected,

      onDishSelected: onHomeDishSelected,

      onProfileClick: onHomeProfileClick,

      onBackToHome: closeToHome,

      onSearchQueryChange,

      onToggleTag,

      onClearTags,

      onSelectedTagsChange,

      onSortModeChange,

      onFilterRecommendedOnlyChange,

      onFilterOnSaleOnlyChange,

      onApplyHomeFilters,

      onClearSortAndFilters,

      onClearAll,

      onShowSortMenuChange: onHomeShowSortMenuChange,

      onShowFilterMenuChange: onHomeShowFilterMenuChange,

      onPriceMinDraftChange: onHomePriceMinDraftChange,

      onPriceMaxDraftChange: onHomePriceMaxDraftChange,

      onApplyPriceRange: onHomeApplyPriceRange,

      onClearPriceRange: onHomeClearPriceRange,

      onShowPriceMenuChange: onHomeShowPriceMenuChange,

      onToggleFavorite: toggleFavorite
    }

    const detailActions: ShowcaseDetailActions = {
      ...bottomNavigationActions,

      onBackToHome: closeToHome,

      onBack: handleShowcaseBack,

      onEdit: () => {
        if (!selectedDish) return
        openEditDish(selectedDish.id)
      },

      onToggleFavorite: () => {
        if (!selectedDish) return
        toggleFavorite(selectedDish.id)
      },

      onOpenChat: () => {
        void openCustomerChatFromScreen(
          ShowcaseScreens.Detail,
          buildPendingFromSelectedDish()
        )
      },

      onOpenImage: url => {
        const index = selectedDishImages.indexOf(url)
        onDetailImageIndexChanged(index >= 0 ? index : 0)
      },

      onImageIndexChanged: onDetailImageIndexChanged,

      onBookAppointment: openAppointmentFromSelectedDish,

      onSavePreviewImage: savePreviewImage
    }

    const favoritesActions: ShowcaseFavoritesActions = {
      ...bottomNavigationActions,

      onBackToHome: closeToHome,

      onBack: handleShowcaseBack,

      onQueryChange: onFavoritesQueryChange,

      onOpenDetail: onFavoritesOpenDetail,

      onToggleSelect: onFavoritesToggleSelect,

      onClearSelection: onFavoritesClearSelection,

      onDeleteSelected: onFavoritesDeleteSelected,

      onSortModeChange: onFavoritesSortModeChange,

      onFilterRecommendedOnlyChange: onFavoritesFilterRecommendedOnlyChange,

      onFilterOnSaleOnlyChange: onFavoritesFilterOnSaleOnlyChange,

      onClearSortAndFilters: onFavoritesClearSortAndFilters,

      onShowSortMenuChange: onFavoritesShowSortMenuChange,

      onShowFilterMenuChange: onFavoritesShowFilterMenuChange,

      onPriceMinDraftChange: onFavoritesPriceMinDraftChange,

      onPriceMaxDraftChange: onFavoritesPriceMaxDraftChange,

      onApplyPriceRange: onFavoritesApplyPriceRange,

      onClearPriceRange: onFavoritesClearPriceRange,

      onShowPriceMenuChange: onFavoritesShowPriceMenuChange,

      onCategorySelected: onFavoritesCategorySelected
    }

    const editDishActions: ShowcaseEditDishActions = {
      onBackToHome: () => requestEditDishExit('home'),

      onBack: handleShowcaseBack,

      onConfirmExit: confirmEditDishExit,

      onDismissExitConfirm: () => setEditDishPendingExitTarget(null),

      onNameChange: onEditNameChange,

      onPriceChange: onEditPriceChange,

      onDiscountPriceChange: onEditDiscountPriceChange,
      onBookingDurationChange: onEditBookingDurationChange,

      onDescriptionChange: onEditDescriptionChange,

      onCategorySelected: onEditCategorySelected,

      onToggleRecommended: onEditToggleRecommended,

      onToggleHidden: onEditToggleHidden,

      onPickImage: onEditPickImageClick,

      onImagePicked: value => {
        void onEditImageSelected(value)
      },

      onRemoveImage: onEditRemoveImage,

      onMoveImage: onEditMoveImage,

      onSave: () => {
        void onEditSave()
      },

      onDelete: null,

      onDismissError: () => {
        setEditValidationError(null)
      }
    }

    const adminCatalogActions: ShowcaseAdminCatalogActions = {
      onLoadMoreItems: () => {
        void loadMoreAdminItems()
      },
      onItemsSortModeChange: onAdminItemsSortModeChange,
      onItemsSearchQueryChange: onAdminItemsSearchQueryChange,
      onClearItemsSearchQuery: clearAdminItemsSearchQuery,
      onItemsFilterRecommendedChange: onAdminItemsFilterRecommendedChange,
      onItemsFilterHiddenOnlyChange: onAdminItemsFilterHiddenOnlyChange,
      onItemsFilterDiscountOnlyChange: onAdminItemsFilterDiscountOnlyChange,
      onApplyItemsFilters: onAdminItemsApplyFilters,
      onPriceMinDraftChange: onAdminItemsPriceMinDraftChange,
      onPriceMaxDraftChange: onAdminItemsPriceMaxDraftChange,
      onApplyPriceRange: onAdminItemsApplyPriceRange,
      onClearPriceRange: onAdminItemsClearPriceRange,
      onSelectCategory: onAdminItemsCategorySelected,
      onAddCategory: value => {
        void addCategory(value)
      },
      onDeleteCategory: value => {
        void requestDeleteCategory(value)
      },
      onMoveCategory: (name, direction) => {
        void moveCategory(name, direction)
      },
      onRenameCategory: (oldName, newName) => {
        void renameCategory(oldName, newName)
      },
      onOpenItemsManager: () => {
        void openAdminItemsScreen()
      },
      onOpenCategoriesManager: () => {
        void openAdminCategoriesScreen()
      },
      onAddNewDish: openNewDishScreen,
      onEditDish: openEditDish,
      onDeleteDish: requestDeleteDish,
      onToggleSelectDish: toggleAdminDishSelected,
      onClearSelectedDishes: clearAdminDishSelection,
      onDeleteSelectedDishes: () => {
        void deleteSelectedDishes()
      },
      onDismissPendingDelete: dismissPendingDelete,
      onConfirmPendingDelete: () => {
        if (!pendingDeleteDishId) return
        void deleteDish(pendingDeleteDishId)
      },
      onRequestDeleteCategory: value => {
        requestDeleteCategory(value)
      },
      onDismissCategoryDeleteDialogs: dismissCategoryDeleteDialogs,
      onConfirmPendingDeleteCategory: () => {
        void confirmPendingDeleteCategory()
      }
    }

    return { homeActions, detailActions, favoritesActions, editDishActions, adminCatalogActions }
  }

  return {
    currentHomeDishCloudFilters,
    currentAdminItemsCloudFilters,
    refreshHomeDishesFilteredFirstPage,
    refreshAdminItemsFilteredFirstPage,
    buildShowcaseCatalogUiActions,
    requestEditDishExit,
    confirmEditDishExit,
    openAdminItemsScreen,
    openAdminCategoriesScreen,
    openFavorites,
    closeFavorites,
    openEditDish,
    startNewDish,
    loadMoreHomeDishes,
    loadMoreAdminItems,
    onAdminItemsApplyPriceRange,
    onAdminItemsClearPriceRange,
    onAdminItemsFilterDiscountOnlyChange,
    onAdminItemsFilterHiddenOnlyChange,
    onAdminItemsFilterRecommendedChange,
    onAdminItemsApplyFilters,
    onAdminItemsPriceMaxDraftChange,
    onAdminItemsPriceMinDraftChange,
    onAdminItemsSearchQueryChange,
    onAdminItemsSortModeChange,
    removeCategory,
    addCategory,
    requestDeleteCategory,
    confirmDeleteCategory,
    renameCategory,
    moveCategory,
    saveDishFromEditForm,
    deleteDish,
    visibleDishes,
    visibleAdminItems,
    clearAdminDishSelection,
    toggleAdminDishSelected,
    deleteSelectedDishes,
    requestDeleteDish,
    dismissPendingDelete,
    updateEditDraft,
    onEditNameChange,
    onEditPriceChange,
    onEditDiscountPriceChange,
    onEditDescriptionChange,
    onEditCategorySelected,
    onEditToggleRecommended,
    onEditToggleHidden,
    uploadDishImageIfNeeded,
    onEditImageSelected,
    onEditImagesSelected,
    onEditRemoveImage,
    onEditRemoveSelectedImage,
    onEditMoveImage,
    onEditPickImageClick,
    onEditImageLimitReached,
    updateDish,
    onEditSave,
    deriveEditState,
    getEditDeleteAction,
    incrementDishClick,
    deleteDishImage,
    toggleFavorite,
    clearFavoritesSelection,
    toggleFavoriteSelection,
    deleteSelectedFavorites,
    clearHomeSortAndFilters,
    clearAdminItemsFilters,
    clearFavoritesFilters,
    toggleTag,
    onToggleTag,
    onSelectedTagsChange,
    onClearTags,
    onSearchQueryChange,
    onCategorySelected,
    onAdminItemsCategorySelected,
    onSortModeChange,
    onFilterRecommendedOnlyChange,
    onFilterOnSaleOnlyChange,
    onApplyHomeFilters,
    onHomeShowSortMenuChange,
    onHomeShowFilterMenuChange,
    onHomeShowPriceMenuChange,
    onHomePriceMinDraftChange,
    onHomePriceMaxDraftChange,
    onHomeApplyPriceRange,
    onHomeClearPriceRange,
    onClearSortAndFilters,
    onClearAll,
    onHomeDishSelected,
    onHomeProfileClick,
    onFavoritesQueryChange,
    onFavoritesOpenDetail,
    onFavoritesToggleSelect,
    onFavoritesClearSelection,
    onFavoritesDeleteSelected,
    onFavoritesSortModeChange,
    onFavoritesFilterRecommendedOnlyChange,
    onFavoritesFilterOnSaleOnlyChange,
    onFavoritesClearSortAndFilters,
    onFavoritesShowSortMenuChange,
    onFavoritesShowFilterMenuChange,
    onFavoritesShowPriceMenuChange,
    onFavoritesPriceMinDraftChange,
    onFavoritesPriceMaxDraftChange,
    onFavoritesApplyPriceRange,
    onFavoritesClearPriceRange,
    onFavoritesCategorySelected
  }
}
