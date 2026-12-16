import {
  getDishPrice,
  getDishTitle,
  normalizeStringList,
  type DemoDish,
  type ShowcaseFavoriteSnapshot,
  type ShowcaseFavoritesData,
  type ShowcaseHomeSortMode
} from '../showcaseModels'
import { createRemoteOnlyShowcaseImageVariants, selectDishImageUrl } from '../showcaseImageVariants'
import type { ShowcaseFavoriteCard, ShowcaseFavoritesUiState } from '@/contracts/showcase-ui/catalog'

export type DishCloudQueryFilters = {
  categoryName?: string | null
  searchQuery?: string | null
  selectedTags?: string[]
  recommendedOnly?: boolean
  onSaleOnly?: boolean
  minPrice?: number | null
  maxPrice?: number | null
  hiddenOnly?: boolean
  includeHidden?: boolean
  sortMode?: ShowcaseHomeSortMode
}

export function normalizeSortMode(value: string | null | undefined): ShowcaseHomeSortMode {
  if (value === 'PriceAsc') return 'PriceAsc'
  if (value === 'PriceDesc') return 'PriceDesc'
  return 'Default'
}

export function sortDishes(items: DemoDish[], sortMode: ShowcaseHomeSortMode): DemoDish[] {
  const next = [...items]

  if (sortMode === 'Default') {
    return next
  }

  if (sortMode === 'PriceAsc') {
    next.sort((a, b) => getDishPrice(a) - getDishPrice(b))
  }

  if (sortMode === 'PriceDesc') {
    next.sort((a, b) => getDishPrice(b) - getDishPrice(a))
  }

  return next
}

export function formatUsd(value: number | null | undefined): string {
  const price = Number(value || 0)
  if (!Number.isFinite(price) || price <= 0) return '$0'
  return `$${Number.isInteger(price) ? String(price) : price.toFixed(2).replace(/\.?0+$/, '')}`
}

export type ShowcaseDishPriceTextSnapshot = {
  priceText: string
  originalPriceText: string | null
  discountPriceText: string | null
}

export function buildDishPriceTextSnapshot(dish: DemoDish): ShowcaseDishPriceTextSnapshot {
  const originalPrice = Number(dish.originalPrice)
  const discountPrice = Number(dish.discountPrice)
  const hasValidOriginal = Number.isFinite(originalPrice) && originalPrice > 0
  const hasValidDiscount = Number.isFinite(discountPrice) && discountPrice > 0 && hasValidOriginal && discountPrice < originalPrice

  const originalPriceText = hasValidOriginal ? formatUsd(originalPrice) : formatUsd(getDishPrice(dish))
  const discountPriceText = hasValidDiscount ? formatUsd(discountPrice) : null

  return {
    priceText: discountPriceText || originalPriceText,
    originalPriceText,
    discountPriceText
  }
}

export function hasDiscount(dish: DemoDish): boolean {
  const originalPrice = Number(dish.originalPrice)
  const discountPrice = Number(dish.discountPrice)

  return Number.isFinite(originalPrice) &&
    Number.isFinite(discountPrice) &&
    originalPrice > 0 &&
    discountPrice > 0 &&
    discountPrice < originalPrice
}

export function parseHomePriceDraft(valueInput: string): number | null {
  const value = Number.parseInt(valueInput.trim(), 10)

  return Number.isFinite(value) ? value : null
}

export function sortedDishesByDefaultDisplayOrder(items: DemoDish[]): DemoDish[] {
  return items.slice().sort((left, right) => {
    const leftCreatedAt = Number(left.createdAt ?? left.updatedAt ?? 0)
    const rightCreatedAt = Number(right.createdAt ?? right.updatedAt ?? 0)
    const createdDiff = leftCreatedAt - rightCreatedAt

    if (createdDiff !== 0) return createdDiff

    return String(left.id || '').localeCompare(String(right.id || ''))
  })
}

export function sortedDishesForStorage(items: DemoDish[]): DemoDish[] {
  return sortedDishesByDefaultDisplayOrder(items)
}

export function sortedHomeDishesForDisplay(items: DemoDish[]): DemoDish[] {
  return sortedDishesByDefaultDisplayOrder(items)
}

function normalizeLocalDishFilterText(value: unknown): string {
  return String(value || '').trim().toLowerCase()
}

function applyLocalDishCloudFilters(
  items: DemoDish[],
  filters: DishCloudQueryFilters,
  defaultSort: (items: DemoDish[]) => DemoDish[]
): DemoDish[] {
  const categoryName = normalizeLocalDishFilterText(filters.categoryName)
  const searchQueryText = normalizeLocalDishFilterText(filters.searchQuery)
  const selectedTagKeys = (filters.selectedTags || [])
    .map(tag => normalizeLocalDishFilterText(tag))
    .filter(Boolean)
  const minPrice = filters.minPrice
  const maxPrice = filters.maxPrice

  const filteredItems = items.filter(item => {
    if (filters.hiddenOnly) {
      if (!item.isHidden) return false
    } else if (!filters.includeHidden && item.isHidden) {
      return false
    }

    if (categoryName && normalizeLocalDishFilterText(item.category) !== categoryName) {
      return false
    }

    if (filters.recommendedOnly && !item.isRecommended) {
      return false
    }

    if (filters.onSaleOnly && !hasDiscount(item)) {
      return false
    }

    const price = getDishPrice(item)

    if (minPrice != null && price < minPrice) {
      return false
    }

    if (maxPrice != null && price > maxPrice) {
      return false
    }

    if (selectedTagKeys.length) {
      const itemTagKeys = (item.tags || []).map(tag => normalizeLocalDishFilterText(tag))

      if (!selectedTagKeys.every(tag => itemTagKeys.includes(tag))) {
        return false
      }
    }

    if (searchQueryText) {
      const searchableText = [
        getDishTitle(item),
        item.name,
        item.title,
        item.description,
        item.category,
        ...(item.tags || [])
      ]
        .map(part => normalizeLocalDishFilterText(part))
        .filter(Boolean)
        .join(' ')

      if (!searchableText.includes(searchQueryText)) {
        return false
      }
    }

    return true
  })

  if (filters.sortMode && filters.sortMode !== 'Default') {
    return sortDishes(filteredItems, filters.sortMode)
  }

  return defaultSort(filteredItems)
}

export function filterLocalHomeDishes(items: DemoDish[], filters: DishCloudQueryFilters): DemoDish[] {
  return applyLocalDishCloudFilters(items, {
    ...filters,
    includeHidden: false,
    hiddenOnly: false
  }, sortedHomeDishesForDisplay)
}

export function filterLocalAdminItems(items: DemoDish[], filters: DishCloudQueryFilters): DemoDish[] {
  return applyLocalDishCloudFilters(items, {
    ...filters,
    includeHidden: true
  }, sortedDishesForStorage)
}

export function dishIdsFromItems(itemsInput: DemoDish[]): string[] {
  return itemsInput
    .map(item => String(item.id || '').trim())
    .filter(Boolean)
}

export function mergeDishIds(currentIds: string[], itemsInput: DemoDish[]): string[] {
  const next = [...currentIds]
  const existing = new Set(next)

  itemsInput.forEach(item => {
    const id = String(item.id || '').trim()

    if (!id || existing.has(id)) return

    existing.add(id)
    next.push(id)
  })

  return next
}

export function removeDishIdFromList(
  currentIds: string[],
  dishIdInput: string | null | undefined
): string[] {
  const dishId = String(dishIdInput || '').trim()

  if (!dishId) return currentIds

  return currentIds.filter(id => id !== dishId)
}

export function mergeCatalogEntitiesById(
  current: Record<string, DemoDish>,
  itemsInput: DemoDish[]
): Record<string, DemoDish> {
  const items = itemsInput.filter(item => String(item.id || '').trim())

  if (!items.length) return current

  let changed = false
  const next = {
    ...current
  }

  items.forEach(item => {
    const id = String(item.id || '').trim()

    if (!id) return

    if (next[id] !== item) {
      next[id] = item
      changed = true
    }
  })

  return changed ? next : current
}

export function getCatalogEntityById(
  entities: Record<string, DemoDish>,
  dishIdInput: string | null | undefined
): DemoDish | null {
  const dishId = String(dishIdInput || '').trim()

  if (!dishId) return null

  return entities[dishId] || null
}

export function removeCatalogEntityById(
  current: Record<string, DemoDish>,
  dishIdInput: string | null | undefined
): Record<string, DemoDish> {
  const dishId = String(dishIdInput || '').trim()

  if (!dishId || !current[dishId]) return current

  const next = {
    ...current
  }

  delete next[dishId]

  return next
}

export function isCatalogItemInAdminManagementContext(
  dishIdInput: string | null | undefined,
  adminItemIds: string[],
  dishes: DemoDish[]
): boolean {
  const dishId = String(dishIdInput || '').trim()

  if (!dishId) return false

  if (adminItemIds.includes(dishId)) return true

  return dishes.some(item => item.id === dishId)
}

export function getAdminEditableCatalogItemById(
  dishIdInput: string | null | undefined,
  adminItemIds: string[],
  dishes: DemoDish[],
  entities: Record<string, DemoDish>
): DemoDish | null {
  const dishId = String(dishIdInput || '').trim()

  if (!dishId) return null

  if (!isCatalogItemInAdminManagementContext(dishId, adminItemIds, dishes)) return null

  return getCatalogEntityById(entities, dishId) || null
}

export function catalogItemsFromIds(
  idsInput: string[],
  entities: Record<string, DemoDish>
): DemoDish[] {
  const ids = idsInput
    .map(id => String(id || '').trim())
    .filter(Boolean)

  if (!ids.length) return []

  return ids
    .map(id => getCatalogEntityById(entities, id))
    .filter((item): item is DemoDish => Boolean(item))
}

export function mergeCatalogItemsById(currentItems: DemoDish[], nextItems: DemoDish[]): DemoDish[] {
  const nextById = new Map<string, DemoDish>()

  currentItems.forEach(item => {
    const id = String(item.id || '').trim()

    if (!id) return

    nextById.set(id, item)
  })

  nextItems.forEach(item => {
    const id = String(item.id || '').trim()

    if (!id) return

    nextById.set(id, item)
  })

  return sortedDishesForStorage(Array.from(nextById.values()))
}

export function mergeRemoteAndLocal(remoteItems: DemoDish[], localItems: DemoDish[]): DemoDish[] {
  const map = new Map<string, DemoDish>()

  remoteItems.forEach(item => {
    map.set(item.id, {
      ...item,
      syncState: 'Synced',
      dirty: false
    })
  })

  localItems.forEach(item => {
    const shouldKeepLocal =
      item.dirty === true ||
      item.syncState === 'Pending' ||
      item.syncState === 'Failed'

    if (shouldKeepLocal) {
      map.set(item.id, item)
      return
    }

    if (!map.has(item.id)) {
      map.set(item.id, item)
    }
  })

  return Array.from(map.values()).sort((left, right) => {
    const leftPending = left.dirty === true || left.syncState === 'Pending' || left.syncState === 'Failed'
    const rightPending = right.dirty === true || right.syncState === 'Pending' || right.syncState === 'Failed'

    if (leftPending !== rightPending) {
      return leftPending ? -1 : 1
    }

    return (right.updatedAt || 0) - (left.updatedAt || 0)
  })
}

export function buildCatalogFirstPagePaginationState(itemsLength: number, pageSize: number): {
  nextOffset: number
  hasMore: boolean
  isLoadingMore: boolean
} {
  return {
    nextOffset: itemsLength,
    hasMore: itemsLength >= pageSize,
    isLoadingMore: false
  }
}

export function buildCatalogNextPagePaginationState(
  current: { nextOffset: number; hasMore: boolean; isLoadingMore: boolean },
  loadedItemsLength: number,
  pageSize: number
): { nextOffset: number; hasMore: boolean; isLoadingMore: boolean } {
  return {
    nextOffset: current.nextOffset + loadedItemsLength,
    hasMore: loadedItemsLength >= pageSize,
    isLoadingMore: false
  }
}

// Favorites

type FavoriteRow = Required<ShowcaseFavoriteSnapshot> & {
  priceValue: number
  isRecommended: boolean
  isOnSale: boolean
  itemAvailable: boolean
}

type FavoriteFilters = Pick<ShowcaseFavoritesUiState,
  'selectedCategory' | 'filterRecommendedOnly' | 'filterOnSaleOnly' |
  'query' | 'appliedMinPrice' | 'appliedMaxPrice' | 'sortMode'
>

export function normalizeFavoritesData(
  nextIds: string[],
  nextAddedAt: Record<string, number>,
  nextSnapshots: Record<string, ShowcaseFavoriteSnapshot>
): ShowcaseFavoritesData {
  const dedupedIds = normalizeStringList(nextIds)
  const allowedIds = new Set(dedupedIds)

  const normalizedAddedAt: Record<string, number> = {}
  Object.entries(nextAddedAt).forEach(([idInput, value]) => {
    const id = idInput.trim()
    const timestamp = Number(value || 0)

    if (id && allowedIds.has(id) && Number.isFinite(timestamp) && timestamp > 0) {
      normalizedAddedAt[id] = timestamp
    }
  })

  // Keep the original persisted field set, distinct from a live dish snapshot.
  const normalizedSnapshots: Record<string, ShowcaseFavoriteSnapshot> = {}
  Object.entries(nextSnapshots).forEach(([idInput, snapshot]) => {
    const id = idInput.trim()

    if (id && allowedIds.has(id)) {
      normalizedSnapshots[id] = {
        dishId: id,
        title: snapshot.title,
        category: snapshot.category ?? null,
        originalPriceText: snapshot.originalPriceText,
        discountPriceText: snapshot.discountPriceText ?? null,
        priceText: snapshot.priceText,
        imageUrl: snapshot.imageUrl ?? null
      }
    }
  })

  return {
    favoriteIds: dedupedIds,
    favoriteAddedAt: normalizedAddedAt,
    favoriteSnapshots: normalizedSnapshots
  }
}

export function favoriteSnapshotFromDish(dish: DemoDish): ShowcaseFavoriteSnapshot {
  const discount = Number(dish.discountPrice)
  const hasValidDiscount = Number.isFinite(discount) && discount > 0
  const originalPriceText = formatUsd(dish.originalPrice)
  const discountPriceText = hasValidDiscount ? formatUsd(discount) : null

  return {
    dishId: dish.id,
    title: getDishTitle(dish).trim() || 'Saved item',
    category: dish.category?.trim() || null,
    originalPriceText,
    discountPriceText,
    priceText: discountPriceText || originalPriceText,
    imageUrl: selectDishImageUrl(dish, 'list'),
    imageVariants: dish.imageVariants ?? null,
    createdAt: Number(dish.createdAt ?? dish.updatedAt ?? 0)
  }
}

function favoritePriceValueFromText(valueInput: string | null | undefined): number {
  const normalized = String(valueInput || '')
    .replace(/[^0-9.-]/g, '')
    .trim()

  const value = Number(normalized)

  return Number.isFinite(value) ? value : 0
}

export function missingFavoriteIds(favoriteIds: string[], entities: Record<string, DemoDish>): string[] {
  return normalizeStringList(favoriteIds).filter(id => !entities[id])
}

export function isFavorite(favoriteIds: string[], dishIdInput: string): boolean {
  const dishId = dishIdInput.trim()
  return Boolean(dishId) && favoriteIds.includes(dishId)
}

export function addFavorite(
  current: ShowcaseFavoritesData,
  dishId: string,
  dish: DemoDish | null,
  addedAt: number
): ShowcaseFavoritesData {
  const favoriteSnapshots = { ...current.favoriteSnapshots }
  if (dish) {
    favoriteSnapshots[dishId] = favoriteSnapshotFromDish(dish)
  }

  return {
    favoriteIds: [...current.favoriteIds, dishId],
    favoriteAddedAt: { ...current.favoriteAddedAt, [dishId]: addedAt },
    favoriteSnapshots
  }
}

export function removeFavorites(current: ShowcaseFavoritesData, ids: string[]): ShowcaseFavoritesData {
  const deletingIds = new Set(ids)
  const favoriteAddedAt = { ...current.favoriteAddedAt }
  const favoriteSnapshots = { ...current.favoriteSnapshots }

  deletingIds.forEach(id => {
    delete favoriteAddedAt[id]
    delete favoriteSnapshots[id]
  })

  return {
    favoriteIds: current.favoriteIds.filter(id => !deletingIds.has(id)),
    favoriteAddedAt,
    favoriteSnapshots
  }
}

export function toggleFavoriteSelectionId(current: string[], dishId: string): string[] {
  return current.includes(dishId) ? removeDishIdFromList(current, dishId) : [...current, dishId]
}

export function refreshFavoriteSnapshots(
  stored: ShowcaseFavoritesData,
  sourceDishes: DemoDish[]
): Record<string, ShowcaseFavoriteSnapshot> {
  const dishById = new Map(sourceDishes.map(dish => [dish.id, dish]))
  const nextSnapshots = { ...stored.favoriteSnapshots }

  stored.favoriteIds.forEach(id => {
    const dish = dishById.get(id)
    if (dish) {
      nextSnapshots[id] = favoriteSnapshotFromDish(dish)
    }
  })

  return nextSnapshots
}

export function favoriteSnapshotsBeforeDishDelete(
  stored: ShowcaseFavoritesData,
  deletingDishes: DemoDish[]
): Record<string, ShowcaseFavoriteSnapshot> | null {
  const favoriteIdSet = new Set(stored.favoriteIds)
  const nextSnapshots = { ...stored.favoriteSnapshots }
  let changed = false

  deletingDishes.forEach(dish => {
    if (!favoriteIdSet.has(dish.id)) return

    nextSnapshots[dish.id] = favoriteSnapshotFromDish(dish)
    changed = true
  })

  return changed ? nextSnapshots : null
}

export function buildFavoriteRows(
  data: ShowcaseFavoritesData,
  entities: Record<string, DemoDish>
): FavoriteRow[] {
  const { favoriteIds, favoriteAddedAt, favoriteSnapshots } = data
  const rows: FavoriteRow[] = []

  favoriteIds.forEach(id => {
    const dish = getCatalogEntityById(entities, id)
    const stored = favoriteSnapshots[id] || null

    if (dish) {
      const snapshot = favoriteSnapshotFromDish(dish)
      rows.push({
        ...snapshot,
        dishId: id,
        imageVariants: snapshot.imageVariants ?? null,
        priceValue: getDishPrice(dish),
        createdAt: Number(stored?.createdAt ?? favoriteAddedAt[id] ?? dish.createdAt ?? dish.updatedAt ?? 0),
        isRecommended: Boolean(dish.isRecommended),
        isOnSale: hasDiscount(dish),
        itemAvailable: Boolean(!dish.isSoldOut && !dish.isHidden)
      })
      return
    }

    if (!stored) return

    rows.push({
      dishId: id,
      title: stored.title,
      category: stored.category,
      originalPriceText: stored.originalPriceText,
      discountPriceText: stored.discountPriceText,
      priceText: stored.priceText,
      imageUrl: stored.imageUrl,
      imageVariants: stored.imageVariants ?? createRemoteOnlyShowcaseImageVariants(stored.imageUrl),
      priceValue: favoritePriceValueFromText(
        stored.discountPriceText || stored.priceText || stored.originalPriceText
      ),
      createdAt: Number(stored.createdAt ?? favoriteAddedAt[id] ?? 0),
      isRecommended: false,
      isOnSale: Boolean(stored.discountPriceText),
      itemAvailable: true
    })
  })

  return rows
}

export function categoriesFromFavoriteRows(rows: FavoriteRow[]): string[] {
  return normalizeStringList(rows.map(item => item.category)).sort()
}

export function buildFavoriteCards(rows: FavoriteRow[], filters: FavoriteFilters): ShowcaseFavoriteCard[] {
  const { selectedCategory, filterRecommendedOnly, filterOnSaleOnly, appliedMinPrice, appliedMaxPrice, sortMode } = filters
  const query = filters.query.trim().toLowerCase()
  const next = rows.filter(item => {
    if (selectedCategory && item.category !== selectedCategory) return false
    if (filterRecommendedOnly && !(item.itemAvailable && item.isRecommended)) return false
    if (filterOnSaleOnly && !item.isOnSale) return false
    if (query && !item.title.toLowerCase().includes(query)) return false

    return (appliedMinPrice == null || item.priceValue >= appliedMinPrice) &&
      (appliedMaxPrice == null || item.priceValue <= appliedMaxPrice)
  })

  next.sort((left, right) => {
    if (sortMode === 'PriceAsc') return left.priceValue - right.priceValue
    if (sortMode === 'PriceDesc') return right.priceValue - left.priceValue

    const createdDiff = left.createdAt - right.createdAt
    if (createdDiff !== 0) return createdDiff

    return left.dishId.localeCompare(right.dishId)
  })

  return next.map(item => ({
    dishId: item.dishId,
    title: item.title,
    category: item.category,
    originalPriceText: item.originalPriceText,
    discountPriceText: item.discountPriceText,
    priceText: item.priceText,
    imageUrl: item.imageUrl,
    isRecommended: item.isRecommended,
    isHidden: false,
    itemAvailable: item.itemAvailable
  }))
}