import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addFavorite,
  buildFavoriteCards,
  buildFavoriteRows,
  categoriesFromFavoriteRows,
  favoriteSnapshotFromDish,
  favoriteSnapshotsBeforeDishDelete,
  isFavorite,
  missingFavoriteIds,
  normalizeFavoritesData,
  refreshFavoriteSnapshots,
  removeFavorites,
  toggleFavoriteSelectionId
} from '../../../src/features/feature-showcase-web/favorites/showcaseFavoritesDomain'
import {
  createDefaultDemoDish,
  createDefaultShowcaseImageVariants,
  loadFavoritesFromStorage,
  saveFavoritesToStorage,
  type DemoDish
} from '../../../src/features/feature-showcase-web/showcaseModels'

function makeDish(id: string, input: Partial<DemoDish> = {}): DemoDish {
  return createDefaultDemoDish({
    ...input,
    id,
    name: input.name ?? id
  })
}

const favoriteFilters: Parameters<typeof buildFavoriteCards>[1] = {
  selectedCategory: null,
  filterRecommendedOnly: false,
  filterOnSaleOnly: false,
  query: '',
  appliedMinPrice: null,
  appliedMaxPrice: null,
  sortMode: 'Default'
}

test('favorite snapshots keep the list image, display price, title and timestamp fallbacks', () => {
  const imageVariants = createDefaultShowcaseImageVariants({ mediumUrl: 'medium', thumbUrl: 'small' })
  const dish = makeDish('tea', {
    name: '  ', category: ' Tea ', originalPrice: 12.5, discountPrice: 10,
    imageVariants, imageUrls: ['original'], updatedAt: 42
  })
  assert.deepEqual(favoriteSnapshotFromDish({ ...dish, createdAt: null }), {
    dishId: 'tea', title: 'Saved item', category: 'Tea',
    originalPriceText: '$12.5', discountPriceText: '$10', priceText: '$10',
    imageUrl: 'medium', imageVariants, createdAt: 42
  })
  assert.equal(favoriteSnapshotFromDish(makeDish('none', { discountPrice: -1 })).discountPriceText, null)
})

test('favorite normalization limits timestamps and the original saved fields to retained IDs', () => {
  const snap = favoriteSnapshotFromDish(makeDish('old', { createdAt: 91 }))
  const result = normalizeFavoritesData(
    [' b ', 'a', 'b', ' ', 'c', 'd'],
    { ' b ': 5, a: -1, c: Infinity, d: 0, removed: 2 },
    { ' b ': snap, removed: snap }
  )

  assert.deepEqual(result, {
    favoriteIds: ['b', 'a', 'c', 'd'],
    favoriteAddedAt: { b: 5 },
    favoriteSnapshots: {
      b: {
        dishId: 'b', title: 'old', category: null, originalPriceText: '$0',
        discountPriceText: null, priceText: '$0', imageUrl: null, imageVariants: null, createdAt: 91
      }
    }
  })
  assert.equal(snap.createdAt, 91)
  assert.equal(snap.dishId, 'old')
})

test('adding and removing favorites updates all three collections without mutating inputs @FAV-03', () => {
  const empty = normalizeFavoritesData([], {}, {})
  const first = addFavorite(empty, 'a', makeDish('a'), 10)
  const both = addFavorite(first, 'b', null, 20)

  assert.deepEqual(empty, { favoriteIds: [], favoriteAddedAt: {}, favoriteSnapshots: {} })
  assert.equal(isFavorite(both.favoriteIds, ' a '), true)
  assert.equal(isFavorite(both.favoriteIds, ' '), false)
  assert.deepEqual(first.favoriteIds, ['a'])
  assert.deepEqual(both.favoriteIds, ['a', 'b'])
  assert.deepEqual(both.favoriteAddedAt, { a: 10, b: 20 })
  assert.deepEqual(Object.keys(both.favoriteSnapshots), ['a'])
  assert.deepEqual(removeFavorites(both, ['b']), first)
  assert.deepEqual(removeFavorites(both, ['a', 'a', 'b', 'absent']), empty)
  assert.equal(both.favoriteSnapshots.a.title, 'a')
  assert.equal(both.favoriteAddedAt.a, 10)
})

test('favorite selection and missing entity lookup preserve ID order', () => {
  const ids = ['b', 'a', 'b']
  assert.deepEqual(toggleFavoriteSelectionId(ids, 'b'), ['a'])
  assert.deepEqual(toggleFavoriteSelectionId(ids, 'c'), ['b', 'a', 'b', 'c'])
  assert.deepEqual(ids, ['b', 'a', 'b'])
  assert.deepEqual(missingFavoriteIds([' b ', 'a', 'b', '', 'c'], { a: makeDish('a') }), ['b', 'c'])
})

test('refresh and pre-delete snapshots preserve missing items and their own insertion order @FAV-04', () => {
  const old = favoriteSnapshotFromDish(makeDish('missing'))
  const stored = normalizeFavoritesData(['a', 'b', 'missing'], {}, { missing: old })
  const items = [makeDish('b'), makeDish('other'), makeDish('a'), makeDish('b', { title: 'last' })]
  const refreshed = refreshFavoriteSnapshots(stored, items)
  const preserved = favoriteSnapshotsBeforeDishDelete(stored, items)

  assert.deepEqual(Object.keys(refreshed), ['missing', 'a', 'b'])
  assert.equal(refreshed.b.title, 'last')
  assert.equal(refreshed.missing, stored.favoriteSnapshots.missing)
  assert.ok(preserved)
  assert.deepEqual(Object.keys(preserved), ['missing', 'b', 'a'])
  assert.deepEqual(preserved, refreshed)
  assert.equal(favoriteSnapshotsBeforeDishDelete(stored, [makeDish('other')]), null)
  assert.deepEqual(Object.keys(stored.favoriteSnapshots), ['missing'])
})

test('live favorite rows prefer current data while preserving zero and falling back to time added', () => {
  const live = makeDish('live', { title: 'Current', isHidden: true, isRecommended: true, createdAt: 99 })
  const sold = makeDish('sold', { isSoldOut: true, createdAt: 44, originalPrice: 9, discountPrice: 12 })
  const stored = favoriteSnapshotFromDish(makeDish('live', { title: 'Old', createdAt: 0 }))
  const rows = buildFavoriteRows({
    favoriteIds: ['live', 'sold', 'absent'],
    favoriteAddedAt: { live: 8, sold: 7 },
    favoriteSnapshots: { live: stored }
  }, { live, sold })

  assert.deepEqual(rows.map(row => [row.title, row.createdAt, row.itemAvailable]), [
    ['Current', 0, false], ['sold', 7, false]
  ])
  assert.equal(rows[1].priceValue, 12)
  assert.equal(rows[1].isOnSale, false)
  assert.deepEqual(buildFavoriteCards(rows, { ...favoriteFilters, filterRecommendedOnly: true }), [])
  assert.equal(buildFavoriteCards(rows, favoriteFilters)[0].isHidden, false)
})

test('unloaded favorites use snapshot prices, image fallback and the existing card shape', () => {
  const snap = favoriteSnapshotFromDish(makeDish('a', { originalPrice: 20, imageUrls: ['url'] }))
  const rows = buildFavoriteRows(normalizeFavoritesData(['a', 'b'], { a: 9 }, {
    a: { ...snap, discountPriceText: '$1,234.50' },
    b: { ...snap, priceText: 'invalid' }
  }), {})

  assert.equal(rows[0].imageVariants?.thumbUrl, 'url')
  assert.equal(rows[0].createdAt, 9)
  assert.deepEqual(rows.map(row => row.priceValue), [1234.5, 0])
  assert.deepEqual(buildFavoriteCards(rows, { ...favoriteFilters, filterOnSaleOnly: true }), [{
    dishId: 'a', title: 'a', category: null, originalPriceText: '$20',
    discountPriceText: '$1,234.50', priceText: '$20', imageUrl: 'url',
    isRecommended: false, isHidden: false, itemAvailable: true
  }])
})

test('favorite default order uses date then ID, while equal prices preserve input order', () => {
  const rows = buildFavoriteRows(normalizeFavoritesData(['b', 'a', 'c'], {}, {}), {
    b: makeDish('b', { createdAt: 2, originalPrice: 10 }),
    a: makeDish('a', { createdAt: 2, originalPrice: 10 }),
    c: makeDish('c', { createdAt: 1, originalPrice: 15, discountPrice: 8 })
  })
  const ids = (sortMode: typeof favoriteFilters.sortMode) =>
    buildFavoriteCards(rows, { ...favoriteFilters, sortMode }).map(item => item.dishId)

  assert.deepEqual(ids('Default'), ['c', 'a', 'b'])
  assert.deepEqual(ids('PriceAsc'), ['c', 'b', 'a'])
  assert.deepEqual(ids('PriceDesc'), ['b', 'a', 'c'])
  assert.deepEqual(rows.map(row => row.dishId), ['b', 'a', 'c'])
})

test('favorite filters combine category, availability, title, discount and inclusive price bounds', () => {
  const a = makeDish('a', {
    name: 'Apple Tea', category: ' Tea ', originalPrice: 15, discountPrice: 8, isRecommended: true
  })
  const rows = buildFavoriteRows(normalizeFavoritesData(['a', 'b', 'c', 'd'], {}, {}), {
    a,
    b: { ...a, id: 'b', category: 'Fruit' },
    c: { ...a, id: 'c', name: 'Other', description: 'Apple' },
    d: { ...a, id: 'd', discountPrice: 7 }
  })
  assert.deepEqual(categoriesFromFavoriteRows(rows), ['Fruit', 'Tea'])
  const cards = buildFavoriteCards(rows, {
    selectedCategory: 'Tea', filterRecommendedOnly: true, filterOnSaleOnly: true,
    query: ' APPLE ', appliedMinPrice: 8, appliedMaxPrice: 8, sortMode: 'Default'
  })
  assert.deepEqual(cards.map(card => card.dishId), ['a'])
})

test('favorite storage keeps all snapshots and isolates stores', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map<string, string>()
  const localStorage: Pick<Storage, 'getItem' | 'setItem'> = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) }
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } })

  try {
    const snap = favoriteSnapshotFromDish(makeDish('a', { createdAt: 35 }))
    saveFavoritesToStorage('shop', normalizeFavoritesData(['b', 'a'], { a: 4 }, { a: snap }))
    assert.deepEqual([...values.keys()], [
      'ndjc_showcase_models_favorite_ids',
      'ndjc_showcase_models_favorite_added_at',
      'ndjc_showcase_models_favorite_snapshots'
    ])
    const ids = Array.from({ length: 301 }, (_, index) => 'item-' + index)
    saveFavoritesToStorage('other', {
      favoriteIds: ids,
      favoriteAddedAt: {},
      favoriteSnapshots: Object.fromEntries(ids.map(id => [id, { ...snap, dishId: id }]))
    })
    const restored = loadFavoritesFromStorage(' shop ')
    assert.deepEqual(restored.favoriteIds, ['a', 'b'])
    assert.deepEqual(restored.favoriteAddedAt, { a: 4 })
    assert.equal(restored.favoriteSnapshots.a.createdAt, 35)
    assert.equal(restored.favoriteSnapshots.a.imageVariants, null)
    assert.deepEqual(Object.keys(loadFavoritesFromStorage('other').favoriteSnapshots), ids)
    assert.deepEqual(loadFavoritesFromStorage('empty'), normalizeFavoritesData([], {}, {}))
    assert.throws(() => loadFavoritesFromStorage(' '), /storeId is required/)
    values.set('ndjc_showcase_models_favorite_snapshots', 'broken JSON')
    assert.deepEqual(loadFavoritesFromStorage('shop').favoriteSnapshots, {})
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})

test('favorite name sorting uses visible titles and snapshots with stable ID ties', () => {
  const apple = makeDish('apple', { title: 'Apple', category: 'Care', originalPrice: 12 })
  const same = makeDish('same', { title: 'Apple', category: 'Care', originalPrice: 8 })
  const snapshot = favoriteSnapshotFromDish(makeDish('zebra', { title: 'Zebra', category: 'Hair', originalPrice: 20 }))
  const data = normalizeFavoritesData(['zebra', 'same', 'apple'], {}, { zebra: snapshot })
  const rows = buildFavoriteRows(data, { apple, same })
  const ids = (sortMode: typeof favoriteFilters.sortMode, selectedCategory: string | null = null) =>
    buildFavoriteCards(rows, { ...favoriteFilters, sortMode, selectedCategory }).map(item => item.dishId)

  assert.deepEqual(ids('NameAsc'), ['apple', 'same', 'zebra'])
  assert.deepEqual(ids('NameDesc'), ['zebra', 'apple', 'same'])
  assert.deepEqual(ids('NameDesc', 'Care'), ['apple', 'same'])
  assert.deepEqual(rows.map(row => row.dishId), ['zebra', 'same', 'apple'])
})
