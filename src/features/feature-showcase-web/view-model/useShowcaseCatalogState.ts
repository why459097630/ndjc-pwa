'use client'

import { ShowcaseReadCache } from './showcaseReadCache'
import type { ShowcasePagedRead } from './showcasePagedRead'

import { type ShowcaseHomeUiState, type ShowcaseHomeDish, type ShowcaseStoreProfile, type ShowcaseDetailUiState, type ShowcaseFavoritesUiState, type ShowcaseFavoriteCard, type ShowcaseEditDishUiState } from '../showcaseUiContract'
import { pageStateForUi, formatUsd } from './showcaseViewModelUtils'
import { getDishTitle } from '../showcaseModels'
import { selectImageVariantUrl } from '../showcaseImageVariants'
import { variantsForImageUrl } from '../showcaseImageVariantMap'
import { type ShowcaseCatalogItem } from '@/contracts/showcase-ui/catalog'
import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react"
import {
  deriveCategories as deriveCategoriesFromModels,
  initialDishes,
  loadDishesFromStorage,
  loadFavoriteAddedAtFromStorage,
  loadFavoriteIdsFromStorage,
  loadFavoriteSnapshotsFromStorage,
  loadFavoritesFromStorage,
  isFavoritesStorageKey,
  loadManualCategoriesFromStorage,
  saveFavoritesToStorage,
  type DemoDish,
  type ShowcaseFavoriteSnapshot
} from "../showcaseModels"
import {
  type CloudCategory,
  type CloudDishFilterRow
} from "../showcaseCloudRepository"
import {
  SHOWCASE_PAGE_SIZE
} from "../showcaseCloudConfig"
import {
  AdminEntryMode,
  ShowcaseHomeSortMode
} from "../showcaseUiContract"
import {
  type PendingDeleteCategoryDialog,
  type ShowcasePaginationRuntimeState,
  type DishCloudQueryFilters,
  manualCategoryNamesToCloudCategories
} from "../view-model/showcaseViewModelUtils"
import {
  getCatalogEntityById,
  mergeCatalogEntitiesById,
  sortedDishesForStorage as sortCatalogDishesForStorage,
  sortedHomeDishesForDisplay as sortCatalogHomeDishesForDisplay
} from "../catalog/showcaseCatalogDomain"
import {
  favoriteSnapshotsBeforeDishDelete,
  normalizeFavoritesData,
  refreshFavoriteSnapshots
} from "../favorites/showcaseFavoritesDomain"
import type { ShowcaseUiState } from '../ui-wiring/showcaseUiState'

export function useShowcaseCatalogState(storeId: string, previewMode: boolean | undefined, defaultUiState: ShowcaseUiState) {
  const [dishes, setDishes] = useState<DemoDish[]>(() => {
    if (previewMode === false) {
      return []
    }

    const localDishes = loadDishesFromStorage(storeId)

    if (localDishes.length) {
      return localDishes
    }

    return initialDishes
  })

  const [dishEntitiesById, setDishEntitiesById] = useState<Record<string, DemoDish>>(() => {
    const localDishes = previewMode === false
      ? []
      : loadDishesFromStorage(storeId)
    const sourceItems = localDishes.length ? localDishes : initialDishes
    const entities: Record<string, DemoDish> = {}

    sourceItems.forEach(item => {
      const id = String(item.id || '').trim()
      if (id) {
        entities[id] = item
      }
    })

    return entities
  })

  const [homeDishIds, setHomeDishIds] = useState<string[]>(() => {
    const localDishes = previewMode === false
      ? []
      : loadDishesFromStorage(storeId)
    const sourceItems = localDishes.length ? localDishes : initialDishes

    return sortCatalogHomeDishesForDisplay(sourceItems.filter(item => !item.isHidden))
      .map(item => String(item.id || '').trim())
      .filter(Boolean)
  })

  const [adminItemIds, setAdminItemIds] = useState<string[]>(() => {
    const localDishes = previewMode === false
      ? []
      : loadDishesFromStorage(storeId)
    const sourceItems = localDishes.length ? localDishes : initialDishes

    return sortCatalogDishesForStorage(sourceItems)
      .map(item => String(item.id || '').trim())
      .filter(Boolean)
  })

  const [categories, setCategories] = useState<CloudCategory[]>(() => {
    const localDishes = previewMode === false
      ? []
      : loadDishesFromStorage(storeId)
    const localManualCategories = previewMode === false
      ? []
      : loadManualCategoriesFromStorage(storeId)
    const sourceItems = localDishes.length ? localDishes : initialDishes
    const categoryNames = deriveCategoriesFromModels(sourceItems, localManualCategories)

    return manualCategoryNamesToCloudCategories(categoryNames)
  })

  const [homeDishFilterRows, setHomeDishFilterRows] = useState<CloudDishFilterRow[]>([])
  const [homeFilterMetadataResolved, setHomeFilterMetadataResolved] = useState(false)

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteIdsFromStorage(storeId))

  const [favoriteAddedAt, setFavoriteAddedAt] = useState<Record<string, number>>(() => loadFavoriteAddedAtFromStorage(storeId))

  const [favoriteSnapshots, setFavoriteSnapshots] = useState<Record<string, ShowcaseFavoriteSnapshot>>(() => loadFavoriteSnapshotsFromStorage(storeId))

  useEffect(() => {
    const syncFavorites = () => {
      const stored = loadFavoritesFromStorage(storeId)
      setFavoriteIds(stored.favoriteIds)
      setFavoriteAddedAt(stored.favoriteAddedAt)
      setFavoriteSnapshots(stored.favoriteSnapshots)
    }
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea === window.localStorage && isFavoritesStorageKey(event.key)) syncFavorites()
    }
    syncFavorites()
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [storeId])

  const [selectedDishId, setSelectedDishId] = useState<string | null>(null)

  const [selectedCategory, setSelectedCategory] = useState<string | null>(defaultUiState.selectedCategory)

  const [adminItemsSelectedCategory, setAdminItemsSelectedCategory] = useState<string | null>(null)

  const [selectedTags, setSelectedTags] = useState<string[]>(defaultUiState.selectedTags)

  const [searchQuery, setSearchQuery] = useState(defaultUiState.searchQuery)

  const [sortMode, setSortMode] = useState<ShowcaseHomeSortMode>(defaultUiState.sortMode)

  const [filterRecommendedOnly, setFilterRecommendedOnly] = useState(defaultUiState.filterRecommendedOnly)

  const [filterOnSaleOnly, setFilterOnSaleOnly] = useState(defaultUiState.filterOnSaleOnly)

  const [homeShowSortMenu, setHomeShowSortMenu] = useState(defaultUiState.homeShowSortMenu)

  const [homeShowFilterMenu, setHomeShowFilterMenu] = useState(defaultUiState.homeShowFilterMenu)

  const [homeShowPriceMenu, setHomeShowPriceMenu] = useState(defaultUiState.homeShowPriceMenu)

  const [homePriceMinDraft, setHomePriceMinDraft] = useState(defaultUiState.homePriceMinDraft)

  const [homePriceMaxDraft, setHomePriceMaxDraft] = useState(defaultUiState.homePriceMaxDraft)

  const [homeAppliedMinPrice, setHomeAppliedMinPrice] = useState<number | null>(defaultUiState.homeAppliedMinPrice)

  const [homeAppliedMaxPrice, setHomeAppliedMaxPrice] = useState<number | null>(defaultUiState.homeAppliedMaxPrice)

  const [adminItemsSortMode, setAdminItemsSortMode] = useState<ShowcaseHomeSortMode>(defaultUiState.adminItemsSortMode)

  const [adminItemsSearchQuery, setAdminItemsSearchQuery] = useState(defaultUiState.adminItemsSearchQuery)

  const [adminItemsFilterRecommended, setAdminItemsFilterRecommended] = useState(defaultUiState.adminItemsFilterRecommended)

  const [adminItemsFilterHiddenOnly, setAdminItemsFilterHiddenOnly] = useState(defaultUiState.adminItemsFilterHiddenOnly)

  const [adminItemsFilterDiscountOnly, setAdminItemsFilterDiscountOnly] = useState(defaultUiState.adminItemsFilterDiscountOnly)
  const [adminItemsFilterDepositOnly, setAdminItemsFilterDepositOnly] = useState(defaultUiState.adminItemsFilterDepositOnly)

  const [adminItemsSortAscending, setAdminItemsSortAscending] = useState(defaultUiState.adminItemsSortAscending)

  const [adminItemsPriceMinDraft, setAdminItemsPriceMinDraft] = useState(defaultUiState.adminItemsPriceMinDraft)

  const [adminItemsPriceMaxDraft, setAdminItemsPriceMaxDraft] = useState(defaultUiState.adminItemsPriceMaxDraft)

  const [adminItemsAppliedMinPrice, setAdminItemsAppliedMinPrice] = useState<number | null>(defaultUiState.adminItemsAppliedMinPrice)

  const [adminItemsAppliedMaxPrice, setAdminItemsAppliedMaxPrice] = useState<number | null>(defaultUiState.adminItemsAppliedMaxPrice)

  const [adminSelectedDishIds, setAdminSelectedDishIds] = useState<string[]>(defaultUiState.adminSelectedDishIds)

  const [pendingDeleteDishId, setPendingDeleteDishId] = useState<string | null>(defaultUiState.pendingDeleteDishId)

  const [adminEntryMode, setAdminEntryMode] = useState<AdminEntryMode>(defaultUiState.adminEntryMode)

  const [adminPendingDeleteCategory, setAdminPendingDeleteCategory] = useState<PendingDeleteCategoryDialog>(null)

  const [adminCannotDeleteCategory, setAdminCannotDeleteCategory] = useState<string | null>(defaultUiState.adminCannotDeleteCategory)

  const [categorySubmittingAction, setCategorySubmittingAction] = useState<'add' | 'rename' | 'delete' | 'reorder' | null>(null)

  const [editDishId, setEditDishId] = useState<string | null>(null)

  const [editDishName, setEditDishName] = useState('')

  const [editDishDescription, setEditDishDescription] = useState('')

  const [editDishCategory, setEditDishCategory] = useState<string | null>(null)

  const [editDishOriginalPrice, setEditDishOriginalPrice] = useState('')

  const [editDishDiscountPrice, setEditDishDiscountPrice] = useState('')

  const [editDishBookingDuration, setEditDishBookingDuration] = useState('')
  const [editDishBookingDepositRequired, setEditDishBookingDepositRequired] = useState(false)

  const [editDishRecommended, setEditDishRecommended] = useState(false)

  const [editDishHidden, setEditDishHidden] = useState(false)

  const [editDishImageUrls, setEditDishImageUrls] = useState<string[]>([])

  const itemEditorImageDraftDirtyRef = useRef(false)

  const [isSavingEditDish, setIsSavingEditDish] = useState(defaultUiState.isSavingEditDish)

  const [isBlockingEditDish, setIsBlockingEditDish] = useState(defaultUiState.isBlockingEditDish)

  const [editValidationError, setEditValidationError] = useState<string | null>(defaultUiState.editValidationError)

  const [editImageUploadError, setEditImageUploadError] = useState<string | null>(null)

  const [favoritesQuery, setFavoritesQuery] = useState(defaultUiState.favoritesQuery)

  const [favoritesSelectedIds, setFavoritesSelectedIds] = useState<string[]>(defaultUiState.favoritesSelectedIds)

  const [favoritesSortMode, setFavoritesSortMode] = useState<ShowcaseHomeSortMode>(defaultUiState.favoritesSortMode)

  const [favoritesFilterRecommendedOnly, setFavoritesFilterRecommendedOnly] = useState(defaultUiState.favoritesFilterRecommendedOnly)

  const [favoritesFilterOnSaleOnly, setFavoritesFilterOnSaleOnly] = useState(defaultUiState.favoritesFilterOnSaleOnly)

  const [favoritesPriceMinDraft, setFavoritesPriceMinDraft] = useState(defaultUiState.favoritesPriceMinDraft)

  const [favoritesPriceMaxDraft, setFavoritesPriceMaxDraft] = useState(defaultUiState.favoritesPriceMaxDraft)

  const [favoritesAppliedMinPrice, setFavoritesAppliedMinPrice] = useState<number | null>(defaultUiState.favoritesAppliedMinPrice)

  const [favoritesAppliedMaxPrice, setFavoritesAppliedMaxPrice] = useState<number | null>(defaultUiState.favoritesAppliedMaxPrice)

  const [favoritesShowSortMenu, setFavoritesShowSortMenu] = useState(defaultUiState.favoritesShowSortMenu)

  const [favoritesShowFilterMenu, setFavoritesShowFilterMenu] = useState(defaultUiState.favoritesShowFilterMenu)

  const [favoritesShowPriceMenu, setFavoritesShowPriceMenu] = useState(defaultUiState.favoritesShowPriceMenu)

  const [favoritesSelectedCategory, setFavoritesSelectedCategory] = useState<string | null>(defaultUiState.favoritesSelectedCategory)

  const [homePagination, setHomePagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: SHOWCASE_PAGE_SIZE.homeDishes,
    hasMore: true,
    isLoadingMore: false
  })

  const [adminItemsPagination, setAdminItemsPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: SHOWCASE_PAGE_SIZE.adminItems,
    hasMore: true,
    isLoadingMore: false
  })

  const homeSearchDebounceTimerRef = useRef<number | null>(null)

  const catalogReadCacheRef = useRef(new ShowcaseReadCache<ShowcasePagedRead<DemoDish>>())
  const homeSearchRequestSeqRef = useRef(0)

  const [homeCatalogResolved, setHomeCatalogResolved] = useState(false)
  const homeFilterMetadataRef = useRef<{
    storeId: string
    fetchedAt: number
    pending: Promise<CloudDishFilterRow[]> | null
  } | null>(null)
  const homeLoadMoreRequestRef = useRef<number | null>(null)

  const adminItemsSearchDebounceTimerRef = useRef<number | null>(null)

  const adminItemsSearchRequestSeqRef = useRef(0)

  const homeDishCloudFiltersRef = useRef<DishCloudQueryFilters>({
    categoryName: selectedCategory,
    searchQuery,
    selectedTags,
    recommendedOnly: filterRecommendedOnly,
    onSaleOnly: filterOnSaleOnly,
    minPrice: homeAppliedMinPrice,
    maxPrice: homeAppliedMaxPrice,
    includeHidden: false,
    hiddenOnly: false,
    sortMode
  })

  const adminItemsCloudFiltersRef = useRef<DishCloudQueryFilters>({
    categoryName: adminItemsSelectedCategory,
    searchQuery: adminItemsSearchQuery,
    selectedTags: [],
    recommendedOnly: adminItemsFilterRecommended,
    onSaleOnly: adminItemsFilterDiscountOnly,
    depositOnly: adminItemsFilterDepositOnly,
    minPrice: adminItemsAppliedMinPrice,
    maxPrice: adminItemsAppliedMaxPrice,
    includeHidden: true,
    hiddenOnly: adminItemsFilterHiddenOnly,
    sortMode: adminItemsSortMode
  })

  useEffect(() => {
    homeDishCloudFiltersRef.current = {
      categoryName: selectedCategory,
      searchQuery,
      selectedTags,
      recommendedOnly: filterRecommendedOnly,
      onSaleOnly: filterOnSaleOnly,
      minPrice: homeAppliedMinPrice,
      maxPrice: homeAppliedMaxPrice,
      includeHidden: false,
      hiddenOnly: false,
      sortMode
    }
  }, [
    filterOnSaleOnly,
    filterRecommendedOnly,
    homeAppliedMaxPrice,
    homeAppliedMinPrice,
    searchQuery,
    selectedCategory,
    selectedTags,
    sortMode
  ])

  useEffect(() => {
    adminItemsCloudFiltersRef.current = {
      categoryName: adminItemsSelectedCategory,
      searchQuery: adminItemsSearchQuery,
      selectedTags: [],
      recommendedOnly: adminItemsFilterRecommended,
      onSaleOnly: adminItemsFilterDiscountOnly,
      depositOnly: adminItemsFilterDepositOnly,
      minPrice: adminItemsAppliedMinPrice,
      maxPrice: adminItemsAppliedMaxPrice,
      includeHidden: true,
      hiddenOnly: adminItemsFilterHiddenOnly,
      sortMode: adminItemsSortMode
    }
  }, [
    adminItemsAppliedMaxPrice,
    adminItemsAppliedMinPrice,
    adminItemsFilterDiscountOnly,
    adminItemsFilterDepositOnly,
    adminItemsFilterHiddenOnly,
    adminItemsFilterRecommended,
    adminItemsSearchQuery,
    adminItemsSelectedCategory,
    adminItemsSortMode
  ])

  const adminItemsRefreshInFlightRef = useRef(false)

  const adminCategoriesRefreshInFlightRef = useRef(false)
  const categoryWriteRuntimeRef = useRef({ busy: false, revision: 0, orderUncertain: false })

  const mergeDishEntities = useCallback((itemsInput: DemoDish[]): void => {
    const items = itemsInput.filter(item => String(item.id || '').trim())

    if (!items.length) return

    setDishEntitiesById(current => mergeCatalogEntitiesById(current, items))
  }, [])

  function getDishEntityById(dishIdInput: string | null | undefined): DemoDish | null {
    return getCatalogEntityById(dishEntitiesById, dishIdInput)
  }

  function persistFavoritesState(
    nextIds: string[],
    nextAddedAt: Record<string, number>,
    nextSnapshots: Record<string, ShowcaseFavoriteSnapshot>
  ): void {
    const next = normalizeFavoritesData(nextIds, nextAddedAt, nextSnapshots)

    setFavoriteIds(next.favoriteIds)
    setFavoriteAddedAt(next.favoriteAddedAt)
    setFavoriteSnapshots(next.favoriteSnapshots)

    saveFavoritesToStorage(storeId, next)
  }

  function refreshFavoritesList(sourceDishes: DemoDish[] = dishes): void {
    const stored = loadFavoritesFromStorage(storeId)
    const nextSnapshots = refreshFavoriteSnapshots(stored, sourceDishes)

    persistFavoritesState(stored.favoriteIds, stored.favoriteAddedAt, nextSnapshots)
  }

  function preserveFavoriteSnapshotsBeforeDishDelete(deletingDishesInput: DemoDish[]): void {
    const deletingDishes = deletingDishesInput.filter(Boolean)

    if (!deletingDishes.length) {
      return
    }

    const stored = loadFavoritesFromStorage(storeId)
    const nextSnapshots = favoriteSnapshotsBeforeDishDelete(stored, deletingDishes)

    if (nextSnapshots) {
      persistFavoritesState(stored.favoriteIds, stored.favoriteAddedAt, nextSnapshots)
    }
  }

  return {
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
    setFavoriteIds,
    favoriteAddedAt,
    setFavoriteAddedAt,
    favoriteSnapshots,
    setFavoriteSnapshots,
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
    setAdminEntryMode,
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
    adminItemsRefreshInFlightRef,
    adminCategoriesRefreshInFlightRef,
    categoryWriteRuntimeRef,
    mergeDishEntities,
    getDishEntityById,
    persistFavoritesState,
    refreshFavoritesList,
    preserveFavoriteSnapshotsBeforeDishDelete
  }
}
type ShowcaseHomeUiInput = {
  effectiveHomeDishesForUi: ShowcaseHomeDish[]
  selectedCategory: string | null
  homeVisibleCategories: string[]
  isLoading: boolean
  isCloudLoading: boolean
  statusMessage: string | null
  snackbarMessage: string | null
  storeProfileForUi: ShowcaseStoreProfile
  searchQuery: string
  sortMode: ShowcaseHomeSortMode
  filterRecommendedOnly: boolean
  filterOnSaleOnly: boolean
  homePriceMinDraft: string
  homePriceMaxDraft: string
  homeAppliedMinPrice: number | null
  homeAppliedMaxPrice: number | null
  allTags: string[]
  selectedTags: string[]
  homeShowSortMenu: boolean
  homeShowFilterMenu: boolean
  homeShowPriceMenu: boolean
  bottomBarState: { showAppointments: boolean; showChatDot: boolean; showBookingsDot: boolean; showAnnouncementsDot: boolean; }
  homePagination: ShowcasePaginationRuntimeState
}

export function buildShowcaseHomeUiState(input: ShowcaseHomeUiInput): ShowcaseHomeUiState {
  const {
    effectiveHomeDishesForUi,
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
  } = input

  return {
    dishes: effectiveHomeDishesForUi,
    selectedCategory,
    manualCategories: homeVisibleCategories,
    isLoading: isLoading || isCloudLoading,
    statusMessage,
    snackbarMessage,

    storeProfile: storeProfileForUi,

    searchQuery,
    sortMode,
    filterRecommendedOnly,
    filterOnSaleOnly,

    priceMinDraft: homePriceMinDraft,
    priceMaxDraft: homePriceMaxDraft,
    appliedMinPrice: homeAppliedMinPrice,
    appliedMaxPrice: homeAppliedMaxPrice,

    allTags,
    selectedTags,

    showSortMenu: homeShowSortMenu,
    showFilterMenu: homeShowFilterMenu,
    showPriceMenu: homeShowPriceMenu,

    showAppointments: bottomBarState.showAppointments,
    showChatDot: bottomBarState.showChatDot,
    showBookingsDot: bottomBarState.showBookingsDot,
    showAnnouncementsDot: bottomBarState.showAnnouncementsDot,

    pagination: pageStateForUi(homePagination)
  }
}

type ShowcaseDetailUiInput = {
  unavailable: boolean
  statusMessage: string | null
  bottomBarState: { showAppointments: boolean; showChatDot: boolean; showBookingsDot: boolean; showAnnouncementsDot: boolean; }
  selectedDish: ShowcaseCatalogItem | null
  favoriteIds: string[]
  selectedDishOriginalPrice: number
  selectedDishHasDiscount: boolean
  selectedDishDiscount: number
  selectedDishImages: string[]
  safeDetailImageIndex: number
  detailImageIndex: number
  appointmentsEnabled: boolean
}

export function buildShowcaseDetailUiState(input: ShowcaseDetailUiInput): ShowcaseDetailUiState {
  const {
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
    unavailable,
    statusMessage,
  } = input

  return {
    bottomBar: bottomBarState,
    statusMessage,

    dishId: selectedDish?.id || '',
    isFavorite: selectedDish ? favoriteIds.includes(selectedDish.id) : false,
    title: selectedDish ? getDishTitle(selectedDish) : 'Item not found',
    subtitle: selectedDish?.description?.trim() || null,
    price: formatUsd(selectedDishOriginalPrice),
    discountPrice: selectedDishHasDiscount ? formatUsd(selectedDishDiscount) : null,
    description: selectedDish?.description || '',
    category: selectedDish?.category?.trim() || null,
    isRecommended: Boolean(selectedDish?.isRecommended),
    isUnavailable: Boolean(selectedDish?.isSoldOut || unavailable),
    imagePreviewUrl: selectedDishImages[safeDetailImageIndex] || null,
    imageUrls: selectedDishImages,
    imageDisplayUrls: selectedDishImages.map(url =>
      selectImageVariantUrl(variantsForImageUrl(url, selectedDish?.imageVariants), 'detail') || url),
    imageVariants: selectedDish?.imageVariants ?? null,
    currentImageIndex: detailImageIndex,
    safeImageIndex: safeDetailImageIndex,
    tags: selectedDish?.tags || [],
    externalLink: selectedDish?.externalLink?.trim() || null,
    canBookAppointment: Boolean(selectedDish && appointmentsEnabled && !selectedDish.isSoldOut && !unavailable)
  }
}

type ShowcaseFavoritesUiInput = {
  bottomBarState: { showAppointments: boolean; showChatDot: boolean; showBookingsDot: boolean; showAnnouncementsDot: boolean; }
  favoritesQuery: string
  favoriteCards: ShowcaseFavoriteCard[]
  favoritesSelectedIds: string[]
  favoriteIds: string[]
  favoritesSortMode: ShowcaseHomeSortMode
  favoritesFilterRecommendedOnly: boolean
  favoritesFilterOnSaleOnly: boolean
  favoritesPriceMinDraft: string
  favoritesPriceMaxDraft: string
  favoritesAppliedMinPrice: number | null
  favoritesAppliedMaxPrice: number | null
  favoritesShowSortMenu: boolean
  favoritesShowFilterMenu: boolean
  favoritesShowPriceMenu: boolean
  validFavoriteCategory: string | null
  favoriteCategories: string[]
  statusMessage: string | null
  snackbarMessage: string | null
}

export function buildShowcaseFavoritesUiState(input: ShowcaseFavoritesUiInput): ShowcaseFavoritesUiState {
  const {
    bottomBarState,
    favoritesQuery,
    favoriteCards,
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
  } = input

  return {
    bottomBar: bottomBarState,

    query: favoritesQuery,
    items: favoriteCards,

    selectedIds: favoritesSelectedIds.filter(id => favoriteIds.includes(id)),

    sortMode: favoritesSortMode,
    filterRecommendedOnly: favoritesFilterRecommendedOnly,
    filterOnSaleOnly: favoritesFilterOnSaleOnly,

    priceMinDraft: favoritesPriceMinDraft,
    priceMaxDraft: favoritesPriceMaxDraft,
    appliedMinPrice: favoritesAppliedMinPrice,
    appliedMaxPrice: favoritesAppliedMaxPrice,

    showSortMenu: favoritesShowSortMenu,
    showFilterMenu: favoritesShowFilterMenu,
    showPriceMenu: favoritesShowPriceMenu,

    selectedCategory: validFavoriteCategory,
    categories: favoriteCategories,
    manualCategories: favoriteCategories,

    statusMessage: statusMessage || snackbarMessage
  }
}

type ShowcaseEditDishUiInput = {
  editValidationError: string | null
  editDishName: string
  editDishOriginalPrice: string
  editDishDescription: string
  editDishCategory: string | null
  editDishImageUrls: string[]
  editDishId: string | null
  manualCategories: string[]
  editDishDiscountPrice: string
  editDishBookingDuration: string
  editDishBookingDepositRequired: boolean
  canEnableBookingDeposit: boolean
  editDishRecommended: boolean
  editDishHidden: boolean
  getDishEntityById: (dishIdInput: string | null | undefined) => DemoDish | null
  isSavingEditDish: boolean
  isBlockingEditDish: boolean
  statusMessage: string | null
  selectedDishDiscountInvalid: boolean
  selectedDishDiscountGEPrice: boolean
  editImageUploadError: string | null
  editDishCanSave: boolean
  hasUnsavedEditDraft: () => boolean
  editDishPendingExitTarget: "back" | "home" | null
}

export function buildShowcaseEditDishUiState(input: ShowcaseEditDishUiInput): Omit<ShowcaseEditDishUiState,
  'depositMode' | 'depositInput' | 'depositCurrency' | 'depositDefaultText' | 'depositPreviewText' | 'depositInvalid'> {
  const {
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
    canEnableBookingDeposit,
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
  } = input

  const editDishRequiredErrorMessages = new Set([
    'Please enter Name.',
    'Please enter Price.',
    'Please enter Description.',
    'Please enter Category.',
    'Please add at least 1 image.'
  ])

  const editDishShowsRequiredFieldErrors = Boolean(
    editValidationError &&
    editDishRequiredErrorMessages.has(editValidationError)
  )

  const editDishNameRequiredError = editDishShowsRequiredFieldErrors &&
    editDishName.trim().length === 0

  const editDishPriceRequiredError = editDishShowsRequiredFieldErrors &&
    editDishOriginalPrice.trim().length === 0

  const editDishDescriptionRequiredError = editDishShowsRequiredFieldErrors &&
    editDishDescription.trim().length === 0

  const editDishCategoryRequiredError = editDishShowsRequiredFieldErrors &&
    String(editDishCategory || '').trim().length === 0

  const editDishImagesRequiredError = editDishShowsRequiredFieldErrors &&
    editDishImageUrls.length === 0

  const editDishInlinePriceErrorText = editValidationError === 'Please enter Price.'
    ? 'Price is required.'
    : editValidationError === 'Please enter a valid Price.'
      ? 'Enter a valid price.'
      : null

  const editDishDiscountValidationErrorMessages = new Set([
    'Invalid discount price.',
    'Discount price must be > 0.',
    'Discount price must be lower than price.'
  ])

  const editDishDiscountValidationError = Boolean(
    editValidationError &&
    editDishDiscountValidationErrorMessages.has(editValidationError)
  )

  const editDishBookingDurationError = editValidationError === 'Enter a whole service duration from 1 to 1440 minutes.'

  const editDishShowErrorDialog = Boolean(
    editValidationError &&
    !editDishShowsRequiredFieldErrors &&
    !editDishInlinePriceErrorText &&
    !editDishDiscountValidationError &&
    !editDishBookingDurationError
  )

  return {
    id: editDishId || 'new',
    name: editDishName,
    description: editDishDescription,
    category: editDishCategory,
    availableCategories: manualCategories,
    originalPrice: editDishOriginalPrice,
    discountPrice: editDishDiscountPrice,
    bookingDepositRequired: editDishBookingDepositRequired,
    canEnableBookingDeposit,
    bookingDuration: editDishBookingDuration,
    bookingDurationError: editDishBookingDurationError,
    isRecommended: editDishRecommended,
    isHidden: editDishHidden,
    imageUrls: editDishImageUrls,
    imageVariants: editDishId ? getDishEntityById(editDishId)?.imageVariants ?? null : null,
    isSaving: isSavingEditDish,
    isBlocking: isBlockingEditDish,
    statusMessage,
    isNew: !editDishId,
    errorMessage: editValidationError,
    isDiscountInvalidNumber: selectedDishDiscountInvalid,
    isDiscountGEPrice: selectedDishDiscountGEPrice,
    priceErrorText: editDishInlinePriceErrorText,
    discountErrorText: editValidationError === 'Invalid discount price.'
      ? 'Discount price must be a valid number.'
      : editValidationError === 'Discount price must be > 0.'
        ? 'Discount price must be greater than 0.'
        : editValidationError === 'Discount price must be lower than price.'
          ? 'Discount price must be lower than price.'
          : selectedDishDiscountInvalid
            ? 'Discount price must be a valid number.'
            : selectedDishDiscountGEPrice
              ? 'Discount price must be lower than original price.'
              : null,
    discountValidationError: editDishDiscountValidationError,
    nameRequiredError: editDishNameRequiredError,
    priceRequiredError: editDishPriceRequiredError,
    descriptionRequiredError: editDishDescriptionRequiredError,
    categoryRequiredError: editDishCategoryRequiredError,
    imagesRequiredError: editDishImagesRequiredError,
    imageUploadErrorMessage: editImageUploadError,
    showErrorDialog: editDishShowErrorDialog,
    canSave: editDishCanSave,
    canAddImageSlot: editDishImageUrls.length < 9,
    maxImages: 9,
    hasUnsavedChanges: hasUnsavedEditDraft(),
    pendingExitTarget: editDishPendingExitTarget
  }
}
