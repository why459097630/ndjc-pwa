import type { ShowcaseCatalogCardDisplay, ShowcaseHomeDish } from '@/contracts/showcase-ui/catalog'
import { selectDishImageUrl, selectShowcaseImageBlurDataUrl } from '../showcaseImageVariants'
import {
  getDishPrice,
  getDishTitle,
  hasUnsyncedDishChanges,
  type DemoDish,
  type ShowcaseHomeSortMode
} from '../showcaseModels'

export type DishCloudQueryFilters = {
  categoryName?: string | null
  searchQuery?: string | null
  selectedTags?: string[]
  recommendedOnly?: boolean
  onSaleOnly?: boolean
  depositOnly?: boolean
  minPrice?: number | null
  maxPrice?: number | null
  hiddenOnly?: boolean
  includeHidden?: boolean
  sortMode?: ShowcaseHomeSortMode
}

export function normalizeSortMode(value: string | null | undefined): ShowcaseHomeSortMode {
  if (value === 'PriceAsc') return 'PriceAsc'
  if (value === 'PriceDesc') return 'PriceDesc'
  if (value === 'NameAsc' || value === 'NameDesc') return value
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

  if (sortMode === 'NameAsc' || sortMode === 'NameDesc') {
    const direction = sortMode === 'NameAsc' ? 1 : -1
    next.sort((a, b) => direction * getDishTitle(a).localeCompare(getDishTitle(b), 'en') || a.id.localeCompare(b.id, 'en'))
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
  const input = valueInput.trim()
  if (!input) return null
  const value = Number(input)

  return Number.isFinite(value) && value >= 0 ? value : null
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

    if (filters.depositOnly && !item.bookingDepositRequired) return false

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
  return applyLocalDishCloudFilters(items.filter(item => !hasUnsyncedDishChanges(item)), {
    ...filters,
    includeHidden: false,
    hiddenOnly: false,
    depositOnly: false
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
    const shouldKeepLocal = hasUnsyncedDishChanges(item)

    if (shouldKeepLocal) {
      map.set(item.id, item)
      return
    }

    if (!map.has(item.id)) {
      map.set(item.id, item)
    }
  })

  return Array.from(map.values()).sort((left, right) => {
    const leftPending = hasUnsyncedDishChanges(left)
    const rightPending = hasUnsyncedDishChanges(right)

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
export function dishImage(dish: DemoDish | null | undefined): string | null {
  return selectDishImageUrl(dish, 'detail')
}

export function titleForDish(dish: DemoDish): string {
  return getDishTitle(dish) || 'Untitled item'
}

export function categoryForDish(dish: DemoDish): string {
  return String(dish.category || '').trim()
}

export function buildCatalogCardDisplay(dish: DemoDish): ShowcaseCatalogCardDisplay {
  return {
    title: titleForDish(dish),
    category: categoryForDish(dish),
    imageUrl: dishImage(dish),
    imageBlurDataUrl: selectShowcaseImageBlurDataUrl(dish.imageVariants),
    price: getDishPrice(dish),
    originalPrice: hasDiscount(dish) ? dish.originalPrice : null
  }
}

export function buildHomeCardDisplay(dish: ShowcaseHomeDish): ShowcaseCatalogCardDisplay {
  const originalPrice = Number(dish.originalPrice)
  const safeOriginalPrice = Number.isFinite(originalPrice) ? originalPrice : 0
  const discountPrice = dish.discountPrice
  const hasSale = typeof discountPrice === 'number' && discountPrice > 0 && discountPrice < safeOriginalPrice

  return {
    title: dish.title,
    category: String(dish.category || '').trim(),
    imageUrl: selectDishImageUrl(dish, 'home'),
    imageBlurDataUrl: selectShowcaseImageBlurDataUrl(dish.imageVariants),
    price: hasSale ? discountPrice : safeOriginalPrice,
    originalPrice: hasSale ? safeOriginalPrice : null
  }
}
