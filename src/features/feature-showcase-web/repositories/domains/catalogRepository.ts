import type {
  CategoryWriteResult,
  CategoryMutationResult,
  CloudCategory,
  CloudDish,
  CloudDishFilterRow,
  DemoDish,
  ShowcaseRepositoryJson,
  UploadBytesInput
} from '../showcaseRepositoryCommon'
import {
  SHOWCASE_PAGE_SIZE,
  buildCategoryWriteErrorMessage,
  buildI18nValue,
  createUuidLikeId,
  jsonRecord,
  normalizePathPart,
  pickI18nText
} from '../showcaseRepositoryCommon'
import { firstNonBlankJsonString, jsonBoolean, jsonNullableNumber, jsonNullableString, jsonNumber, jsonString, parseStringArray, isCloudImageVariantSchemaError, parseCloudImageVariants, stripCloudImageVariantColumns } from '../shared/responseParser'
import { parseIsoMillis } from '../../showcaseDateTime'
import { resolveShowcaseDisplayLanguage } from '../../showcaseI18n'
import { normalizeDishBookingDurationMinutes } from '../../showcaseModels'

type CatalogRepositoryContext = {
  requireStoreId: (storeId: string | null | undefined) => string
  encodeEq: (value: string) => string
  urlEncode: (value: string) => string
  buildSelectUrl: (table: string, query: string) => string
  categoriesTable: () => string
  dishesTable: () => string
  dishImagesTable: () => string
  dishImagesBucket: () => string
  restUrl: (path: string) => string
  storageObjectUrl: (bucket: string, path: string) => string
  buildStorageUploadPath: (input: UploadBytesInput) => string
  buildStoragePublicObjectUrl: (bucket: string, path: string) => string
  executeOnce: <T>(label: string, block: () => Promise<T>, fallback: T) => Promise<T>
  parseObjectArray: (body: string | null) => Record<string, unknown>[]
  parseFirstObject: (body: string | null) => Record<string, unknown> | null
  httpGet: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpPost: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthGet: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthPost: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthPatch: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthDelete: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  removeStorageObject: (bucket: string, path: string, storeId: string) => Promise<[number, string | null]>
  httpAuthPutBytes: (url: string, bytes: Blob | ArrayBuffer | Uint8Array, contentType: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  recordUpsertResult: (code: number, body: string | null) => void
  recordDeleteResult: (code: number, body: string | null) => void
  recordDishImageUploadResult: (code: number, body: string | null) => void
}

export class CatalogRepository {
  constructor(private readonly context: CatalogRepositoryContext) {}

  private parseCategory(raw: Record<string, unknown>): CloudCategory {
    const fallbackName = jsonString(raw, 'name')
    const nameI18n = jsonRecord(raw, 'name_i18n')
    const name = pickI18nText(nameI18n, fallbackName)

    return {
      id: jsonString(raw, 'id'),
      name: name || '',
      sortOrder: jsonNullableNumber(raw, 'sort_order')
    }
  }

  private parseDish(raw: Record<string, unknown>, images: string[] = []): CloudDish {
    const id = jsonNullableString(raw, 'id')
    const nameFallback = jsonString(raw, 'name', jsonString(raw, 'title', ''))
    const nameI18n = jsonRecord(raw, 'name_i18n')
    const displayName = pickI18nText(nameI18n, nameFallback || 'Untitled item')
    const descriptionFallback = jsonNullableString(raw, 'description') || ''
    const descriptionI18n = jsonRecord(raw, 'description_i18n')
    const displayDescription = pickI18nText(descriptionI18n, descriptionFallback)
    const originalPrice = jsonNumber(raw, 'original_price', jsonNumber(raw, 'price', 0))
    const imageUrl = jsonNullableString(raw, 'image_url')
    const imageVariants = parseCloudImageVariants(raw.image_variants)
    const imageUrlsFromJson = parseStringArray(raw.image_urls)
    const mergedImages = [
      ...images,
      ...imageUrlsFromJson,
      ...(imageUrl ? [imageUrl] : [])
    ]
      .map(item => String(item || '').trim())
      .filter(Boolean)

    return {
      id,
      name: displayName,
      description: displayDescription,
      categoryId: jsonNullableString(raw, 'category_id'),
      categoryName: firstNonBlankJsonString(raw, [
        'category_name',
        'category',
        'category_text',
        'category_label'
      ]),
      price: originalPrice,
      discountPrice: jsonNullableNumber(raw, 'discount_price'),
      bookingDurationMinutes: normalizeDishBookingDurationMinutes(jsonNullableNumber(raw, 'booking_duration_minutes')),
      recommended: jsonBoolean(raw, 'recommended', jsonBoolean(raw, 'is_recommended', false)),
      soldOut: jsonBoolean(raw, 'sold_out', jsonBoolean(raw, 'is_sold_out', false)),
      hidden: jsonBoolean(raw, 'hidden', jsonBoolean(raw, 'is_hidden', false)),
      imageUrl: mergedImages[0] || null,
      imageUrls: Array.from(new Set(mergedImages)),
      imageVariants,
      tags: parseStringArray(raw.tags),
      externalLink: jsonNullableString(raw, 'external_link'),
      createdAt: parseIsoMillis(raw.created_at),
      updatedAt: parseIsoMillis(raw.updated_at),
      clickCount: jsonNumber(raw, 'click_count', 0)
    }
  }

  private cloudDishToDemoDish(dish: CloudDish, categoriesById: Map<string, CloudCategory> = new Map()): DemoDish {
    const categoryFromId = dish.categoryId ? categoriesById.get(dish.categoryId)?.name || null : null
    const category = firstNonBlankJsonString(
      {
        categoryFromId,
        categoryName: dish.categoryName
      },
      ['categoryFromId', 'categoryName']
    )

    return {
      id: dish.id || `dish_${Date.now()}`,
      title: dish.name || 'Untitled item',
      name: dish.name || 'Untitled item',
      description: dish.description || '',
      category,
      originalPrice: dish.price,
      discountPrice: dish.discountPrice,
      bookingDurationMinutes: dish.bookingDurationMinutes,
      isRecommended: dish.recommended,
      isSoldOut: dish.soldOut,
      isHidden: dish.hidden,
      imageUrls: dish.imageUrls,
      imageVariants: dish.imageVariants ?? null,
      tags: dish.tags,
      clickCount: dish.clickCount,
      createdAt: dish.createdAt,
      updatedAt: dish.updatedAt ?? 0,
      syncState: 'Synced',
      isFavorite: false
    }
  }

  private demoDishToCloudPayload(storeId: string, dish: DemoDish, categoryId: string | null): Record<string, ShowcaseRepositoryJson> {
    const name = String(dish.name || dish.title || 'Untitled item').trim()
    const description = String(dish.description || '').trim()

    return {
      id: dish.id,
      store_id: storeId,
      name,
      name_i18n: buildI18nValue({
        default: name
      }),
      description,
      description_i18n: buildI18nValue({
        default: description
      }),
      category_id: categoryId,
      price: Number(dish.originalPrice || 0),
      discount_price: dish.discountPrice == null ? null : Number(dish.discountPrice || 0),
      booking_duration_minutes: normalizeDishBookingDurationMinutes(dish.bookingDurationMinutes),
      recommended: Boolean(dish.isRecommended),
      sold_out: Boolean(dish.isSoldOut),
      hidden: Boolean(dish.isHidden),
      image_variants: dish.imageVariants || null,
      tags: dish.tags || [],
      click_count: Number(dish.clickCount || 0),
      updated_at: Number(dish.updatedAt || Date.now())
    }
  }

  async fetchCategories(storeIdInput?: string | null, merchant = false): Promise<CloudCategory[]> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const query = [
      'select=id,store_id,name,name_i18n,sort_order,created_at',
      `store_id=${this.context.encodeEq(storeId)}`,
      'order=sort_order.asc.nullslast,created_at.asc.nullslast,id.asc'
    ].join('&')
    const url = this.context.buildSelectUrl(this.context.categoriesTable(), query)
    const load = async () => {
      const [code, body] = merchant
        ? await this.context.httpAuthGet(url, storeId)
        : await this.context.httpGet(url, storeId)
      if (code < 200 || code > 299 || body == null) {
        if (merchant) throw new Error('Unable to load item categories. Please retry.')
        return []
      }
      return this.context.parseObjectArray(body)
        .map(item => this.parseCategory(item))
        .filter(item => item.id && item.name.trim())
    }
    return merchant ? load() : this.context.executeOnce('fetchCategories', load, [])
  }

  async fetchCategoryMap(storeIdInput?: string | null, merchant = false): Promise<Map<string, CloudCategory>> {
    const categories = await this.fetchCategories(storeIdInput, merchant)
    return new Map(categories.map(item => [item.id, item]))
  }

  async fetchDishImagesByDishIds(
    storeIdInput: string | null | undefined,
    dishIds: string[],
    merchant = false
  ): Promise<Map<string, string[]>> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const ids = dishIds
      .map(id => String(id || '').trim())
      .filter(Boolean)

    if (!ids.length) return new Map()

    const inValue = `in.(${ids.map(id => `"${id.replace(/"/g, '\\"')}"`).join(',')})`
    const query = [
      'select=dish_id,image_url,sort_order',
      `store_id=${this.context.encodeEq(storeId)}`,
      `dish_id=${encodeURIComponent(inValue)}`,
      'order=sort_order.asc'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.dishImagesTable(), query)

    const load = async () => {
      const [code, body] = merchant
        ? await this.context.httpAuthGet(url, storeId)
        : await this.context.httpGet(url, storeId)
      const result = new Map<string, string[]>()

      if (code < 200 || code > 299 || body == null) {
        if (merchant) throw new Error('Unable to load item images. Please retry.')
        return result
      }

      this.context.parseObjectArray(body).forEach(row => {
        const dishId = jsonString(row, 'dish_id')
        const imageUrl = jsonString(row, 'image_url')
        if (!dishId || !imageUrl) return

        const current = result.get(dishId) || []
        current.push(imageUrl)
        result.set(dishId, current)
      })

      return result
    }
    return merchant ? load() : this.context.executeOnce('fetchDishImagesByDishIds', load, new Map())
  }

  async enrichDishesWithImages(storeIdInput: string | null | undefined, dishes: CloudDish[]): Promise<CloudDish[]> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const ids = dishes
      .map(item => String(item.id || '').trim())
      .filter(Boolean)

    if (!ids.length) return dishes

    const imagesByDishId = await this.fetchDishImagesByDishIds(storeId, ids)

    return dishes.map(item => {
      const dishId = String(item.id || '').trim()
      const images = dishId ? imagesByDishId.get(dishId) || [] : []
      const mergedImages = Array.from(new Set([
        ...images,
        ...item.imageUrls,
        ...(item.imageUrl ? [item.imageUrl] : [])
      ].map(url => String(url || '').trim()).filter(Boolean)))

      return {
        ...item,
        imageUrl: mergedImages[0] || null,
        imageUrls: mergedImages,
        imageVariants: item.imageVariants ?? null
      }
    })
  }

  private async parseDishesArray(
    storeIdInput: string | null | undefined,
    body: string | null,
    categoriesById: Map<string, CloudCategory>,
    merchant = false
  ): Promise<DemoDish[]> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const rows = this.context.parseObjectArray(body)
    const dishIds = rows
      .map(row => jsonNullableString(row, 'id'))
      .filter((id): id is string => Boolean(id))

    const imagesByDishId = await this.fetchDishImagesByDishIds(storeId, dishIds, merchant)

    return rows.map(row => {
      const dishId = jsonNullableString(row, 'id')
      const images = dishId ? imagesByDishId.get(dishId) || [] : []
      return this.cloudDishToDemoDish(this.parseDish(row, images), categoriesById)
    })
  }

  async fetchDishes(storeIdInput?: string | null): Promise<DemoDish[]> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const categoriesById = await this.fetchCategoryMap(storeId)
    const query = [
      'select=*',
      `store_id=${this.context.encodeEq(storeId)}`,
      'order=created_at.asc.nullslast,id.asc'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.dishesTable(), query)

    return this.context.executeOnce('fetchDishes', async () => {
      const [code, body] = await this.context.httpGet(url, storeId)
      if (code < 200 || code > 299) return []
      return this.parseDishesArray(storeId, body, categoriesById)
    }, [])
  }

  async fetchDishesPaged(input: {
    storeId?: string | null
    limit?: number
    offset?: number
  } = {}): Promise<DemoDish[]> {
    const storeId = this.context.requireStoreId(input.storeId)
    const limit = Math.max(1, Math.min(Number(input.limit || SHOWCASE_PAGE_SIZE.homeDishes), 200))
    const offset = Math.max(0, Number(input.offset || 0))
    const categoriesById = await this.fetchCategoryMap(storeId)

const query = [
  'select=*',
  `store_id=${this.context.encodeEq(storeId)}`,
  'order=created_at.asc.nullslast,id.asc',
  `limit=${limit}`,
  `offset=${offset}`
].join('&')

    const url = this.context.buildSelectUrl(this.context.dishesTable(), query)

    return this.context.executeOnce('fetchDishesPaged', async () => {
      const [code, body] = await this.context.httpGet(url, storeId)
      if (code < 200 || code > 299) return []
      return this.parseDishesArray(storeId, body, categoriesById)
    }, [])
  }

  async fetchDishesByIds(
    storeIdInput: string | null | undefined,
    dishIdsInput: string[],
    requireSuccess = false
  ): Promise<DemoDish[]> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const ids = Array.from(
      new Set(
        dishIdsInput
          .map(id => String(id || '').trim())
          .filter(Boolean)
      )
    )

    if (!ids.length) return []

    const categoriesById = await this.fetchCategoryMap(storeId)
    const inValue = `in.(${ids.map(id => `"${id.replace(/"/g, '\\"')}"`).join(',')})`
    const query = [
      'select=*',
      `store_id=${this.context.encodeEq(storeId)}`,
      `id=${encodeURIComponent(inValue)}`,
      'order=created_at.asc.nullslast,id.asc'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.dishesTable(), query)

    const load = async () => {
      const [code, body] = await this.context.httpGet(url, storeId)
      if (code < 200 || code > 299) {
        if (requireSuccess) throw new Error('Could not verify item availability.')
        return []
      }
      if (requireSuccess && (!body || !Array.isArray(JSON.parse(body)))) {
        throw new Error('Invalid item availability response.')
      }
      return this.parseDishesArray(storeId, body, categoriesById)
    }
    return requireSuccess ? load() : this.context.executeOnce('fetchDishesByIds', load, [])
  }

  async searchDishes(input: {
    storeId?: string | null
    query: string
    limit?: number
  }): Promise<DemoDish[]> {
    const storeId = this.context.requireStoreId(input.storeId)
    const search = String(input.query || '').trim()
    if (!search) return this.fetchDishesPaged({ storeId, limit: input.limit || SHOWCASE_PAGE_SIZE.homeDishes })

    const categoriesById = await this.fetchCategoryMap(storeId)
    const limit = Math.max(1, Math.min(Number(input.limit || SHOWCASE_PAGE_SIZE.homeDishes), 200))

const orQuery = [
  `name.ilike.*${search}*`,
  `description.ilike.*${search}*`
].join(',')

    const query = [
      'select=*',
      `store_id=${this.context.encodeEq(storeId)}`,
      `or=(${encodeURIComponent(orQuery)})`,
      'order=created_at.asc.nullslast,id.asc',
      `limit=${limit}`
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.dishesTable(), query)

    return this.context.executeOnce('searchDishes', async () => {
      const [code, body] = await this.context.httpGet(url, storeId)
      if (code < 200 || code > 299) return []
      return this.parseDishesArray(storeId, body, categoriesById)
    }, [])
  }

  async fetchDishesFilteredPage(input: {
    storeId?: string | null
    categoryName?: string | null
    searchQuery?: string | null
    selectedTags?: string[]
    recommendedOnly?: boolean
    onSaleOnly?: boolean
    minPrice?: number | null
    maxPrice?: number | null
    hiddenOnly?: boolean
    includeHidden?: boolean
    sortMode?: string | null
    limit?: number
    offset?: number
  } = {}): Promise<DemoDish[]> {
    const storeId = this.context.requireStoreId(input.storeId)
    const categoriesById = await this.fetchCategoryMap(storeId, Boolean(input.includeHidden))
    if (input.includeHidden) {
      const [code, body] = await this.context.httpAuthPost(
        this.context.restUrl('rpc/ndjc_admin_catalog_page'),
        {
          p_store_id: storeId,
          p_category_name: input.categoryName?.trim() || null,
          p_search: input.searchQuery?.trim() || null,
          p_recommended: Boolean(input.recommendedOnly),
          p_on_sale: Boolean(input.onSaleOnly),
          p_hidden: Boolean(input.hiddenOnly),
          p_min_price: input.minPrice ?? null,
          p_max_price: input.maxPrice ?? null,
          p_sort: input.sortMode || 'Default',
          p_limit: Math.max(1, Math.min(input.limit || SHOWCASE_PAGE_SIZE.adminItems, 200)),
          p_offset: Math.max(0, input.offset || 0)
        },
        'return=representation',
        storeId
      )
      if (code < 200 || code > 299 || body == null) {
        throw new Error('Unable to load merchant items. Please retry.')
      }
      return this.parseDishesArray(storeId, body, categoriesById, true)
    }
    const categoryName = String(input.categoryName || '').trim()
    const searchQuery = String(input.searchQuery || '').trim()
    const selectedTags = Array.from(
      new Set(
        (input.selectedTags || [])
          .map(tag => String(tag || '').trim())
          .filter(Boolean)
      )
    )
    const minPrice = input.minPrice == null ? null : Number(input.minPrice)
    const maxPrice = input.maxPrice == null ? null : Number(input.maxPrice)
    const limit = Math.max(1, Math.min(Number(input.limit || SHOWCASE_PAGE_SIZE.homeDishes), 200))
    const offset = Math.max(0, Number(input.offset || 0))
    const categoryId = categoryName
      ? Array.from(categoriesById.values()).find(item => item.name.trim().toLowerCase() === categoryName.toLowerCase())?.id || null
      : null

    const sortMode = String(input.sortMode || '').trim()
    const shouldUseMerchantAuth = Boolean(input.includeHidden || input.hiddenOnly)
    const defaultOrder = sortMode === 'NameAsc' ? 'order=name.asc.nullslast,id.asc'
      : sortMode === 'NameDesc' ? 'order=name.desc.nullslast,id.asc'
      : 'order=created_at.asc.nullslast,id.asc'
    const needsEffectivePricePass = Boolean(
      input.onSaleOnly ||
      minPrice != null ||
      maxPrice != null ||
      sortMode === 'PriceAsc' ||
      sortMode === 'PriceDesc'
    )

    const searchOrQuery = searchQuery
      ? [
          `name.ilike.*${searchQuery}*`
        ].join(',')
      : ''

    const baseQueryParts = [
      'select=*',
      `store_id=${this.context.encodeEq(storeId)}`,
      input.includeHidden ? '' : `hidden=${this.context.encodeEq('false')}`,
      input.hiddenOnly ? `hidden=${this.context.encodeEq('true')}` : '',
      categoryId ? `category_id=${this.context.encodeEq(categoryId)}` : '',
      input.recommendedOnly ? `recommended=${this.context.encodeEq('true')}` : '',
      selectedTags.length ? `tags=cs.${this.context.urlEncode(JSON.stringify(selectedTags))}` : '',
      searchOrQuery ? `or=(${encodeURIComponent(searchOrQuery)})` : ''
    ].filter(Boolean)

    return this.context.executeOnce('fetchDishesFilteredPage', async () => {
      if (!needsEffectivePricePass) {
        const query = [
          ...baseQueryParts,
          defaultOrder,
          `limit=${limit}`,
          `offset=${offset}`
        ].join('&')

        const url = this.context.buildSelectUrl(this.context.dishesTable(), query)
        const [code, body] = shouldUseMerchantAuth
          ? await this.context.httpAuthGet(url, storeId)
          : await this.context.httpGet(url, storeId)

        if (code < 200 || code > 299) return []

        return this.parseDishesArray(storeId, body, categoriesById)
      }

      const pageSize = 200
      const maxRows = 5000
      const rawRows: Record<string, unknown>[] = []
      let rawOffset = 0

      while (rawOffset < maxRows) {
        const query = [
          ...baseQueryParts,
          defaultOrder,
          `limit=${pageSize}`,
          `offset=${rawOffset}`
        ].join('&')

        const url = this.context.buildSelectUrl(this.context.dishesTable(), query)
        const [code, body] = shouldUseMerchantAuth
          ? await this.context.httpAuthGet(url, storeId)
          : await this.context.httpGet(url, storeId)

        if (code < 200 || code > 299) break

        const rows = this.context.parseObjectArray(body)
        rawRows.push(...rows)

        if (rows.length < pageSize) break

        rawOffset += rows.length
      }

      const effectivePriceOf = (row: Record<string, unknown>): number => {
        const originalPrice = jsonNumber(row, 'original_price', jsonNumber(row, 'price', 0))
        const discountPrice = jsonNullableNumber(row, 'discount_price')
        const hasValidDiscount = discountPrice != null &&
          Number.isFinite(discountPrice) &&
          discountPrice > 0 &&
          originalPrice > 0 &&
          discountPrice < originalPrice

        return hasValidDiscount ? discountPrice : originalPrice
      }

      const hasRealDiscount = (row: Record<string, unknown>): boolean => {
        const originalPrice = jsonNumber(row, 'original_price', jsonNumber(row, 'price', 0))
        const discountPrice = jsonNullableNumber(row, 'discount_price')

        return discountPrice != null &&
          Number.isFinite(discountPrice) &&
          discountPrice > 0 &&
          originalPrice > 0 &&
          discountPrice < originalPrice
      }

      const filteredRows = rawRows.filter(row => {
        const effectivePrice = effectivePriceOf(row)

        if (input.onSaleOnly && !hasRealDiscount(row)) return false
        if (minPrice != null && Number.isFinite(minPrice) && effectivePrice < minPrice) return false
        if (maxPrice != null && Number.isFinite(maxPrice) && effectivePrice > maxPrice) return false

        return true
      })

      const sortedRows = filteredRows.slice().sort((left, right) => {
        const leftRow: Record<string, unknown> = (left && typeof left === 'object') ? left : {}
        const rightRow: Record<string, unknown> = (right && typeof right === 'object') ? right : {}

        if (sortMode === 'NameAsc' || sortMode === 'NameDesc') return 0

        if (sortMode === 'PriceAsc') {
          const priceDiff = effectivePriceOf(leftRow) - effectivePriceOf(rightRow)
          if (priceDiff !== 0) return priceDiff
        }

        if (sortMode === 'PriceDesc') {
          const priceDiff = effectivePriceOf(rightRow) - effectivePriceOf(leftRow)
          if (priceDiff !== 0) return priceDiff
        }

        const leftCreatedAtMillis = parseIsoMillis(String(leftRow['created_at'] || '')) ?? 0
        const rightCreatedAtMillis = parseIsoMillis(String(rightRow['created_at'] || '')) ?? 0
        const createdDiff = leftCreatedAtMillis - rightCreatedAtMillis

        if (createdDiff !== 0) return createdDiff

        return jsonString(leftRow, 'id').localeCompare(jsonString(rightRow, 'id'))
      })

      const pageRows = sortedRows.slice(offset, offset + limit)
      const pageBody = JSON.stringify(pageRows)

      return this.parseDishesArray(storeId, pageBody, categoriesById)
    }, [])
  }

  async fetchDishFilterRows(input: {
    storeId?: string | null
    includeHidden?: boolean
    hiddenOnly?: boolean
    limit?: number
  } = {}): Promise<CloudDishFilterRow[]> {
    const storeId = this.context.requireStoreId(input.storeId)
    const pageSize = Math.max(1, Math.min(Number(input.limit || 500), 1000))
    const maxRows = 5000
    const shouldUseMerchantAuth = Boolean(input.includeHidden || input.hiddenOnly)
    const categoriesById = await this.fetchCategoryMap(storeId)

    return this.context.executeOnce('fetchDishFilterRows', async () => {
      const result: CloudDishFilterRow[] = []
      let offset = 0

      while (offset < maxRows) {
        const query = [
          'select=category_id,tags',
          `store_id=${this.context.encodeEq(storeId)}`,
          input.includeHidden ? '' : `hidden=${this.context.encodeEq('false')}`,
          input.hiddenOnly ? `hidden=${this.context.encodeEq('true')}` : '',
          'order=created_at.asc.nullslast,id.asc',
          `limit=${pageSize}`,
          `offset=${offset}`
        ].filter(Boolean).join('&')

        const url = this.context.buildSelectUrl(this.context.dishesTable(), query)
        const [code, body] = shouldUseMerchantAuth
          ? await this.context.httpAuthGet(url, storeId)
          : await this.context.httpGet(url, storeId)

        if (code < 200 || code > 299) break

        const rows = this.context.parseObjectArray(body)

        rows.forEach(row => {
          const categoryId = jsonNullableString(row, 'category_id')

          result.push({
            categoryName: categoryId ? categoriesById.get(categoryId)?.name || null : null,
            tags: parseStringArray(row.tags)
          })
        })

        if (rows.length < pageSize) break

        offset += rows.length
      }

      return result
    }, [])
  }

  async getCategoryIdByName(storeIdInput: string | null | undefined, nameInput: string): Promise<string | null> {
    const name = String(nameInput || '').trim()
    if (!name) return null

    const lowerName = name.toLowerCase()
    const categories = await this.fetchCategories(storeIdInput)
    return categories.find(item => item.name.trim().toLowerCase() === lowerName)?.id || null
  }

  async hasAnyDishReferencingCategoryId(storeIdInput: string | null | undefined, categoryIdInput: string): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const categoryId = String(categoryIdInput || '').trim()
    if (!categoryId) return false

    const query = [
      'select=id',
      `store_id=${this.context.encodeEq(storeId)}`,
      `category_id=${this.context.encodeEq(categoryId)}`,
      'limit=1'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.dishesTable(), query)

    return this.context.executeOnce('hasAnyDishReferencingCategoryId', async () => {
      const [code, body] = await this.context.httpGet(url, storeId)
      if (code < 200 || code > 299) return false
      return this.context.parseObjectArray(body).length > 0
    }, false)
  }

  async mutateCategory(input: {
    storeId: string
    action: 'create' | 'rename' | 'delete'
    categoryId?: string | null
    expectedName?: string | null
    name?: string | null
  }): Promise<CategoryMutationResult> {
    const storeId = this.context.requireStoreId(input.storeId)
    const [code, body] = await this.context.httpAuthPost(this.context.restUrl('rpc/ndjc_mutate_category'), {
      p_store_id: storeId,
      p_action: input.action,
      p_category_id: input.categoryId || null,
      p_expected_name: input.expectedName ?? null,
      p_name: input.name ?? null
    }, null, storeId)
    let payload: Record<string, unknown> = {}
    try { payload = JSON.parse(body || '{}') as Record<string, unknown> } catch { /* Invalid response */ }
    if (code >= 200 && code < 300) {
      const category = this.parseCategory(payload)
      if (category.id && category.name) return {
        ok: true, category, reason: null, errorCode: code, errorBody: null, errorMessage: null
      }
      return { ok: false, category: null, reason: 'uncertain', errorCode: code, errorBody: body,
        errorMessage: 'Unable to confirm the category change. Refresh before retrying.' }
    }
    const sqlCode = String(payload.code || '')
    const reason = sqlCode === '23503' ? 'in_use'
      : sqlCode === '23505' ? 'duplicate'
        : sqlCode === '40001' || sqlCode === 'P0002' ? 'stale'
          : code === 0 || code >= 500 ? 'uncertain' : 'failed'
    const errorMessage = reason === 'in_use' ? 'This category still has items. Remove or move them first.'
      : reason === 'duplicate' ? 'A category with this name already exists.'
        : reason === 'stale' ? 'Categories changed on another device. Refresh and try again.'
          : reason === 'uncertain' ? 'Unable to confirm the category change. Refresh before retrying.'
            : buildCategoryWriteErrorMessage('Update category', code, body)
    return { ok: false, category: null, reason, errorCode: code, errorBody: body, errorMessage }
  }

  async ensureCategoryExists(storeIdInput: string | null | undefined, nameInput: string): Promise<CategoryWriteResult> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const name = String(nameInput || '').trim()

    if (!name) {
      return {
        ok: false,
        errorMessage: 'Add category failed. Category name is blank.',
        errorCode: 0,
        errorBody: null
      }
    }

    const existingId = await this.getCategoryIdByName(storeId, name)
    if (existingId) {
      return {
        ok: true,
        errorMessage: null,
        errorCode: 200,
        errorBody: null
      }
    }

    const categories = await this.fetchCategories(storeId)
    const nextSortOrder = categories.reduce((max, item) => {
      const sortOrder = Number(item.sortOrder)

      return Number.isFinite(sortOrder) ? Math.max(max, sortOrder) : max
    }, 0) + 1

    const payload: Record<string, ShowcaseRepositoryJson> = {
      id: createUuidLikeId(),
      store_id: storeId,
      name,
      name_i18n: buildI18nValue({
        default: name
      }),
      sort_order: nextSortOrder
    }

    const url = this.context.restUrl(this.context.categoriesTable())
    const [code, body] = await this.context.httpAuthPost(url, payload, 'return=representation', storeId)
    const ok = code >= 200 && code <= 299
    if (!ok && code === 409 && await this.getCategoryIdByName(storeId, name)) {
      return { ok: true, errorMessage: null, errorCode: 200, errorBody: null }
    }

    return {
      ok,
      errorMessage: ok ? null : buildCategoryWriteErrorMessage('Add category', code, body),
      errorCode: code,
      errorBody: body
    }
  }

  async resolveOrCreateCategoryId(storeIdInput: string | null | undefined, categoryNameInput: string | null | undefined): Promise<string | null> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const categoryName = String(categoryNameInput || '').trim()
    if (!categoryName) return null

    const lowerCategoryName = categoryName.toLowerCase()
    const existing = await this.fetchCategories(storeId)
    const matched = existing.find(item => item.name.trim().toLowerCase() === lowerCategoryName)
    if (matched) return matched.id

    const nextSortOrder = existing.reduce((max, item) => {
      const sortOrder = Number(item.sortOrder)

      return Number.isFinite(sortOrder) ? Math.max(max, sortOrder) : max
    }, 0) + 1

    const payload: Record<string, ShowcaseRepositoryJson> = {
      id: createUuidLikeId(),
      store_id: storeId,
      name: categoryName,
      name_i18n: buildI18nValue({
        default: categoryName
      }),
      sort_order: nextSortOrder
    }

    const url = this.context.restUrl(`${this.context.categoriesTable()}?select=id,store_id,name,name_i18n,sort_order`)
    const [code, body] = await this.context.httpAuthPost(url, payload, 'return=representation', storeId)

    if (code < 200 || code > 299) {
      this.context.recordUpsertResult(code, body)
      return null
    }

    const row = this.context.parseFirstObject(body)
    if (!row) return null

    return jsonString(row, 'id') || null
  }

  async replaceDishImages(input: {
    storeId: string
    dishId: string
    imageUrls: string[]
  }): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    const dishId = String(input.dishId || '').trim()
    if (!dishId) return false

    const deleteUrl = this.context.restUrl(
      `${this.context.dishImagesTable()}?store_id=${this.context.encodeEq(storeId)}&dish_id=${this.context.encodeEq(dishId)}`
    )
    const [deleteCode, deleteBody] = await this.context.httpAuthDelete(deleteUrl, storeId)

    if (deleteCode < 200 || deleteCode > 299) {
      this.context.recordDeleteResult(deleteCode, deleteBody)
      return false
    }

    const rows = input.imageUrls
      .map(url => String(url || '').trim())
      .filter(Boolean)
      .map((url, index) => ({
        dish_id: dishId,
        store_id: storeId,
        image_url: url,
        sort_order: index + 1
      }))

    if (!rows.length) return true

    const insertUrl = this.context.restUrl(this.context.dishImagesTable())
    const [insertCode, insertBody] = await this.context.httpAuthPost(insertUrl, rows, 'return=minimal', storeId)

    this.context.recordDishImageUploadResult(insertCode, insertBody)

    return insertCode >= 200 && insertCode <= 299
  }

  async deleteDishImageByUrl(storeIdInput: string | null | undefined, imageUrlInput: string): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const imageUrl = String(imageUrlInput || '').trim()
    let bucket = ''
    let objectPath = ''
    try {
      const parsedUrl = new URL(imageUrl)
      const path = parsedUrl.pathname
      const marker = '/storage/v1/object/'
      const index = path.indexOf(marker)
      if (index < 0) return false
      const parts = path.slice(index + marker.length).split('/').filter(Boolean)
      if (parts[0] === 'public' || parts[0] === 'authenticated') parts.shift()
      bucket = decodeURIComponent(parts.shift() || '')
      objectPath = decodeURIComponent(parts.join('/'))
      if (parsedUrl.origin !== new URL(this.context.storageObjectUrl(bucket, objectPath)).origin) return false
    } catch {
      return false
    }
    if (bucket !== this.context.dishImagesBucket() || !objectPath ||
        !objectPath.startsWith(`${normalizePathPart(storeId)}/`)) {
      this.context.recordDeleteResult(403, 'Storage object does not belong to current store.')
      return false
    }
    const [code, body] = await this.context.removeStorageObject(bucket, objectPath, storeId)
    this.context.recordDeleteResult(code, body)
    return code >= 200 && code <= 299
  }

  async upsertDishFromDemo(storeIdInput: string | null | undefined, dish: DemoDish, guard?: {
    expectedUpdatedAt: number | null; categoryId: string; nameChanged: boolean; descriptionChanged: boolean
  }): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    if (!guard) return false
    const payload = {
      ...this.demoDishToCloudPayload(storeId, dish, guard.categoryId),
      expected_updated_at: guard.expectedUpdatedAt,
      name_changed: guard.nameChanged,
      description_changed: guard.descriptionChanged,
      edit_language: resolveShowcaseDisplayLanguage()
    }
    const url = this.context.restUrl('rpc/ndjc_save_catalog_item')
    const [code, body] = await this.context.httpAuthPost(url, {
      p_store_id: storeId,
      p_dish: payload,
      p_category_name: String(dish.category || '').trim(),
      p_image_urls: dish.imageUrls || []
    }, 'return=representation', storeId)
    this.context.recordUpsertResult(code, body)
    return code >= 200 && code <= 299 && (body === 'true' || body === '"true"')
  }

  async upsertDishSchemeA(input: {
    storeId?: string | null
    dishId?: string | null
    name: string
    description?: string | null
    categoryName?: string | null
    originalPrice: number
    discountPrice?: number | null
    isRecommended?: boolean
    isSoldOut?: boolean
    isHidden?: boolean
    imageUrls?: string[]
    tags?: string[]
    externalLink?: string | null
  }): Promise<string | null> {
    const storeId = this.context.requireStoreId(input.storeId)
    const dishId = String(input.dishId || '').trim() || createUuidLikeId()
    const categoryId = await this.resolveOrCreateCategoryId(storeId, input.categoryName || null)

    const name = String(input.name || 'Untitled item').trim()
    const description = String(input.description || '').trim()

    const payload: Record<string, ShowcaseRepositoryJson> = {
      id: dishId,
      store_id: storeId,
      name,
      name_i18n: buildI18nValue({
        default: name
      }),
      description,
      description_i18n: buildI18nValue({
        default: description
      }),
      category_id: categoryId,
      price: Number(input.originalPrice || 0),
      discount_price: input.discountPrice == null ? null : Number(input.discountPrice || 0),
      recommended: Boolean(input.isRecommended),
      sold_out: Boolean(input.isSoldOut),
      hidden: Boolean(input.isHidden),
      tags: input.tags || [],
      external_link: input.externalLink || null,
      updated_at: Date.now()
    }

    const url = this.context.restUrl(this.context.dishesTable())
    const [code, body] = await this.context.httpAuthPost(url, payload, 'resolution=merge-duplicates,return=representation', storeId)

    this.context.recordUpsertResult(code, body)

    if (code < 200 || code > 299) return null

    await this.replaceDishImages({
      storeId,
      dishId,
      imageUrls: input.imageUrls || []
    })

    return dishId
  }

  async deleteDishById(storeIdInput: string | null | undefined, dishIdInput: string, expectedUpdatedAt?: number): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const id = dishIdInput.trim()
    if (!id || expectedUpdatedAt == null) return false
    const [code, body] = await this.context.httpAuthPost(
      this.context.restUrl('rpc/ndjc_delete_catalog_item'),
      { p_store_id: storeId, p_id: id, p_expected_updated_at: expectedUpdatedAt },
      'return=representation', storeId
    )
    this.context.recordDeleteResult(code, body)
    return code >= 200 && code < 300 && (body === 'true' || body === '"true"')
  }

  async deleteCategoryByName(storeIdInput: string | null | undefined, categoryNameInput: string): Promise<CategoryWriteResult> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const categoryName = String(categoryNameInput || '').trim()

    if (!categoryName) {
      return {
        ok: false,
        errorMessage: 'Category name is required.',
        errorCode: 0,
        errorBody: null
      }
    }

    const categoryId = await this.getCategoryIdByName(storeId, categoryName)

    if (!categoryId) {
      return {
        ok: true,
        errorMessage: null,
        errorCode: 200,
        errorBody: null
      }
    }

    const url = this.context.restUrl(
      `${this.context.categoriesTable()}?store_id=${this.context.encodeEq(storeId)}&id=${this.context.encodeEq(categoryId)}`
    )

    const [code, body] = await this.context.httpAuthDelete(url, storeId)

    const ok = code >= 200 && code <= 299

    return {
      ok,
      errorMessage: ok ? null : buildCategoryWriteErrorMessage('Delete category', code, body),
      errorCode: code,
      errorBody: body
    }
  }

  async renameCategoryById(input: {
    storeId: string
    categoryId: string
    newName: string
  }): Promise<CategoryWriteResult> {
    const storeId = this.context.requireStoreId(input.storeId)
    const categoryId = String(input.categoryId || '').trim()
    const newName = String(input.newName || '').trim()

    if (!storeId || !categoryId || !newName) {
      return {
        ok: false,
        errorMessage: 'Category store id, id, and name are required.',
        errorCode: 0,
        errorBody: null
      }
    }

    const url = this.context.restUrl(
      `${this.context.categoriesTable()}?id=${this.context.encodeEq(categoryId)}&store_id=${this.context.encodeEq(storeId)}`
    )

    const [code, body] = await this.context.httpAuthPatch(url, {
      name: newName,
      name_i18n: buildI18nValue({
        default: newName
      })
    }, 'return=representation', storeId)

    const ok = code >= 200 && code <= 299

    return {
      ok,
      errorMessage: ok ? null : buildCategoryWriteErrorMessage('Rename category', code, body),
      errorCode: code,
      errorBody: body
    }
  }

  async reorderCategories(input: {
    storeId: string
    expectedIds: string[]
    orderedIds: string[]
  }): Promise<CategoryWriteResult> {
    const storeId = this.context.requireStoreId(input.storeId)
    const [code, body] = await this.context.httpAuthPost(this.context.restUrl('rpc/ndjc_reorder_categories'), {
      p_store_id: storeId,
      p_expected_ids: input.expectedIds,
      p_ordered_ids: input.orderedIds
    }, null, storeId)
    const ok = code >= 200 && code <= 299
    return {
      ok,
      errorMessage: ok ? null : buildCategoryWriteErrorMessage('Update category order', code, body),
      errorCode: code,
      errorBody: body
    }
  }

  async setCategorySortOrder(input: {
    storeId: string
    categoryId: string
    sortOrder: number
  }): Promise<CategoryWriteResult> {
    const storeId = this.context.requireStoreId(input.storeId)
    const categoryId = String(input.categoryId || '').trim()
    const sortOrder = Number(input.sortOrder || 0)

    if (!storeId || !categoryId || !Number.isFinite(sortOrder)) {
      return {
        ok: false,
        errorMessage: 'Category store id, id, and sort order are required.',
        errorCode: 0,
        errorBody: null
      }
    }

    const url = this.context.restUrl(
      `${this.context.categoriesTable()}?id=${this.context.encodeEq(categoryId)}&store_id=${this.context.encodeEq(storeId)}`
    )

    const [code, body] = await this.context.httpAuthPatch(url, {
      sort_order: sortOrder
    }, 'return=representation', storeId)

    const ok = code >= 200 && code <= 299

    return {
      ok,
      errorMessage: ok ? null : buildCategoryWriteErrorMessage('Update category order', code, body),
      errorCode: code,
      errorBody: body
    }
  }

  async uploadDishImageBytes(input: UploadBytesInput): Promise<string | null> {
    const path = this.context.buildStorageUploadPath(input)
    const bucket = this.context.dishImagesBucket()
    const url = this.context.storageObjectUrl(bucket, path)

    const [code, body] = await this.context.httpAuthPutBytes(
      url,
      input.bytes,
      input.contentType,
      input.storeId
    )

    this.context.recordDishImageUploadResult(code, body)

    if (code < 200 || code > 299) return null

    return this.context.buildStoragePublicObjectUrl(bucket, path)
  }

  async incrementDishClickCount(
  storeIdInput: string | null | undefined,
  dishIdInput: string
): Promise<boolean> {
  const storeId = this.context.requireStoreId(storeIdInput)
  const dishId = String(dishIdInput || '').trim()

  if (!dishId) return false

  const url = this.context.restUrl('rpc/ndjc_inc_dish_click_count')
  const [code, body] = await this.context.httpPost(url, {
    p_store_id: storeId,
    p_dish_id: dishId
  }, null, storeId)

  this.context.recordUpsertResult(code, body)

  return code >= 200 && code <= 299
}
}