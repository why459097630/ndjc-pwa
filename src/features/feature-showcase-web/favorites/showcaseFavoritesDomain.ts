import {
  getDishPrice,
  getDishTitle,
  normalizeStringList,
  type DemoDish,
  type ShowcaseFavoriteSnapshot,
  type ShowcaseFavoritesData
} from '../showcaseModels'
import { createRemoteOnlyShowcaseImageVariants, selectDishImageUrl } from '../showcaseImageVariants'
import type { ShowcaseFavoriteCard, ShowcaseFavoritesUiState } from '@/contracts/showcase-ui/catalog'
import {
  formatUsd,
  getCatalogEntityById,
  hasDiscount,
  removeDishIdFromList
} from '../catalog/showcaseCatalogDomain'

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
        imageUrl: snapshot.imageUrl ?? null,
        ...(snapshot.imageVariants !== undefined ? { imageVariants: snapshot.imageVariants } : {}),
        ...(snapshot.createdAt !== undefined ? { createdAt: snapshot.createdAt } : {})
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
      createdAt: Number(stored.createdAt || favoriteAddedAt[id] || 0),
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
    if (sortMode === 'NameAsc' || sortMode === 'NameDesc') {
      const direction = sortMode === 'NameAsc' ? 1 : -1
      return direction * left.title.localeCompare(right.title, 'en') || left.dishId.localeCompare(right.dishId, 'en')
    }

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