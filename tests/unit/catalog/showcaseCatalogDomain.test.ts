import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalogImageStoragePath } from '../../../src/features/feature-showcase-web/catalog/showcaseCatalogImagePath'
import { defaultServiceDepositDraft, serviceDepositDraftFromItem, serviceDepositInput,
  resolveServiceDeposit, serviceDepositPreview } from '../../../src/features/feature-showcase-web/catalog/showcaseServiceDepositDomain'
import {
  buildCatalogCardDisplay,
  buildHomeCardDisplay,
  buildCatalogFirstPagePaginationState,
  buildCatalogNextPagePaginationState,
  catalogItemsFromIds,
  dishIdsFromItems,
  filterLocalAdminItems,
  filterLocalHomeDishes,
  getAdminEditableCatalogItemById,
  getCatalogEntityById,
  hasDiscount,
  isCatalogItemInAdminManagementContext,
  mergeCatalogEntitiesById,
  mergeCatalogItemsById,
  mergeDishIds,
  mergeRemoteAndLocal,
  normalizeSortMode,
  parseHomePriceDraft,
  removeCatalogEntityById,
  removeDishIdFromList,
  sortDishes,
  sortedDishesByDefaultDisplayOrder
} from '../../../src/features/feature-showcase-web/catalog/showcaseCatalogDomain'
import {
  createDefaultDemoDish,
  type DemoDish
} from '../../../src/features/feature-showcase-web/showcaseModels'

function makeDish(id: string, input: Partial<DemoDish> = {}): DemoDish {
  return createDefaultDemoDish({
    ...input,
    id,
    name: input.name ?? id
  })
}

test('catalog image paths renew signed URLs only for the configured origin and bucket', () => {
  const base = 'https://example.supabase.co'
  const path = 'store_1/items/photo 1.png'
  assert.equal(catalogImageStoragePath(base + '/storage/v1/object/public/dish-images/store_1/items/photo%201.png', base), path)
  assert.equal(catalogImageStoragePath(base + '/storage/v1/object/sign/dish-images/store_1/items/photo%201.png?token=old', base), path)
  assert.equal(catalogImageStoragePath('https://other.supabase.co/storage/v1/object/sign/dish-images/store_1/a?token=x', base), null)
  assert.equal(catalogImageStoragePath(base + '/storage/v1/object/sign/chat-images/store_1/a?token=x', base), null)
  assert.equal(catalogImageStoragePath(base + '/storage/v1/object/sign/dish-images/store_1/%ZZ', base), null)
  assert.equal(catalogImageStoragePath(base + '/storage/v1/object/sign/dish-images/store_1/a%2F..%2Fb', base), null)
})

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

test('catalog price sorting and discount checks preserve existing price semantics @HOME-05', () => {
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
  assert.equal(parseHomePriceDraft('12.8'), 12.8)
  assert.equal(parseHomePriceDraft(' 0 '), 0)
  assert.equal(parseHomePriceDraft('-1'), null)
  assert.equal(parseHomePriceDraft('Infinity'), null)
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

test('catalog page merge keeps later items by ID and applies storage ordering @HOME-04', () => {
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

test('catalog pagination state calculations preserve offsets and page-size semantics @ITEM-06', () => {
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

test('catalog card display selects the detail image and preserves discount presentation', () => {
  const dish = makeDish('tea', {
    title: ' Tea ',
    category: ' Drinks ',
    originalPrice: 20,
    discountPrice: 12,
    imageUrls: ['fallback'],
    imageVariants: {
      originalUrl: 'original',
      largeUrl: 'large',
      mediumUrl: 'medium',
      thumbUrl: 'thumb',
      blurDataUrl: 'blur'
    }
  })

  assert.deepEqual(buildCatalogCardDisplay(dish), {
    title: 'Tea',
    category: 'Drinks',
    imageUrl: 'large',
    imageBlurDataUrl: 'blur',
    price: 12,
    originalPrice: 20
  })
  assert.equal(buildCatalogCardDisplay(makeDish('plain', { originalPrice: 10, discountPrice: 10 })).originalPrice, null)
})

test('home card display uses home image priority and preserves price fallback', () => {
  const dish = {
    clickCount: 0,
    id: 'tea',
    title: 'Tea',
    subtitle: null,
    category: null,
    price: 12,
    originalPrice: 20,
    discountPrice: 12,
    isRecommended: false,
    isSoldOut: false,
    isFavorite: false,
    isHidden: false,
    imagePreviewUrl: 'fallback',
    imageVariants: {
      originalUrl: 'original',
      largeUrl: 'large',
      mediumUrl: 'medium',
      thumbUrl: 'thumb',
      blurDataUrl: 'blur'
    }
  }

  assert.deepEqual(buildHomeCardDisplay(dish), {
    title: 'Tea',
    category: '',
    imageUrl: 'medium',
    imageBlurDataUrl: 'blur',
    price: 12,
    originalPrice: 20
  })
  assert.equal(buildHomeCardDisplay({ ...dish, discountPrice: null }).price, 20)
})

test('service duration accepts only whole minutes in the database range', () => {
  assert.equal(makeDish('haircut', { bookingDurationMinutes: 30 }).bookingDurationMinutes, 30)
  assert.equal(makeDish('color', { bookingDurationMinutes: 90 }).bookingDurationMinutes, 90)
  assert.equal(makeDish('legacy').bookingDurationMinutes, null)
  for (const duration of [0, -1, 1.5, 1441, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(makeDish('invalid', { bookingDurationMinutes: duration }).bookingDurationMinutes, null)
  }
  assert.equal(makeDish('maximum', { bookingDurationMinutes: 1440 }).bookingDurationMinutes, 1440)
})

test('name ordering handles ties without mutating input @HOME-05', () => {
  const items = [makeDish('b', { name: 'Apple' }), makeDish('c', { name: 'Zebra' }), makeDish('a', { name: 'Apple' })]
  assert.equal(normalizeSortMode('NameAsc'), 'NameAsc')
  assert.equal(normalizeSortMode('NameDesc'), 'NameDesc')
  assert.deepEqual(sortDishes(items, 'NameAsc').map(x => x.id), ['a', 'b', 'c'])
  assert.deepEqual(sortDishes(items, 'NameDesc').map(x => x.id), ['c', 'a', 'b'])
  assert.deepEqual(items.map(x => x.id), ['b', 'c', 'a'])
})

test('service deposit rules preserve overrides and use the discounted price', () => {
  const inherited = defaultServiceDepositDraft()
  assert.equal(serviceDepositPreview(inherited, 'usd', 80, 'percent', 25), 2000)
  const fixed = serviceDepositDraftFromItem({ bookingDepositMode: 'fixed', bookingDepositValue: 1550 })
  assert.equal(serviceDepositInput(fixed, 'usd'), '15.50')
  assert.deepEqual(resolveServiceDeposit(fixed, 'usd'), { mode: 'fixed', value: 1550 })
  assert.equal(serviceDepositPreview(fixed, 'usd', 10, 'fixed', 2000), null)
  const percent = { mode: 'percent' as const, storedValue: null, input: '101' }
  assert.equal(resolveServiceDeposit(percent, 'usd').value, null)
  assert.equal(serviceDepositPreview({ ...percent, input: '50' }, 'jpy', 99, 'fixed', 20), 50)
})

test('deposit filter applies only to merchant items and combines with other filters', () => {
  const items = [
    makeDish('plain', { isRecommended: true }),
    makeDish('deposit', { bookingDepositRequired: true, isRecommended: true }),
    makeDish('other', { bookingDepositRequired: true })
  ]
  assert.deepEqual(filterLocalAdminItems(items, { depositOnly: true, recommendedOnly: true }).map(x => x.id), ['deposit'])
  assert.equal(filterLocalAdminItems(items, { depositOnly: false }).length, 3)
  assert.equal(filterLocalHomeDishes(items, { depositOnly: true }).length, 3)
})
