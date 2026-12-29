import { ShowcaseReadCache, showcaseReadKey } from './showcaseReadCache'
import { pagedReadAppend, pagedReadPagination, refreshScopedPagedRead, type ShowcasePagedRead } from './showcasePagedRead'
import { defaultServiceDepositDraft, serviceDepositDraftFromItem, resolveServiceDeposit, serviceDepositPreview, type ServiceDepositDraft } from '../catalog/showcaseServiceDepositDomain'
import type { DepositSettingsController, ServiceDepositMode } from '@/contracts/showcase-ui/bookingPayments'
import { mergeImageVariantMap, imageVariantUrls } from '../showcaseImageVariantMap'
import { type ShowcaseBottomNavigationActions, type ShowcaseHomeActions, type ShowcaseChatProductShare, type ShowcaseChatAppointmentShare, type ShowcaseDetailActions, type ShowcaseFavoritesActions, type ShowcaseEditDishActions, type ShowcaseAdminActions } from '../showcaseUiContract'
import { type ShowcaseCatalogItem } from '@/contracts/showcase-ui/catalog'
import { dishEditFingerprint } from '../catalog/showcaseDishEditFingerprint'
import { buildPendingDishSyncOperations, type PendingSyncOperation } from '../sync/showcaseSyncDomain'
import { buildCatalogFirstPagePaginationState, filterLocalAdminItems as filterCatalogLocalAdminItems, filterLocalHomeDishes as filterCatalogLocalHomeDishes, mergeCatalogItemsById, sortedHomeDishesForDisplay } from '../catalog/showcaseCatalogDomain'
import { SHOWCASE_PAGE_SIZE } from '../showcaseCloudConfig'
import { ndjcTrace, ndjcTraceError, normalizeText, normalizeNullableText, normalizeNumber, createUuidLikeId, loadItemEditorDraftLocally, clearItemEditorDraftLocally, formatPlainNumber, manualCategoryNamesToCloudCategories } from './showcaseViewModelUtils'
import { loadFavoritesFromStorage, loadManualCategoriesFromStorage, mergeUniqueById, normalizeDishBookingDurationMinutes, type DemoDish, type ShowcaseFavoriteSnapshot, type SyncState } from '../showcaseModels'
import type { ShowcaseEditDishUiState, ShowcaseHomeSortMode, ShowcaseScreenName } from '../showcaseUiContract'
import type { CloudCategory, CloudDishFilterRow } from '../repositories/showcaseRepositoryCommon'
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

type ShowcaseCatalogActionsContext = Pick<ReturnType<typeof useShowcaseCatalogState>, 'setHomeDishFilterRows' | 'setHomeFilterMetadataResolved'> & {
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
  editDishSourceRef: { current: DemoDish | null }
  itemEditorImageDraftDirtyRef: { current: boolean }
  editDishRecommended: boolean
  editDishHidden: boolean
  editDishName: string
  editDishOriginalPrice: string
  editDishDiscountPrice: string
  editDishBookingDuration: string
  editDishBookingDepositRequired: boolean
  editDepositDraft: ServiceDepositDraft
  setEditDepositDraft: (value: ServiceDepositDraft) => void
  depositCurrency: string
  depositSettings: DepositSettingsController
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
  categoryWriteRuntimeRef: MutableRefLike<{ busy: boolean; revision: number; orderUncertain: boolean }>
  setAdminItemsLoading: (loading: boolean) => void
  setAdminCategoriesLoading: (loading: boolean) => void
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
  catalogReadCacheRef: MutableRefLike<ShowcaseReadCache<ShowcasePagedRead<DemoDish>>>
  adminItemsSearchRequestSeqRef: MutableRefLike<number>
  adminItemsCloudFiltersRef: MutableRefLike<DishCloudQueryFilters>
  homeSearchDebounceTimerRef: MutableRefLike<number | null>
  homeSearchRequestSeqRef: MutableRefLike<number>
  homeLoadMoreRequestRef: MutableRefLike<number | null>
  homeFilterMetadataRef: MutableRefLike<{ storeId: string; fetchedAt: number; pending: Promise<CloudDishFilterRow[]> | null } | null>
  businessCloudAppliedRef: { current: string | null }
  setHomeCatalogResolved: (resolved: boolean) => void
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
  setAdminItemsFilterDepositOnly: StateSetter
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
  setEditDishBookingDepositRequired: (value: boolean) => void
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
  setScreenBack: (screen: ShowcaseScreenName) => void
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
  | 'onReorderCategories'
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
    setHomeFilterMetadataResolved,
    homePagination,
    adminItemsPagination,
    setHomePagination,
    setAdminItemsPagination,
    adminItemIds,
    currentScreenRef,
    itemEditorImageDraftDirtyRef,
    editDishBaselineRef,
    editDishSourceRef,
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
    categoryWriteRuntimeRef,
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
    catalogReadCacheRef,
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
    homeLoadMoreRequestRef,
    homeFilterMetadataRef,
    businessCloudAppliedRef,
    setHomeCatalogResolved,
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

    const depositRule = resolveServiceDeposit(editDepositDraft, depositCurrency)
    return {
      id,
      name,
      title: name,
      description: editDishDescription.trim().slice(0, 200),
      category: editDishCategory?.trim() || '',
      originalPrice,
      discountPrice,
      bookingDurationMinutes: normalizeDishBookingDurationMinutes(Number(editDishBookingDuration.trim())),
      bookingDepositRequired: editDishBookingDepositRequired,
      bookingDepositMode: depositRule.mode,
      bookingDepositValue: depositRule.value,
      bookingDepositAmountSet: existing?.bookingDepositAmountSet || false,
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

    if (editDishBookingDepositRequired) {
      const settings = depositSettings.status?.settings
      if (!settings) return 'Verify deposit settings before saving.'
      if (serviceDepositPreview(editDepositDraft, depositCurrency, Number(discountText || priceText),
        settings.default_mode ?? 'fixed', settings.default_value ?? 2000) === null) {
        return 'Enter a valid deposit no greater than the service price.'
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
    setEditDishBookingDepositRequired(Boolean(draft?.bookingDepositRequired))
    setEditDepositDraft(draft?.depositDraft ?? defaultServiceDepositDraft())
    setEditDishRecommended(false)
    setEditDishHidden(false)
    setEditDishImageUrlsState([])
    setEditValidationError(null)
    setEditImageUploadError(null)
    setIsSavingEditDish(false)
    setIsBlockingEditDish(false)
  }

  function fillEditDishForm(dish: DemoDish): void {
    editDishSourceRef.current = { ...dish }
    const cached = loadItemEditorDraftLocally(storeId, 'edit')
    const useCachedForEdit = Boolean(cached && cached.editingId === dish.id)
    if (useCachedForEdit) editDishSourceRef.current = { ...dish, updatedAt: cached?.baseVersion ?? -1 }
    const shouldKeepCurrentImages = shouldProtectEditDishImagesFromExternalHydration(dish.id)

    editDishBaselineRef.current = dishEditFingerprint({
      name: dish.name || dish.title || '',
      description: dish.description || '',
      category: dish.category || null,
      originalPrice: formatPlainNumber(dish.originalPrice),
      discountPrice: dish.discountPrice ? formatPlainNumber(dish.discountPrice) : '',
      bookingDuration: dish.bookingDurationMinutes?.toString() || '',
      bookingDepositRequired: Boolean(dish.bookingDepositRequired),
      depositDraft: serviceDepositDraftFromItem(dish),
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
    setEditDishBookingDepositRequired(useCachedForEdit ? cached?.bookingDepositRequired ?? Boolean(dish.bookingDepositRequired) : Boolean(dish.bookingDepositRequired))
    setEditDepositDraft(useCachedForEdit ? cached?.depositDraft ?? serviceDepositDraftFromItem(dish) : serviceDepositDraftFromItem(dish))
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
      baseVersion: editDishSourceRef.current?.updatedAt,
      isNew: !editDishId,
      name: editDishName.trim(),
      price: editDishOriginalPrice.trim(),
      discountPrice: editDishDiscountPrice.trim(),
      bookingDuration: editDishBookingDuration.trim(),
      bookingDepositRequired: editDishBookingDepositRequired,
      depositDraft: editDepositDraft,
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
    clearCurrentItemEditorDraftLocally()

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

    if (localManualCategories.length && !categories.length) {
      setCategories(manualCategoryNamesToCloudCategories(localManualCategories))
    }

    setLastRetryOp(ShowcaseRetryOps.LoadFromCloud)
    setPreviousScreen(screen)
    setScreen('AdminItems')

    void refreshAdminItemsFilteredFirstPage(currentAdminItemsCloudFilters())
  }

  async function refreshAdminCategoriesData(background = false): Promise<void> {
    if (adminCategoriesRefreshInFlightRef.current || categoryWriteRuntimeRef.current.busy) return

    adminCategoriesRefreshInFlightRef.current = true
    const categoryRevision = categoryWriteRuntimeRef.current.revision
    if (!background) ctx.setAdminCategoriesLoading(true)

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

      const [serviceStatus, cloudCategories] = await Promise.all([
        repository.fetchStoreServiceStatus(storeId),
        repository.fetchCategories(storeId, Boolean(validSession))
      ])

      const cloudManualCategories = cloudCategories
        .map(item => item.name.trim())
        .filter(Boolean)

      const effectiveManualCategories = cloudManualCategories

      setCloudStatus(serviceStatus)
      setIsWriteAllowed(serviceStatus ? serviceStatus.isWriteAllowed : await repository.isStoreWriteAllowed(storeId))
      if (categoryRevision !== categoryWriteRuntimeRef.current.revision || categoryWriteRuntimeRef.current.busy) return
      categoryWriteRuntimeRef.current.orderUncertain = false
      setCategories(cloudCategories)

      saveManualCategoriesToStorage(storeId, effectiveManualCategories)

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

      if (!background && screen === 'AdminCategories') showSnackbar('Failed to refresh categories from cloud.')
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
      if (!background) ctx.setAdminCategoriesLoading(false)
    }
  }

  async function openAdminCategoriesScreen(): Promise<void> {
    setLastRetryOp(ShowcaseRetryOps.LoadFromCloud)
    setPreviousScreen(screen)
    setScreen('AdminCategories')

    const local = loadManualCategoriesFromStorage(storeId)
    if (local.length && !categories.length) setCategories(manualCategoryNamesToCloudCategories(local))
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
    setScreenBack(ShowcaseScreens.Home)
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
      depositOnly: input.depositOnly === undefined ? currentFilters.depositOnly : input.depositOnly,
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
    offset: number,
    deferCategoryLookup = false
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
      offset,
      deferCategoryLookup
    })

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
      depositOnly: filters.depositOnly,
      hiddenOnly: filters.hiddenOnly,
      sortMode: filters.sortMode,
      limit: SHOWCASE_PAGE_SIZE.adminItems,
      offset
    })

    return items
  }

  function filterLocalHomeDishes(items: DemoDish[], filters: DishCloudQueryFilters): DemoDish[] {
    return filterCatalogLocalHomeDishes(items, filters)
  }

  function filterLocalAdminItems(items: DemoDish[], filters: DishCloudQueryFilters): DemoDish[] {
    return filterCatalogLocalAdminItems(items, filters)
  }

  function refreshHomeFilterMetadata(force = false): void {
    let entry = homeFilterMetadataRef.current
    if (!entry || entry.storeId !== storeId || force) {
      entry = { storeId, fetchedAt: 0, pending: null }
      homeFilterMetadataRef.current = entry
    }
    if (entry.pending || Date.now() - entry.fetchedAt < 60000) return
    const currentEntry = entry
    const pending = repository.fetchDishFilterRows({ storeId })
    currentEntry.pending = pending
    void pending.then(rows => {
      if (homeFilterMetadataRef.current !== currentEntry) return
      currentEntry.fetchedAt = Date.now()
      setHomeDishFilterRows(rows)
      setHomeFilterMetadataResolved(true)
    }).catch(() => {
      if (homeFilterMetadataRef.current === currentEntry) showSnackbar('Unable to refresh item filters. Please retry.')
    }).finally(() => {
      if (currentEntry.pending === pending) currentEntry.pending = null
    })
  }

  async function refreshHomeDishesFilteredFirstPage(
    filtersInput: DishCloudQueryFilters = currentHomeDishCloudFilters(),
    requestSeq = ++homeSearchRequestSeqRef.current,
    refreshMetadata = false,
    background = false
  ): Promise<void> {
    if (requestSeq !== homeSearchRequestSeqRef.current) return
    setHomePagination(current => ({ ...current, isLoadingMore: false }))
    refreshHomeFilterMetadata(refreshMetadata && !background)
    const cache = catalogReadCacheRef.current
    const cacheVersion = cache.version()
    const cacheKey = showcaseReadKey(storeId, 'public', filtersInput)
    const cached = cache.get(cacheKey)
    const local = cached ? [] : filterLocalHomeDishes(mergeCatalogItemsById(loadDishesFromStorage(storeId), dishesFromIds(homeDishIds)), filtersInput)
    const visible = cached?.rows ?? local
    mergeDishEntities(visible)
    setHomeDishIds(dishIdsFromItems(visible))
    setHomePagination(cached ? { ...pagedReadPagination(cached), isLoadingMore: true } :
      { nextOffset: 0, hasMore: false, isLoadingMore: false })
    const isCurrent = () => requestSeq === homeSearchRequestSeqRef.current && cache.version() === cacheVersion
    try {
      const snapshot = await refreshScopedPagedRead(
        offset => fetchHomeDishesFilteredPage(filtersInput, offset), SHOWCASE_PAGE_SIZE.homeDishes,
        cached, item => item.id, isCurrent, cache, cacheKey, background
      )
      if (!snapshot || !isCurrent()) return
      cache.set(cacheKey, snapshot, cacheVersion)
      businessCloudAppliedRef.current = storeId
      setHomeCatalogResolved(true)
      const ordered = filtersInput.sortMode === 'Default' ? sortedHomeDishesForDisplay(snapshot.rows) : snapshot.rows
      const merged = sortedDishesForStorage(ordered)
      mergeDishEntities(merged)
      setHomeDishIds(dishIdsFromItems(ordered))
      setDishes(current => mergeCatalogItemsById(current, merged))
      refreshFavoritesList(merged)
      replaceDishPendingSyncOperations(merged)
      setHomePagination(pagedReadPagination(snapshot))
      if (!background) setStatusMessage(snapshot.rows.length ? 'Loaded from cloud.' : 'No data.')
    } catch (error) {
      if (!isCurrent()) return
      setHomeCatalogResolved(true)
      if (cached) setHomePagination(pagedReadPagination(cached))
      setStatusMessage(error instanceof Error ? error.message : 'Failed to refresh items.')
      if (!background) showSnackbar('Unable to load items. Please refresh and retry.')
    }
  }

  function invalidateAdminItemsRequests(clearSelection = false): number {
    adminItemsSearchRequestSeqRef.current += 1
    ctx.setAdminItemsLoading(false)
    if (adminItemsSearchDebounceTimerRef.current != null && isBrowser()) {
      window.clearTimeout(adminItemsSearchDebounceTimerRef.current)
      adminItemsSearchDebounceTimerRef.current = null
    }
    if (clearSelection) setAdminSelectedDishIds([])
    setAdminItemsPagination(current => ({ ...current, hasMore: false, isLoadingMore: false }))
    return adminItemsSearchRequestSeqRef.current
  }

  function refreshAdminItemsForChangedFilters(filters: DishCloudQueryFilters): void {
    const requestSeq = invalidateAdminItemsRequests(true)
    void refreshAdminItemsFilteredFirstPage(filters, requestSeq)
  }

  async function refreshAdminItemsFilteredFirstPage(
    filtersInput: DishCloudQueryFilters = currentAdminItemsCloudFilters(),
    requestSeq?: number,
    background = false
  ): Promise<void> {
    const seq = requestSeq ?? invalidateAdminItemsRequests()
    if (seq !== adminItemsSearchRequestSeqRef.current) return
    const cache = catalogReadCacheRef.current
    const cacheVersion = cache.version()
    const cacheKey = showcaseReadKey(storeId, 'merchant', merchantSession?.authUserId ?? null, filtersInput)
    const cached = isAdminLoggedIn && merchantSession?.authUserId ? cache.get(cacheKey) : undefined
    const local = !cached && isAdminLoggedIn && merchantSession?.authUserId
      ? filterLocalAdminItems(mergeCatalogItemsById(loadDishesFromStorage(storeId), dishesFromIds(adminItemIds)), filtersInput) : []
    const visible = cached?.rows ?? local
    mergeDishEntities(visible)
    setAdminItemIds(dishIdsFromItems(visible))
    setAdminItemsPagination(cached ? { ...pagedReadPagination(cached), isLoadingMore: true } :
      { nextOffset: 0, hasMore: false, isLoadingMore: false })
    ctx.setAdminItemsLoading(!cached && !local.length)
    const isCurrent = () => seq === adminItemsSearchRequestSeqRef.current && cache.version() === cacheVersion
    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (!isCurrent()) return
      if (!validSession) {
        if (cached) setAdminItemsPagination(pagedReadPagination(cached))
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }
      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
      const snapshot = await refreshScopedPagedRead(offset => fetchAdminItemsFilteredPage(filtersInput, offset),
        SHOWCASE_PAGE_SIZE.adminItems, cached, item => item.id, isCurrent, cache, cacheKey, background)
      if (!snapshot || !isCurrent()) return
      cache.set(showcaseReadKey(storeId, 'merchant', validSession.authUserId, filtersInput), snapshot, cacheVersion)
      mergeDishEntities(snapshot.rows)
      setAdminItemIds(dishIdsFromItems(snapshot.rows))
      setDishes(current => mergeCatalogItemsById(current, snapshot.rows))
      refreshFavoritesList(snapshot.rows)
      replaceDishPendingSyncOperations(snapshot.rows)
      setAdminItemsPagination(pagedReadPagination(snapshot))
      if (!background) setStatusMessage(snapshot.rows.length ? 'Loaded from cloud.' : 'No data.')
    } catch (error) {
      if (!isCurrent()) return
      if (cached) setAdminItemsPagination(pagedReadPagination(cached))
      const message = error instanceof Error ? error.message : 'Failed to refresh items.'
      setStatusMessage(message)
      if (!background) showSnackbar(message)
    } finally {
      if (seq === adminItemsSearchRequestSeqRef.current) ctx.setAdminItemsLoading(false)
    }
  }

  async function loadMoreHomeDishes(): Promise<void> {
    const seq = homeSearchRequestSeqRef.current
    if (homePagination.isLoadingMore || !homePagination.hasMore || homeLoadMoreRequestRef.current === seq) return
    const pagination = homePagination
    const cacheVersion = catalogReadCacheRef.current.version()
    const filters = currentHomeDishCloudFilters()
    homeLoadMoreRequestRef.current = seq
    setHomePagination(current => ({ ...current, isLoadingMore: true }))

    try {
      const nextItems = await fetchHomeDishesFilteredPage(filters, pagination.nextOffset)
      if (seq !== homeSearchRequestSeqRef.current || cacheVersion !== catalogReadCacheRef.current.version()) return
      const currentItems = dishesFromIds(homeDishIds)
      const merged = filters.sortMode === 'Default'
        ? sortedHomeDishesForDisplay(mergeUniqueById(currentItems, nextItems))
        : mergeUniqueById(currentItems, nextItems)

      mergeDishEntities(nextItems)
      setHomeDishIds(dishIdsFromItems(merged))
      setDishes(current => mergeCatalogItemsById(current, merged))
      refreshFavoritesList(merged)
      replaceDishPendingSyncOperations(merged)
      const cache = catalogReadCacheRef.current
      const key = showcaseReadKey(storeId, 'public', filters)
      const previous = cache.get(key) ?? { rows: currentItems, nextOffset: pagination.nextOffset, hasMore: true }
      const snapshot = pagedReadAppend(previous, nextItems, SHOWCASE_PAGE_SIZE.homeDishes, item => item.id)
      cache.set(key, snapshot, cacheVersion)
      setHomePagination(pagedReadPagination(snapshot))
    } catch (error) {
      if (seq !== homeSearchRequestSeqRef.current || cacheVersion !== catalogReadCacheRef.current.version()) return
      setHomePagination(current => ({ ...current, isLoadingMore: false }))
      setStatusMessage(error instanceof Error ? error.message : 'Failed to load more items.')
    } finally {
      if (homeLoadMoreRequestRef.current === seq && cacheVersion === catalogReadCacheRef.current.version()) {
        homeLoadMoreRequestRef.current = null
      }
    }
  }

  async function loadMoreAdminItems(): Promise<void> {
    if (adminItemsPagination.isLoadingMore || !adminItemsPagination.hasMore) return
    const seq = adminItemsSearchRequestSeqRef.current
    const filters = currentAdminItemsCloudFilters()
    const pagination = adminItemsPagination
    const cacheVersion = catalogReadCacheRef.current.version()
    setAdminItemsPagination(current => ({ ...current, isLoadingMore: true }))
    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (seq !== adminItemsSearchRequestSeqRef.current || cacheVersion !== catalogReadCacheRef.current.version()) return
      if (!validSession) {
        setAdminItemsPagination(current => ({ ...current, isLoadingMore: false }))
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }
      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
      const nextItems = await fetchAdminItemsFilteredPage(filters, pagination.nextOffset)
      if (seq !== adminItemsSearchRequestSeqRef.current || cacheVersion !== catalogReadCacheRef.current.version()) return
      const merged = mergeUniqueById(dishesFromIds(adminItemIds), nextItems)
      mergeDishEntities(nextItems)
      setAdminItemIds(dishIdsFromItems(merged))
      setDishes(current => mergeCatalogItemsById(current, merged))
      refreshFavoritesList(merged)
      replaceDishPendingSyncOperations(merged)
      const cache = catalogReadCacheRef.current
      const key = showcaseReadKey(storeId, 'merchant', validSession.authUserId, filters)
      const previous = cache.get(key) ?? { rows: dishesFromIds(adminItemIds), nextOffset: pagination.nextOffset, hasMore: true }
      const snapshot = pagedReadAppend(previous, nextItems, SHOWCASE_PAGE_SIZE.adminItems, item => item.id)
      cache.set(key, snapshot, cacheVersion)
      setAdminItemsPagination(pagedReadPagination(snapshot))
    } catch (error) {
      if (seq !== adminItemsSearchRequestSeqRef.current || cacheVersion !== catalogReadCacheRef.current.version()) return
      setAdminItemsPagination(current => ({ ...current, isLoadingMore: false }))
      showSnackbar(error instanceof Error ? error.message : 'Failed to load more items.')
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
    editDishSourceRef.current = null
    resetEditDishForm()
    setSelectedDishId(null)

    if (screen !== 'Edit') {
      setPreviousScreen(screen)
    }

    setStatusMessage(null)
    setEditValidationError(null)
    setScreen('Edit')
  }

  function parseAdminPriceDraft(value: string): number | null {
    const text = value.trim()
    if (!text) return null
    const price = Number(text)
    return Number.isFinite(price) && price >= 0 ? price : null
  }

  function validAdminPriceDraft(value: string): boolean {
    return !value.trim() || (Number.isFinite(Number(value)) && Number(value) >= 0)
  }

  function onAdminItemsApplyPriceRange(): void {
    if (!validAdminPriceDraft(adminItemsPriceMinDraft) || !validAdminPriceDraft(adminItemsPriceMaxDraft)) {
      showSnackbar('Enter a valid non-negative price.')
      return
    }
    const min = parseAdminPriceDraft(adminItemsPriceMinDraft)
    const max = parseAdminPriceDraft(adminItemsPriceMaxDraft)
    const nextMin = min != null && max != null && min > max ? max : min
    const nextMax = min != null && max != null && min > max ? min : max

    setAdminItemsAppliedMinPrice(nextMin)
    setAdminItemsAppliedMaxPrice(nextMax)

    refreshAdminItemsForChangedFilters(updateAdminItemsCloudFilters({
      minPrice: nextMin,
      maxPrice: nextMax
    }))
  }

  function onAdminItemsClearPriceRange(): void {
    setAdminItemsPriceMinDraft('')
    setAdminItemsPriceMaxDraft('')
    setAdminItemsAppliedMinPrice(null)
    setAdminItemsAppliedMaxPrice(null)

    refreshAdminItemsForChangedFilters(updateAdminItemsCloudFilters({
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
    depositOnly: boolean
    minPriceDraft: string
    maxPriceDraft: string
  }): void {
    if (!validAdminPriceDraft(value.minPriceDraft) || !validAdminPriceDraft(value.maxPriceDraft)) {
      showSnackbar('Enter a valid non-negative price.')
      return
    }
    const min = parseAdminPriceDraft(value.minPriceDraft)
    const max = parseAdminPriceDraft(value.maxPriceDraft)
    const nextMin = min != null && max != null && min > max ? max : min
    const nextMax = min != null && max != null && min > max ? min : max

    setAdminItemsFilterRecommended(value.recommendedOnly)
    setAdminItemsFilterHiddenOnly(value.hiddenOnly)
    setAdminItemsFilterDiscountOnly(value.discountOnly)
    setAdminItemsFilterDepositOnly(value.depositOnly)
    setAdminItemsPriceMinDraft(value.minPriceDraft)
    setAdminItemsPriceMaxDraft(value.maxPriceDraft)
    setAdminItemsAppliedMinPrice(nextMin)
    setAdminItemsAppliedMaxPrice(nextMax)

    refreshAdminItemsForChangedFilters(updateAdminItemsCloudFilters({
      recommendedOnly: value.recommendedOnly,
      hiddenOnly: value.hiddenOnly,
      onSaleOnly: value.discountOnly,
      depositOnly: value.depositOnly,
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

    const requestSeq = invalidateAdminItemsRequests(true)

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

    refreshAdminItemsForChangedFilters(updateAdminItemsCloudFilters({
      sortMode: nextMode
    }))
  }

  function refreshCatalogViewsAfterCategoryChange(): void {
    catalogReadCacheRef.current.clear()
    homeFilterMetadataRef.current = null
    const homeSeq = invalidateHomeFilterRequests()
    void refreshHomeDishesFilteredFirstPage(currentHomeDishCloudFilters(), homeSeq)
    void refreshAdminItemsFilteredFirstPage(currentAdminItemsCloudFilters())
  }

  function updateCategoryReferences(oldName: string, newName: string | null): void {
    const replace = (value: string | null | undefined) => value === oldName ? newName : value
    const home = currentHomeDishCloudFilters()
    const admin = currentAdminItemsCloudFilters()
    if (home.categoryName === oldName) {
      setSelectedCategory(newName)
      updateHomeDishCloudFilters({ categoryName: newName })
    }
    if (admin.categoryName === oldName) {
      setAdminItemsSelectedCategory(newName)
      updateAdminItemsCloudFilters({ categoryName: newName })
    }
    setEditDishCategory((current: string | null) => replace(current))
    setFavoritesSelectedCategory((current: string | null) => replace(current))

    if (newName != null) {
      const change = (items: DemoDish[]) => items.map(item =>
        item.category === oldName ? { ...item, category: newName } : item)
      mergeDishEntities(dishes.filter(item => item.category === oldName).map(item => ({ ...item, category: newName })))
      setDishes(current => change(current))
      persistDishesLocally(storeId, change(loadDishesFromStorage(storeId)))
    }
  }

  function applyRefreshedCategories(refreshed: CloudCategory[], previousCategories: CloudCategory[], reconcile: boolean): void {
    setCategories(refreshed)
    saveManualCategoriesToStorage(storeId, cloudCategoriesToManualCategoryNames(refreshed))
    if (reconcile) {
      let changed = false
      for (const previous of previousCategories) {
        const current = refreshed.find(item => item.id === previous.id)
        if (current?.name !== previous.name) {
          updateCategoryReferences(previous.name, current?.name ?? null)
          changed = true
        }
      }
      if (changed) refreshCatalogViewsAfterCategoryChange()
    }
  }

  async function reloadMerchantCategories(reconcile = true): Promise<boolean> {
    const revision = categoryWriteRuntimeRef.current.revision
    try {
      const refreshed = await repository.fetchCategories(storeId, true)
      if (revision !== categoryWriteRuntimeRef.current.revision) return false
      categoryWriteRuntimeRef.current.orderUncertain = false
      applyRefreshedCategories(refreshed, categories, reconcile)
      return true
    } catch {
      showSnackbar('Unable to refresh categories. Pull to refresh and try again.')
      return false
    }
  }

  async function refreshCategoriesSilently(revision: number, previousCategories: CloudCategory[]): Promise<void> {
    try {
      const refreshed = await repository.fetchCategories(storeId, true)
      const runtime = categoryWriteRuntimeRef.current
      if (runtime.revision !== revision || runtime.busy) return
      runtime.orderUncertain = false
      applyRefreshedCategories(refreshed, previousCategories, true)
    } catch {
      // Keep the confirmed local order when a background refresh fails.
    }
  }

  function categoryWriteAvailable(): boolean {
    if (!categoryWriteRuntimeRef.current.busy) return true
    showSnackbar('A category change is saving. Please try again shortly.')
    return false
  }

  async function runCategoryMutation(
    action: 'create' | 'rename' | 'delete', oldName: string | null, name: string | null
  ): Promise<boolean> {
    if (!isWriteAllowed) { showSnackbar('Store is read-only.'); return false }
    if (!categoryWriteAvailable() || guardOfflineWriteOperation()) return false
    const category = oldName == null ? null : categories.find(item => item.name === oldName)
    if (action !== 'create' && (!category || category.id.startsWith('local-category-'))) {
      showSnackbar('Refresh categories from cloud before making changes.')
      return false
    }
    if (action !== 'delete' && !name?.trim()) return false
    categoryWriteRuntimeRef.current.busy = true
    const revision = ++categoryWriteRuntimeRef.current.revision
    setCategorySubmittingAction(action === 'create' ? 'add' : action)
    try {
      const session = await ensureValidMerchantSessionLoadedForCloud()
      if (!session) {
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return false
      }
      setStoreMerchantSessionFromAuthSession(session)
      bindMerchantSessionToRepository(repository)
      const result = await repository.mutateCategory({
        storeId, action, categoryId: category?.id, expectedName: oldName, name: name?.trim() || null
      })
      if (!result.ok || !result.category) {
        if (result.reason === 'in_use' && oldName) {
          setAdminCannotDeleteCategory(oldName)
          setAdminPendingDeleteCategory(null)
        } else {
          showSnackbar(result.errorMessage || 'Category change failed.')
        }
        if (result.reason === 'stale' || result.reason === 'uncertain') {
          await reloadMerchantCategories()
        }
        return false
      }

      const saved = result.category
      const next = action === 'delete'
        ? categories.filter(item => item.id !== saved.id)
        : [...categories.filter(item => item.id !== saved.id), saved]
          .sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER))
      setCategories(next)
      saveManualCategoriesToStorage(storeId, cloudCategoriesToManualCategoryNames(next))
      if (oldName && action === 'rename') updateCategoryReferences(oldName, saved.name)
      if (oldName && action === 'delete') {
        updateCategoryReferences(oldName, null)
        setAdminPendingDeleteCategory(null)
      }
      setStatusMessage(null)
      setLastSyncAt(nowMillis())
      refreshCatalogViewsAfterCategoryChange()
      // Refresh after releasing the write lock.
      void refreshCategoriesSilently(revision, next)
      return true
    } catch {
      showSnackbar('Unable to confirm the category change. Refresh before retrying.')
      await reloadMerchantCategories()
      return false
    } finally {
      categoryWriteRuntimeRef.current.busy = false
      setCategorySubmittingAction(null)
    }
  }

  async function removeCategory(nameInput: string): Promise<boolean> {
    return runCategoryMutation('delete', nameInput.trim(), null)
  }

  async function addCategory(nameInput: string): Promise<boolean> {
    return runCategoryMutation('create', null, nameInput.trim())
  }

  function requestDeleteCategory(nameInput: string): void {
    const name = nameInput.trim()
    if (!name) return
    setAdminPendingDeleteCategory({ name, id: null })
    setAdminCannotDeleteCategory(null)
  }

  async function confirmDeleteCategory(): Promise<void> {
    const name = adminPendingDeleteCategory?.name.trim()
    if (!name) {
      setAdminPendingDeleteCategory(null)
      return
    }
    await removeCategory(name)
  }

  async function renameCategory(oldName: string, newName: string): Promise<boolean> {
    const from = oldName.trim()
    const to = newName.trim()
    if (!from || !to || from === to) return false
    return runCategoryMutation('rename', from, to)
  }

  async function reorderCategories(order: string[]): Promise<boolean> {
    if (!isWriteAllowed) { showSnackbar('Store is read-only.'); return false }
    if (!categoryWriteAvailable() || guardOfflineWriteOperation()) return false
    if (categoryWriteRuntimeRef.current.orderUncertain) {
      showSnackbar('Refresh categories to verify the previous order before sorting again.')
      return false
    }
    const byName = new Map(categories.map(category => [category.name, category]))
    if (order.length !== categories.length || new Set(order).size !== order.length ||
      order.some(name => !byName.has(name))) return false
    if (order.every((name, index) => name === categories[index].name)) return true
    if (categories.some(category => category.id.startsWith('local-category-'))) {
      showSnackbar('Refresh categories from cloud before reordering.')
      return false
    }
    const expectedIds = categories.map(category => category.id)
    const ordered = order.map((name, index) => ({ ...byName.get(name)!, sortOrder: index + 1 }))
    const orderedIds = ordered.map(category => category.id)
    const runtime = categoryWriteRuntimeRef.current
    runtime.busy = true
    const revision = ++runtime.revision
    setCategorySubmittingAction('reorder')

    async function verifyOrder(): Promise<boolean> {
      try {
        const refreshed = await repository.fetchCategories(storeId, true)
        const confirmed = refreshed.length === orderedIds.length &&
          refreshed.every((category, index) => category.id === orderedIds[index])
        runtime.orderUncertain = false
        applyRefreshedCategories(refreshed, categories, true)
        if (!confirmed) showSnackbar('Category order was not saved. The current cloud order is shown.')
        return confirmed
      } catch {
        // The write may have succeeded. Preserve the proposed order until it can be verified.
        runtime.orderUncertain = true
        setCategories(ordered)
        showSnackbar('Unable to confirm category order. Pull to refresh before sorting again.')
        return false
      }
    }

    try {
      const session = await ensureValidMerchantSessionLoadedForCloud()
      if (!session) {
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return false
      }
      setStoreMerchantSessionFromAuthSession(session)
      bindMerchantSessionToRepository(repository)
      let result: Awaited<ReturnType<typeof repository.reorderCategories>>
      try {
        result = await repository.reorderCategories({ storeId, expectedIds, orderedIds })
      } catch {
        return await verifyOrder()
      }
      if (!result.ok) {
        if (result.errorCode === 0 || (result.errorCode != null && result.errorCode >= 500)) {
          return await verifyOrder()
        }
        showSnackbar(result.errorMessage || 'Update category order failed.')
        void refreshCategoriesSilently(revision, categories)
        return false
      }
      setCategories(ordered)
      saveManualCategoriesToStorage(storeId, cloudCategoriesToManualCategoryNames(ordered))
      void refreshCategoriesSilently(revision, ordered)
      return true
    } catch {
      showSnackbar('Unable to start category order saving. Please try again.')
      return false
    } finally {
      runtime.busy = false
      setCategorySubmittingAction(null)
    }
  }

  function catalogImageReferences(dish: DemoDish | null | undefined): Set<string> {
    if (!dish) return new Set()
    const variants = dish.imageVariants
    return new Set([
      ...resolveDishImages(dish), ...imageVariantUrls(variants)
    ].filter((url): url is string => Boolean(url)))
  }

  async function cleanupDetachedCatalogImages(previous: DemoDish, next?: DemoDish): Promise<void> {
    const retained = catalogImageReferences(next)
    await Promise.allSettled(Array.from(catalogImageReferences(previous))
      .filter(url => !retained.has(url))
      .map(url => repository.deleteDishImageByUrl(storeId, url)))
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
    const existing = editDishId ? editDishSourceRef.current : null
    let selectedCategory = categories.find(item => item.name === editDishCategory)
    if (!selectedCategory || selectedCategory.id.startsWith('local-category-')) {
      try {
        const currentCategories = await repository.fetchCategories(storeId, true)
        selectedCategory = currentCategories.find(item => item.name === editDishCategory)
      } catch {
        setEditValidationError('Unable to verify the current category. Please retry.')
        return
      }
    }
    if (!selectedCategory || selectedCategory.id.startsWith('local-category-') || (editDishId && !existing)) {
      setEditValidationError('Refresh the item and select a current category before saving.')
      return
    }
    const draftDish = buildDishFromEditForm(existing)
    const backTarget = previousScreen && previousScreen !== 'Edit'
      ? previousScreen
      : 'Admin'
    let uploadedDraftDish: DemoDish | null = null
    let canQueueCloudFailure = false
    let saveAttempted = false
    let retainedUploadUrls = new Set<string>()
    const newlyUploadedUrls = new Set<string>()

    async function cleanUnpublishedUploads(keep: Set<string> = new Set()): Promise<void> {
      await Promise.allSettled(Array.from(newlyUploadedUrls)
        .filter(url => !keep.has(url))
        .map(url => repository.deleteDishImageByUrl(storeId, url)))
    }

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
        if (isLocalImageUri(rawUrl)) {
          const variants = uploadedImage.variants
          for (const url of [uploadedImage.url, variants?.originalUrl, variants?.largeUrl, variants?.mediumUrl, variants?.thumbUrl, variants?.blurDataUrl]) {
            if (url) newlyUploadedUrls.add(url)
          }
        }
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
        imageVariants: mergeImageVariantMap(uploadedImages, existing?.imageVariants),
        updatedAt: Math.max(nowMillis(), (existing?.updatedAt ?? 0) + 1),
        syncState: 'Pending',
        dirty: true
      }

      uploadedDraftDish = nextDish

      const publishedUrls = new Set([
        ...nextDish.imageUrls, ...imageVariantUrls(nextDish.imageVariants)
      ].filter((url): url is string => Boolean(url)))

      retainedUploadUrls = publishedUrls
      saveAttempted = true
      let ok = await repository.upsertDishFromDemo(storeId, nextDish, {
        expectedUpdatedAt: existing ? existing.updatedAt ?? 0 : null,
        categoryId: selectedCategory.id,
        nameChanged: !existing || nextDish.name !== existing.name,
        descriptionChanged: !existing || nextDish.description !== (existing.description || '')
      })

      if (!ok) {
        const detail = repository.lastUpsertBody || 'Cloud save failed.'
        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error(detail),
          operation: () => repository.upsertDishFromDemo(storeId, nextDish, {
            expectedUpdatedAt: existing ? existing.updatedAt ?? 0 : null,
            categoryId: selectedCategory.id,
            nameChanged: !existing || nextDish.name !== existing.name,
            descriptionChanged: !existing || nextDish.description !== (existing.description || '')
          }),
          isSuccess: (value: any) => value
        })

        if (retry.status === 'handled_without_retry') {
          if (repository.lastUpsertCode != null && repository.lastUpsertCode >= 400 &&
            repository.lastUpsertCode < 500 && repository.lastUpsertCode !== 408) await cleanUnpublishedUploads()
          setIsSavingEditDish(false)
          setIsBlockingEditDish(false)
          setSyncOverviewState(SyncOverviewStates.Failed)
          return
        }

        if (retry.status === 'retried_success') {
          ok = true
        } else {
          const code = repository.lastUpsertCode
          canQueueCloudFailure = false
          throw new Error('Cloud save failed.')
        }
      }

      await cleanUnpublishedUploads(publishedUrls)
      if (existing) await cleanupDetachedCatalogImages(existing, nextDish)

      const selected: DemoDish = {
        ...nextDish,
        syncState: 'Synced' as SyncState,
        dirty: false
      }

      const finalDishes = sortedDishesForStorage([
        selected,
        ...dishes.filter((item: any) => item.id !== selected.id)
      ])

      catalogReadCacheRef.current.clear()
      persistDishesLocally(storeId, finalDishes)
      mergeDishEntities(finalDishes)
      setDishes(finalDishes)

      homeFilterMetadataRef.current = null
      const homeSeq = invalidateHomeFilterRequests()
      if (selected.isHidden) {
        setHomeDishIds((current: any) => removeDishIdFromList(current, selected.id))
      }
      void refreshHomeDishesFilteredFirstPage(currentHomeDishCloudFilters(), homeSeq)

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
          setScreenBack('Detail')
        } else {
          setSelectedDishId(null)
          setScreenBack(backTarget)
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
      const conflict = repository.lastUpsertCode === 409 ||
        /40001|another device|Category changed|no longer exists/i.test(repository.lastUpsertBody || '')
      const failureMessage = conflict
        ? 'Item or category changed on another device. Refresh and review your changes.'
        : isImageGuardFailure ? rawMessage
          : isImageUploadFailure ? 'Image upload failed. Please try again.'
            : 'Cloud save failed. Refresh to verify before retrying.'
      // A transport failure can occur after commit. Keep uploaded files until the result is known.
      if (!saveAttempted) await cleanUnpublishedUploads()
      else if (repository.lastUpsertCode != null && repository.lastUpsertCode >= 400 &&
        repository.lastUpsertCode < 500 && repository.lastUpsertCode !== 408) await cleanUnpublishedUploads()
      setStatusMessage(null)
      setSyncOverviewState(SyncOverviewStates.Failed)
      setSyncErrorMessage(failureMessage)
      setLastRetryOp(null)
      if (isImageGuardFailure) setEditImageUploadError(failureMessage)
      else setEditValidationError(failureMessage)
      setIsSavingEditDish(false)
      setIsBlockingEditDish(false)
      showSnackbar(failureMessage)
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

    if (!isWriteAllowed || guardOfflineWriteOperation()) {
      if (!isWriteAllowed) showSnackbar('Store is read-only.')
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

      const ok = await repository.deleteDishById(storeId, dish.id, dish.updatedAt ?? 0)
      if (!ok) throw new Error('Cloud delete failed. Refresh and review the item.')

      preserveFavoriteSnapshotsBeforeDishDelete([dish])
      await cleanupDetachedCatalogImages(dish)

      const finalDishes = dishes.filter((item: any) => item.id !== dish.id)

      removeDishEntityById(dish.id)
      setAdminItemIds((current: any) => removeDishIdFromList(current, dish.id))
      setHomeDishIds((current: any) => removeDishIdFromList(current, dish.id))
      setDishes(finalDishes)
      invalidateCatalogReadsAfterDelete()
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
      setLastRetryOp(null)
      showSnackbar('Delete failed. Refresh and review the item before retrying.')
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

  function invalidateCatalogReadsAfterDelete(): void {
    catalogReadCacheRef.current.clear()
    homeLoadMoreRequestRef.current = null
    setHomePagination(current => ({ ...current, isLoadingMore: false }))
    setAdminItemsPagination(current => ({ ...current, isLoadingMore: false }))
    ctx.setAdminItemsLoading(false)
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

    if (!isWriteAllowed || guardOfflineWriteOperation()) {
      if (!isWriteAllowed) showSnackbar('Store is read-only.')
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
        try {
          const ok = await repository.deleteDishById(storeId, dish.id, dish.updatedAt ?? 0)
          if (!ok) {
            allOk = false
            continue
          }
          deleted.push(dish)
          await cleanupDetachedCatalogImages(dish)
        } catch {
          // Continue reconciling items whose deletion was already confirmed.
          allOk = false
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
      invalidateCatalogReadsAfterDelete()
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
      if (!allOk) showSnackbar('Some items could not be deleted. Refresh and review before retrying.')
    } catch {
      setStatusMessage('Cloud delete failed.')
      setSyncOverviewState(SyncOverviewStates.Failed)
      setSyncErrorMessage('Cloud delete failed.')
      setLastRetryOp(null)
      showSnackbar('Delete failed. Refresh and review before retrying.')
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
    bookingDepositRequired?: boolean
    depositDraft?: ServiceDepositDraft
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
    if (patch.bookingDepositRequired !== undefined) setEditDishBookingDepositRequired(patch.bookingDepositRequired)
    if (patch.depositDraft !== undefined) setEditDepositDraft(patch.depositDraft)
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
      bookingDepositRequired: patch.bookingDepositRequired ?? editDishBookingDepositRequired,
      depositDraft: patch.depositDraft ?? editDepositDraft,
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

    // Existing cloud images stay intact until a save is confirmed.
    // Other items and historical chat shares may still reference them.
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

  function toggleFavorite(dishIdInput: string): void {
    const dishId = dishIdInput.trim()
    if (!dishId) return

    const current = loadFavoritesFromStorage(storeId)
    const isRemoving = isFavorite(current.favoriteIds, dishId)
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

    const next = removeFavorites(loadFavoritesFromStorage(storeId), selected)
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
    setAdminItemsFilterDepositOnly(false)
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
    setHomePagination(current => ({ ...current, hasMore: false, isLoadingMore: false }))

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

    refreshAdminItemsForChangedFilters(updateAdminItemsCloudFilters({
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

      onRefresh: () => refresh(),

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
      onToggleBookingDeposit: value => updateEditDraft({ bookingDepositRequired: value }),
      onDepositModeChange: (mode: ServiceDepositMode) => updateEditDraft({ depositDraft: { mode, storedValue: null, input: null } }),
      onDepositInputChange: input => updateEditDraft({ depositDraft: { ...editDepositDraft, input } }),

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
      onClearItemsSearchQuery: () => onAdminItemsSearchQueryChange(''),
      onItemsFilterRecommendedChange: onAdminItemsFilterRecommendedChange,
      onItemsFilterHiddenOnlyChange: onAdminItemsFilterHiddenOnlyChange,
      onItemsFilterDiscountOnlyChange: onAdminItemsFilterDiscountOnlyChange,
      onApplyItemsFilters: onAdminItemsApplyFilters,
      onPriceMinDraftChange: onAdminItemsPriceMinDraftChange,
      onPriceMaxDraftChange: onAdminItemsPriceMaxDraftChange,
      onApplyPriceRange: onAdminItemsApplyPriceRange,
      onClearPriceRange: onAdminItemsClearPriceRange,
      onSelectCategory: onAdminItemsCategorySelected,
      onAddCategory: value => addCategory(value),
      onDeleteCategory: value => {
        void requestDeleteCategory(value)
      },
      onReorderCategories: order => reorderCategories(order),
      onRenameCategory: (oldName, newName) => renameCategory(oldName, newName),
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
    fetchHomeDishesFilteredPage,
    currentAdminItemsCloudFilters,
    refreshHomeFilterMetadata,
    refreshHomeDishesFilteredFirstPage,
    refreshAdminItemsFilteredFirstPage,
    refreshAdminCategoriesData,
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
    reorderCategories,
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
