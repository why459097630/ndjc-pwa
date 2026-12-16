'use client'

import {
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
import type { ShowcaseUiState } from '../showcaseUiState'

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

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteIdsFromStorage(storeId))

  const [favoriteAddedAt, setFavoriteAddedAt] = useState<Record<string, number>>(() => loadFavoriteAddedAtFromStorage(storeId))

  const [favoriteSnapshots, setFavoriteSnapshots] = useState<Record<string, ShowcaseFavoriteSnapshot>>(() => loadFavoriteSnapshotsFromStorage(storeId))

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

  const homeSearchRequestSeqRef = useRef(0)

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
    adminItemsFilterHiddenOnly,
    adminItemsFilterRecommended,
    adminItemsSearchQuery,
    adminItemsSelectedCategory,
    adminItemsSortMode
  ])

  const adminItemsRefreshInFlightRef = useRef(false)

  const adminCategoriesRefreshInFlightRef = useRef(false)

  function mergeDishEntities(itemsInput: DemoDish[]): void {
    const items = itemsInput.filter(item => String(item.id || '').trim())

    if (!items.length) return

    setDishEntitiesById(current => mergeCatalogEntitiesById(current, items))
  }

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
    setAdminItemsFilterDiscountOnly,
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
    homeSearchRequestSeqRef,
    adminItemsSearchDebounceTimerRef,
    adminItemsSearchRequestSeqRef,
    homeDishCloudFiltersRef,
    adminItemsCloudFiltersRef,
    adminItemsRefreshInFlightRef,
    adminCategoriesRefreshInFlightRef,
    mergeDishEntities,
    getDishEntityById,
    persistFavoritesState,
    refreshFavoritesList,
    preserveFavoriteSnapshotsBeforeDishDelete
  }
}