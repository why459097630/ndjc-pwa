import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  addFavorite,
  buildCatalogFirstPagePaginationState,
  buildCatalogNextPagePaginationState,
  buildFavoriteCards,
  buildFavoriteRows,
  categoriesFromFavoriteRows,
  catalogItemsFromIds,
  dishIdsFromItems,
  favoriteSnapshotFromDish,
  favoriteSnapshotsBeforeDishDelete,
  filterLocalAdminItems,
  filterLocalHomeDishes,
  getAdminEditableCatalogItemById,
  getCatalogEntityById,
  hasDiscount,
  isCatalogItemInAdminManagementContext,
  isFavorite,
  mergeCatalogEntitiesById,
  mergeCatalogItemsById,
  mergeDishIds,
  mergeRemoteAndLocal,
  missingFavoriteIds,
  normalizeFavoritesData,
  normalizeSortMode,
  parseHomePriceDraft,
  refreshFavoriteSnapshots,
  removeCatalogEntityById,
  removeDishIdFromList,
  removeFavorites,
  sortDishes,
  sortedDishesByDefaultDisplayOrder,
  toggleFavoriteSelectionId
} from '../../../src/features/feature-showcase-web/catalog/showcaseCatalogDomain'
import {
  appointmentCloudCancelledByFilterFromUi,
  appointmentCloudCancelledByNotFilterFromUi,
  appointmentCloudStatusFilterFromUi,
  appointmentStatusPushTitle,
  appointmentsStatusFromCloud,
  appointmentsStatusToCloud,
  canCustomerCancelAppointmentStatus,
  createDefaultDemoDish,
  createDefaultShowcaseImageVariants,
  loadFavoritesFromStorage,
  saveFavoritesToStorage,
  type DemoDish
} from '../../../src/features/feature-showcase-web/showcaseModels'
import {
  appointmentDateRange,
  appointmentDatesForWindow,
  appointmentLocalDateKey,
  appointmentMinimumNoticeToMillis,
  appointmentMinutesToTime,
  appointmentTimeToMinutes,
  appointmentTimesForDate,
  nextClosedDaysAfterToggle,
  normalizeAppointmentAvailableHoursText,
  normalizeAppointmentBookingWindowDays,
  normalizeAppointmentClosedDays,
  normalizeAppointmentMinimumNotice,
  normalizeAppointmentSlotIntervalMinutes
} from '../../../src/features/feature-showcase-web/showcaseDateTime'
import {
  activeDishForAppointment,
  adminAppointmentStatusFilterForPushType,
  appointmentCardsForClient,
  appointmentFilterRowMatchesService,
  appointmentFilterRowMatchesStatus,
  appointmentProductFromDish,
  appointmentRuleSummary,
  buildAppointmentCards,
  buildPendingAppointmentFromCard,
  customerAppointmentAlertKeys,
  customerAppointmentStatusFilterForPush,
  filterAppointmentCards,
  hydrateChatAppointmentShareFromCard,
  indexAppointmentCards,
  mergeAppointmentLinkedDishes,
  missingAppointmentDishIds,
  pendingAppointmentCount,
  sortedAppointmentsForStorage,
  withAppointmentStatus
} from '../../../src/features/feature-showcase-web/view-model/useShowcaseBookingActions'
import type {
  CloudAppointmentRequest,
  CloudAppointmentSettings
} from '../../../src/features/feature-showcase-web/showcaseCloudRepository'
import type { ShowcaseAppointmentCard } from '../../../src/contracts/showcase-ui/booking'

function makeDish(id: string, input: Partial<DemoDish> = {}): DemoDish {
  return createDefaultDemoDish({
    ...input,
    id,
    name: input.name ?? id
  })
}

test('catalog sorting preserves the original array and keeps the existing default order', () => {
  const items = [
    makeDish('late', { createdAt: 20 }),
    makeDish('tie-b', { createdAt: 10 }),
    makeDish('tie-a', { createdAt: 10 }),
    makeDish('early', { createdAt: 5 })
  ]
  const originalIds = items.map(item => item.id)
  const sorted = sortedDishesByDefaultDisplayOrder(items)

  assert.deepEqual(sorted.map(item => item.id), ['early', 'tie-a', 'tie-b', 'late'])
  assert.deepEqual(items.map(item => item.id), originalIds)
  assert.notEqual(sorted, items)
})

test('catalog price sorting and discount checks preserve existing price semantics', () => {
  const items = [
    makeDish('high', { originalPrice: 20 }),
    makeDish('low', { originalPrice: 5 }),
    makeDish('discount', { originalPrice: 30, discountPrice: 10 })
  ]

  assert.deepEqual(sortDishes(items, 'PriceAsc').map(item => item.id), ['low', 'discount', 'high'])
  assert.deepEqual(sortDishes(items, 'PriceDesc').map(item => item.id), ['high', 'discount', 'low'])
  assert.deepEqual(sortDishes(items, 'Default').map(item => item.id), ['high', 'low', 'discount'])
  assert.equal(hasDiscount(items[2]), true)
  assert.equal(hasDiscount(makeDish('no-discount', { originalPrice: 10, discountPrice: 10 })), false)
})

test('catalog filter normalization and price draft parsing retain current behavior', () => {
  assert.equal(normalizeSortMode('PriceAsc'), 'PriceAsc')
  assert.equal(normalizeSortMode('PriceDesc'), 'PriceDesc')
  assert.equal(normalizeSortMode('unknown'), 'Default')
  assert.equal(parseHomePriceDraft('12.8'), 12)
  assert.equal(parseHomePriceDraft(''), null)
  assert.equal(parseHomePriceDraft('not-a-price'), null)
})

test('home filters match category, search, tags, recommendation, sale and price while excluding hidden items', () => {
  const matching = makeDish('matching', {
    name: 'Apple Tea',
    category: 'Tea',
    tags: ['Hot', 'Fresh'],
    isRecommended: true,
    originalPrice: 10,
    discountPrice: 8
  })
  const hidden = makeDish('hidden', { isHidden: true, name: 'Apple Tea' })
  const unrelated = makeDish('unrelated', { name: 'Coffee', category: 'Coffee' })

  const result = filterLocalHomeDishes([hidden, unrelated, matching], {
    categoryName: ' tea ',
    searchQuery: 'APPLE',
    selectedTags: ['hot', 'fresh'],
    recommendedOnly: true,
    onSaleOnly: true,
    minPrice: 8,
    maxPrice: 8,
    sortMode: 'PriceAsc',
    includeHidden: true,
    hiddenOnly: true
  })

  assert.deepEqual(result.map(item => item.id), ['matching'])
})

test('admin filters can return hidden-only items', () => {
  const visible = makeDish('visible')
  const hidden = makeDish('hidden', { isHidden: true })

  assert.deepEqual(
    filterLocalAdminItems([visible, hidden], { hiddenOnly: true }).map(item => item.id),
    ['hidden']
  )
})

test('catalog ID helpers preserve trimming, ordering, duplicates and no-op references', () => {
  const items = [makeDish('  a  '), makeDish(' '), makeDish('a')]
  const currentIds = ['a', 'a']

  assert.deepEqual(dishIdsFromItems(items), ['a', 'a'])
  assert.deepEqual(mergeDishIds(currentIds, [makeDish(' a '), makeDish('b'), makeDish('b')]), ['a', 'a', 'b'])
  assert.deepEqual(currentIds, ['a', 'a'])
  assert.equal(removeDishIdFromList(currentIds, ' '), currentIds)
  assert.deepEqual(removeDishIdFromList(currentIds, ' a '), [])
})

test('catalog entity map helpers merge immutably and preserve unchanged references', () => {
  const original = makeDish('one')
  const replacement = makeDish('one', { name: 'replacement' })
  const current: Record<string, DemoDish> = { one: original }

  assert.equal(mergeCatalogEntitiesById(current, [original, makeDish(' ')]), current)

  const merged = mergeCatalogEntitiesById(current, [replacement, makeDish(' ')])
  assert.notEqual(merged, current)
  assert.equal(merged.one, replacement)
  assert.equal(current.one, original)
  assert.equal(getCatalogEntityById(merged, ' one '), replacement)
  assert.equal(removeCatalogEntityById(merged, 'missing'), merged)

  const removed = removeCatalogEntityById(merged, ' one ')
  assert.notEqual(removed, merged)
  assert.equal(Object.prototype.hasOwnProperty.call(removed, 'one'), false)
})

test('catalog ID lookup respects admin context and preserves requested ID order', () => {
  const one = makeDish('one')
  const two = makeDish('two')
  const entities: Record<string, DemoDish> = { one, two }

  assert.equal(isCatalogItemInAdminManagementContext(' one ', [], [one]), true)
  assert.equal(isCatalogItemInAdminManagementContext('two', ['two'], []), true)
  assert.equal(isCatalogItemInAdminManagementContext('missing', [], []), false)
  assert.equal(getAdminEditableCatalogItemById('one', [], [one], entities), one)
  assert.equal(getAdminEditableCatalogItemById('missing', [], [], entities), null)
  assert.deepEqual(catalogItemsFromIds([' two ', 'one', 'missing', 'two'], entities), [two, one, two])
})

test('catalog page merge keeps later items by ID and applies storage ordering', () => {
  const original = makeDish('replace', { name: 'old', createdAt: 10 })
  const keep = makeDish('keep', { createdAt: 5 })
  const replacement = makeDish('replace', { name: 'new', createdAt: 1 })
  const added = makeDish('added', { createdAt: 2 })
  const current = [original, keep]
  const merged = mergeCatalogItemsById(current, [replacement, added, makeDish(' ')])

  assert.deepEqual(merged.map(item => item.id), ['replace', 'added', 'keep'])
  assert.equal(merged[0].name, 'new')
  assert.deepEqual(current, [original, keep])
})

test('remote and local catalog merge keeps dirty local records and normalizes remote records', () => {
  const remote = makeDish('shared', { name: 'remote', updatedAt: 10 })
  const staleLocal = makeDish('shared', { name: 'stale-local', updatedAt: 5 })
  const pending = makeDish('pending', { dirty: true, updatedAt: 1 })
  const failed = makeDish('failed', { syncState: 'Failed', updatedAt: 2 })
  const merged = mergeRemoteAndLocal([remote], [staleLocal, pending, failed])

  assert.deepEqual(merged.map(item => item.id), ['failed', 'pending', 'shared'])
  assert.equal(merged[2].name, 'remote')
  assert.equal(merged[2].syncState, 'Synced')
  assert.equal(merged[2].dirty, false)
})

test('catalog pagination state calculations preserve offsets and page-size semantics', () => {
  assert.deepEqual(buildCatalogFirstPagePaginationState(20, 20), {
    nextOffset: 20,
    hasMore: true,
    isLoadingMore: false
  })
  assert.deepEqual(buildCatalogFirstPagePaginationState(19, 20), {
    nextOffset: 19,
    hasMore: false,
    isLoadingMore: false
  })
  assert.deepEqual(buildCatalogNextPagePaginationState({
    nextOffset: 20,
    hasMore: true,
    isLoadingMore: true
  }, 5, 20), {
    nextOffset: 25,
    hasMore: false,
    isLoadingMore: false
  })
})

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
        discountPriceText: null, priceText: '$0', imageUrl: null
      }
    }
  })
  assert.equal(snap.createdAt, 91)
  assert.equal(snap.dishId, 'old')
})

test('adding and removing favorites updates all three collections without mutating inputs', () => {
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

test('refresh and pre-delete snapshots preserve missing items and their own insertion order', () => {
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

test('favorite storage keeps the existing keys, store isolation, ID order and snapshot limit', () => {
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
    assert.equal(restored.favoriteSnapshots.a.createdAt, 0)
    assert.equal(restored.favoriteSnapshots.a.imageVariants, null)
    assert.deepEqual(Object.keys(loadFavoritesFromStorage('other').favoriteSnapshots), ids.slice(1))
    assert.deepEqual(loadFavoritesFromStorage('empty'), normalizeFavoritesData([], {}, {}))
    assert.throws(() => loadFavoritesFromStorage(' '), /storeId is required/)
    values.set('ndjc_showcase_models_favorite_snapshots', 'broken JSON')
    assert.deepEqual(loadFavoritesFromStorage('shop').favoriteSnapshots, {})
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})

describe('booking', () => {
  const today = '2024-02-28'
  const now = new Date(2024, 1, 28, 8, 30)
  const settings: CloudAppointmentSettings = {
    storeId: 'shop', enabled: true, bookingWindowDays: 3,
    availableStartTime: '09:00', availableEndTime: '11:00',
    slotIntervalMinutes: 30, minimumNotice: '1 hour', closedDays: ['Thu'], updatedAt: null
  }
  const request: CloudAppointmentRequest = {
    id: 'one', storeId: 'shop', clientId: 'client', customerName: 'Kim', customerContact: '555',
    serviceTitle: 'Cut', preferredDate: today, preferredTime: '10:00', note: '',
    sourceDishId: 'cut', sourcePriceSnapshot: '$20', sourceImageUrlSnapshot: 'photo',
    sourceCategorySnapshot: 'Hair', sourceRecommendedSnapshot: false,
    status: 'pending', cancelledBy: null, cancelledAt: null, createdAt: 10
  }
  const card: ShowcaseAppointmentCard = {
    id: 'one', customerName: 'Kim', customerContact: '555', serviceTitle: 'Cut',
    preferredDate: today, preferredTime: '10:00', note: '', statusLabel: 'Pending',
    cancelledBy: null, cancelledAt: null, canCancelByCustomer: true, createdAtText: 'Just now',
    imageUrl: 'photo', sourceDishId: 'cut', priceText: '$20', originalPriceText: '$20',
    discountPriceText: null, categoryText: 'Hair', isRecommended: false, itemAvailable: true
  }

  test('cloud statuses, aliases and unknown values keep their original mappings', () => {
    for (const [raw, label, stored] of [
      [' confirmed ', 'Confirmed', 'confirmed'], ['COMPLETED', 'Completed', 'completed'],
      ['canceled', 'Cancelled', 'cancelled'], ['cancelled', 'Cancelled', 'cancelled'],
      ['no_show', 'No-show', 'no_show'], ['No Show', 'No-show', 'no_show'],
      ['no-show', 'No-show', 'no_show'], ['', 'Pending', 'pending'], ['Other', 'Other', 'pending']
    ]) {
      assert.equal(appointmentsStatusFromCloud(raw), label)
      assert.equal(appointmentsStatusToCloud(label), stored)
    }
    assert.equal(appointmentsStatusFromCloud(null), 'Pending')
    assert.equal(canCustomerCancelAppointmentStatus('pending'), true)
    assert.equal(canCustomerCancelAppointmentStatus('confirmed'), true)
    assert.equal(canCustomerCancelAppointmentStatus('cancelled'), false)
    assert.equal(canCustomerCancelAppointmentStatus('completed'), false)
  })

  test('merchant and customer changes keep cancellation metadata and leave rollback data intact', () => {
    const other = { ...request, id: 'two' }
    for (const actor of ['merchant', 'customer'] as const) {
      const next = withAppointmentStatus([request, other], 'one', 'cancelled', actor, 42)
      assert.deepEqual(next[0], { ...request, status: 'cancelled', cancelledBy: actor, cancelledAt: 42 })
      assert.equal(next[1], other)
      assert.equal(request.status, 'pending')
      assert.equal(request.cancelledAt, null)
    }
    const cancelled = { ...request, status: 'cancelled', cancelledBy: 'merchant', cancelledAt: 45 }
    assert.deepEqual(withAppointmentStatus([cancelled], 'one', 'confirmed', 'merchant', null), [
      { ...request, status: 'confirmed' }
    ])
  })

  test('cancellation filters, push targets and unread keys distinguish customer cancellations', () => {
    const row = { ...request, status: 'canceled', cancelledBy: ' Customer ' }
    assert.equal(appointmentCloudStatusFilterFromUi('Cancelled by customer'), 'cancelled')
    assert.equal(appointmentCloudCancelledByFilterFromUi('Cancelled by customer'), 'customer')
    assert.equal(appointmentCloudCancelledByNotFilterFromUi('Cancelled'), 'customer')
    assert.equal(appointmentFilterRowMatchesStatus(row, 'Cancelled by customer'), true)
    assert.equal(appointmentFilterRowMatchesStatus(row, 'Cancelled'), false)
    assert.equal(appointmentFilterRowMatchesService(row, ' Cut '), true)
    assert.equal(appointmentStatusPushTitle('no_show'), 'Booking marked no-show')
    assert.equal(adminAppointmentStatusFilterForPushType('appointment_cancelled'), 'Cancelled by customer')
    assert.equal(adminAppointmentStatusFilterForPushType('appointment_created'), 'Pending')
    assert.equal(customerAppointmentStatusFilterForPush({ pushType: 'appointment_status', appointmentStatus: 'completed' }), 'Completed')
    assert.equal(customerAppointmentStatusFilterForPush({}), 'All')
    assert.deepEqual(customerAppointmentAlertKeys([
      card, { ...card, statusLabel: 'Confirmed' }, { ...card, id: ' two ', statusLabel: 'Cancelled' }
    ]), ['one:Confirmed', 'two:Cancelled'])
  })

  test('calendar uses local dates, includes leap day and retains seven visible choices', () => {
    const before = now.getTime()
    const options = appointmentDatesForWindow(settings, now, () => before)
    assert.equal(appointmentLocalDateKey(now), today)
    assert.equal(now.getTime(), before)
    assert.equal(options.length, 7)
    assert.deepEqual(options.slice(0, 4).map(o => [o.value, o.title, o.available, o.reason]), [
      [today, 'Today', true, ''], ['2024-02-29', 'Tomorrow', false, 'Closed'],
      ['2024-03-01', 'Fri', true, ''], ['2024-03-02', 'Sat', false, 'Unavailable']
    ])
    assert.equal(appointmentDatesForWindow(settings, now, () => before + 86400000)[0].reason, 'No times')
  })

  test('notice includes the exact threshold, excludes closing time and skips undated filtering', () => {
    assert.deepEqual(appointmentTimesForDate(settings, today, () => now.getTime()), ['09:30', '10:00', '10:30'])
    assert.deepEqual(appointmentTimesForDate(settings, today, () => now.getTime() + 1), ['10:00', '10:30'])
    assert.deepEqual(appointmentTimesForDate({ ...settings, slotIntervalMinutes: 60 }, '', () => now.getTime()), ['09:00', '10:00'])
    assert.deepEqual(appointmentTimesForDate({ ...settings, availableEndTime: '09:00' }, today, () => 0), [])
    assert.equal(appointmentMinimumNoticeToMillis('1 day'), 86400000)
    assert.equal(appointmentMinimumNoticeToMillis('30 minutes'), 1800000)
    assert.equal(appointmentTimeToMinutes('24:00'), null)
    assert.equal(appointmentMinutesToTime(1440), '23:59')
  })

  test('settings normalization preserves defaults and closed-day order', () => {
    assert.equal(normalizeAppointmentAvailableHoursText(' 10:00 – 16:00 ').text, '10:00 - 16:00')
    assert.equal(normalizeAppointmentAvailableHoursText('19:00 - 08:00').text, '09:00 - 18:00')
    assert.equal(normalizeAppointmentBookingWindowDays(8), 7)
    assert.equal(normalizeAppointmentSlotIntervalMinutes(45), 30)
    assert.equal(normalizeAppointmentMinimumNotice('5 days'), 'No notice')
    assert.deepEqual(normalizeAppointmentClosedDays(['Sun', 'Mon', 'Sun', 'none']), ['Mon', 'Sun'])
    assert.deepEqual(nextClosedDaysAfterToggle(['Sun', 'Tue'], ' Sun '), ['Tue'])
    assert.equal(appointmentRuleSummary(false, settings), 'Booking unavailable')
    assert.equal(appointmentRuleSummary(true, settings), 'Open for booking · 09:00-11:00 · Book 1 hour ahead')
  })

  test('history and exact-date filters keep different inclusive and exclusive bounds', () => {
    assert.deepEqual(appointmentDateRange('History', null, today), {
      preferredDate: null, preferredDateGte: null, preferredDateLt: today
    })
    assert.deepEqual(appointmentDateRange('History', ' 2024-01-03 ', today), {
      preferredDate: '2024-01-03', preferredDateGte: null, preferredDateLt: null
    })
    assert.deepEqual(appointmentDateRange('invalid', null, today), {
      preferredDate: null, preferredDateGte: today, preferredDateLt: null
    })
  })

  test('linked products preserve explicit missing IDs, ordered fetches and immutable merging', () => {
    const cut = makeDish('cut')
    const linked = { cut }
    const requests = [' cut ', ' b ', 'a', 'b', '', null, 'known'].map(sourceDishId => ({ ...request, sourceDishId }))
    assert.deepEqual(missingAppointmentDishIds(requests, [makeDish('known')], linked), ['b', 'a'])
    assert.equal(activeDishForAppointment('missing', linked, cut), null)
    assert.equal(activeDishForAppointment(null, {}, cut), cut)
    const edited = makeDish('cut', { name: 'New' })
    const merged = mergeAppointmentLinkedDishes(linked, [makeDish(''), edited])
    assert.deepEqual(merged, { cut: edited })
    assert.equal(linked.cut, cut)
    const cards = buildAppointmentCards(requests.slice(0, 2), linked, (item, dish) => ({
      ...card, sourceDishId: item.sourceDishId, itemAvailable: Boolean(dish)
    }))
    assert.deepEqual(cards.map(item => [item.sourceDishId, item.itemAvailable]), [[' cut ', true], [' b ', false]])
  })

  test('booking product cards share the price snapshot and prefer the list image', () => {
    const imageVariants = createDefaultShowcaseImageVariants({ mediumUrl: 'thumb' })
    const dish = makeDish('cut', {
      title: 'Cut', category: 'Hair', originalPrice: 20, discountPrice: 15.5, imageVariants, imageUrls: ['full']
    })
    assert.equal(appointmentProductFromDish(null), null)
    assert.deepEqual(appointmentProductFromDish(dish), {
      dishId: 'cut', title: 'Cut', priceText: '$15.5', originalPriceText: '$20', discountPriceText: '$15.5',
      imageUrl: 'thumb', imageVariants, categoryText: 'Hair', isRecommended: false
    })
    assert.equal(appointmentProductFromDish({ ...dish, discountPrice: 25 })?.discountPriceText, null)
  })

  test('client isolation, pending counts and storage order use the original IDs and dates', () => {
    const second = { ...request, id: 'two', clientId: 'other', createdAt: 20, preferredDate: '2024-02-27' }
    const records = [request, second]
    const cards = [card, { ...card, id: 'two', preferredDate: second.preferredDate }]
    assert.deepEqual(appointmentCardsForClient(cards, records, ' client '), [card])
    assert.deepEqual(appointmentCardsForClient(cards, records, ' '), [])
    assert.deepEqual(sortedAppointmentsForStorage(records), [second, request])
    assert.equal(records[0], request)
    assert.equal(pendingAppointmentCount(records, today), 1)
    assert.equal(pendingAppointmentCount(cards, today), 1)
  })

  test('merchant and customer lists retain cancellation filters, history order and pending priority', () => {
    const params = { date: 'All', status: 'All', service: 'All', today }
    const cards = [
      { ...card, id: 'early', preferredTime: '09:00', statusLabel: 'Confirmed' },
      card,
      { ...card, id: 'a', preferredDate: '2024-01-01', statusLabel: 'Cancelled', cancelledBy: 'customer' },
      { ...card, id: 'b', preferredDate: '2024-01-02', statusLabel: 'Cancelled', cancelledBy: 'merchant' }
    ]
    const ids = (filters: Parameters<typeof filterAppointmentCards>[1]) =>
      filterAppointmentCards(cards, filters).map(item => item.id)
    assert.deepEqual(ids({ ...params, audience: 'customer' }), ['one', 'early'])
    assert.deepEqual(ids({ ...params, audience: 'customer', date: 'History' }), ['b', 'a'])
    assert.deepEqual(ids({ ...params, audience: 'customer', date: 'History', status: 'Cancelled' }), ['b'])
    assert.deepEqual(ids({ ...params, audience: 'merchant', historyDate: '2024-01-01', status: 'Cancelled by customer' }), ['a'])
    assert.deepEqual(ids({ ...params, audience: 'merchant', date: 'History' }), [])
    assert.equal(cards[0].id, 'early')
  })

  test('appointment shares retain missing details and reflect the latest indexed card', () => {
    const share = buildPendingAppointmentFromCard(card)
    assert.equal(share.imageVariants?.thumbUrl, 'photo')
    assert.equal(hydrateChatAppointmentShareFromCard(share, new Map()), share)
    const changed = {
      ...card, id: ' one ', statusLabel: 'Cancelled', cancelledBy: 'customer',
      sourceDishId: null, imageUrl: null, priceText: null, note: 'Changed'
    }
    const index = indexAppointmentCards([card, { ...card, id: ' ' }, changed])
    assert.equal(index.size, 1)
    const result = hydrateChatAppointmentShareFromCard(share, index)
    assert.equal(result.statusLabel, 'Cancelled by customer')
    assert.equal(result.sourceDishId, 'cut')
    assert.equal(result.itemAvailable, false)
    assert.equal(result.priceText, '$20')
    assert.equal(result.imageUrl, 'photo')
    assert.equal(result.note, 'Changed')
    assert.equal(share.statusLabel, 'Pending')
  })
})