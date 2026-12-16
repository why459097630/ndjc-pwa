import { CatalogRepository } from './domains/catalogRepository'
import { isMerchantAuthExpiredResponse, requestWithMerchantAuth } from './shared/authHelpers'
import type {
  DemoDish,
  ShowcaseImageVariants,
  ShowcaseRepositoryHttpResult,
  ShowcaseRepositoryJson,
  ShowcaseRepositoryRequestOptions,
  CloudCategory,
  CloudDish,
  CloudDishFilterRow,
  CloudStoreProfile,
  CloudStorePwaProfile,
  CloudAnnouncement,
  CloudAppointmentSettings,
  CloudAppointmentRequest,
  CloudAppointmentFilterRow,
  MerchantAuthSession,
  MerchantStoreMembership,
  MerchantBinding,
  CloudStoreServiceStatus,
  CategoryWriteResult,
  PushDeviceAudience,
  PushDeviceUpsert,
  PushDeviceUnregister,
  PushRequestActor,
  ChatConversation,
  ChatMessage,
  ChatThreadSummary,
  UploadBytesInput,
  RepositoryConfigInput,
  RepositoryTableNames,
  RepositoryBucketNames,
  RepositoryEdgeFunctionNames,
  AuthRequestKind
} from './showcaseRepositoryCommon'
import {
  SHOWCASE_BUCKETS,
  SHOWCASE_EDGE_FUNCTIONS,
  SHOWCASE_PAGE_SIZE,
  SHOWCASE_TABLES,
  resolveShowcaseSupabaseAnonKey,
  resolveShowcaseSupabaseUrl,
  StoreScopedCloudClient,
  getFreshShowcaseAccessToken,
  refreshShowcaseAuthSession,
  requireFreshShowcaseAccessToken,
  signInShowcaseAuthWithPassword,
  signOutShowcaseAuth,
  buildI18nValue,
  jsonRecord,
  pickI18nText,
  normalizePushAudience,
  isSupportedPushAudience,
  normalizePushActor,
  DEFAULT_TABLES,
  DEFAULT_BUCKETS,
  DEFAULT_EDGE_FUNCTIONS,
  readEnv,
  resolveSupabaseUrl,
  resolveSupabaseAnonKey,
  LOCAL_DEVELOPMENT_STORE_ID,
  canUseDevelopmentDefaultStoreId,
  normalizeStoreId,
  ensureLeadingSlash,
  trimSlashes,
  normalizePathPart,
  appendQuery,
  nowMillis,
  nowSeconds,
  safeParseJsonObject,
  safeParseJsonArray,
  jsonString,
  jsonNullableString,
  createUuidLikeId,
  jsonNumber,
  jsonBoolean,
  parseStringArray,
  parseCloudImageVariants,
  normalizePushNotificationImageUrl,
  pickCloudStorePwaPushIconUrl,
  pickCloudStorePwaAppName,
  pushBadgeUrlForPushType,
  isCloudImageVariantSchemaError,
  stripCloudImageVariantColumns,
  parseIsoMillis,
  formatIsoUtcMillis,
  buildRawArrayBody,
  isRawArrayPayload,
  stringifyRequestBody,
  decodeJwtPayload,
  tokenExpiresAt
} from './showcaseRepositoryCommon'
function resolveCurrentPushAppOrigin(): string {
  if (typeof window === 'undefined') return ''

  return String(window.location.origin || '').trim()
}

function resolvePushEnvironmentFromOrigin(originInput: string): string {
  const origin = String(originInput || '').trim()

  if (!origin) return ''

  try {
    const hostname = new URL(origin).hostname.toLowerCase()

    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0'
    ) {
      return 'development'
    }

    if (hostname.endsWith('.vercel.app')) {
      return 'preview'
    }

    return 'production'
  } catch {
    return ''
  }
}
export class ShowcaseCloudRepository {
  private readonly supabaseUrl: string
  private readonly supabaseAnonKey: string
  private readonly edgeFunctionBaseUrl: string
  private readonly defaultStoreId: string | null
  private readonly tables: RepositoryTableNames
  private readonly buckets: RepositoryBucketNames
  private readonly edgeFunctions: RepositoryEdgeFunctionNames
  private readonly scopedCloud: StoreScopedCloudClient
  private readonly catalogRepository: CatalogRepository

  private merchantSession: MerchantAuthSession | null = null

  lastUpsertCode: number | null = null
  lastUpsertBody: string | null = null

  lastAnnouncementUpsertCode: number | null = null
  lastAnnouncementUpsertBody: string | null = null

  lastAnnouncementPushCode: number | null = null
  lastAnnouncementPushBody: string | null = null

  lastMerchantAuthCode: number | null = null
  lastMerchantAuthBody: string | null = null

  lastMerchantBindingCode: number | null = null
  lastMerchantBindingBody: string | null = null

  lastDeleteCode: number | null = null
  lastDeleteBody: string | null = null

  lastDishImageUploadCode: number | null = null
  lastDishImageUploadBody: string | null = null

  lastStoreImageUploadCode: number | null = null
  lastStoreImageUploadBody: string | null = null

  lastReadFailureAt = 0
  lastReadFailureLabel: string | null = null
  lastReadFailureMessage: string | null = null
  lastReadFailureUrl: string | null = null

  constructor(config: RepositoryConfigInput = {}) {
    this.supabaseUrl = resolveSupabaseUrl(config.supabaseUrl)
    this.supabaseAnonKey = resolveSupabaseAnonKey(config.supabaseAnonKey)
    this.edgeFunctionBaseUrl = (config.edgeFunctionBaseUrl || this.supabaseUrl).replace(/\/+$/, '')
    this.defaultStoreId = config.defaultStoreId || null

    this.tables = {
      ...DEFAULT_TABLES,
      ...(config.tables || {})
    }

    this.buckets = {
      ...DEFAULT_BUCKETS,
      ...(config.buckets || {})
    }

    this.edgeFunctions = {
      ...DEFAULT_EDGE_FUNCTIONS,
      ...(config.edgeFunctions || {})
    }

    this.scopedCloud = new StoreScopedCloudClient({
      supabaseUrl: this.supabaseUrl,
      supabaseAnonKey: this.supabaseAnonKey,
      edgeFunctionBaseUrl: this.edgeFunctionBaseUrl,
      defaultStoreId: this.defaultStoreId
    })
    this.catalogRepository = new CatalogRepository({
      buildSelectUrl: (...args) => this.buildSelectUrl(...args),
      buildStoragePublicObjectUrl: (...args) => this.buildStoragePublicObjectUrl(...args),
      buildStorageUploadPath: (...args) => this.buildStorageUploadPath(...args),
      categoriesTable: (...args) => this.categoriesTable(...args),
      dishImagesBucket: (...args) => this.dishImagesBucket(...args),
      dishImagesTable: (...args) => this.dishImagesTable(...args),
      dishesTable: (...args) => this.dishesTable(...args),
      encodeEq: (...args) => this.encodeEq(...args),
      executeOnce: (...args) => this.executeOnce(...args),
      httpAuthDelete: (...args) => this.httpAuthDelete(...args),
      httpAuthGet: (...args) => this.httpAuthGet(...args),
      httpAuthPatch: (...args) => this.httpAuthPatch(...args),
      httpAuthPost: (...args) => this.httpAuthPost(...args),
      httpAuthPutBytes: (...args) => this.httpAuthPutBytes(...args),
      httpGet: (...args) => this.httpGet(...args),
      httpPost: (...args) => this.httpPost(...args),
      parseFirstObject: (...args) => this.parseFirstObject(...args),
      parseObjectArray: (...args) => this.parseObjectArray(...args),
      requireStoreId: (...args) => this.requireStoreId(...args),
      restUrl: (...args) => this.restUrl(...args),
      storageObjectUrl: (...args) => this.storageObjectUrl(...args),
      urlEncode: (...args) => this.urlEncode(...args),
      recordUpsertResult: (code, body) => {
        this.lastUpsertCode = code
        this.lastUpsertBody = body
      },
      recordDeleteResult: (code, body) => {
        this.lastDeleteCode = code
        this.lastDeleteBody = body
      },
      recordDishImageUploadResult: (code, body) => {
        this.lastDishImageUploadCode = code
        this.lastDishImageUploadBody = body
      }
    })
  }

  private markReadFailure(input: {
    label: string
    message: string
    url?: string | null
  }): void {
    this.lastReadFailureAt = Date.now()
    this.lastReadFailureLabel = input.label
    this.lastReadFailureMessage = input.message
    this.lastReadFailureUrl = input.url || null
  }

  get currentMerchantSession(): MerchantAuthSession | null {
    return this.merchantSession
  }

  setMerchantSession(session: MerchantAuthSession | null): void {
    this.merchantSession = session
  }

  clearMerchantSession(): void {
    this.merchantSession = null
  }

  private requireStoreId(storeId: string | null | undefined): string {
    return normalizeStoreId(storeId, this.defaultStoreId)
  }

  private dishesTable(): string {
    return this.tables.dishes || 'dishes'
  }

  private dishImagesTable(): string {
    return this.tables.dishImages || 'dish_images'
  }

  private categoriesTable(): string {
    return this.tables.categories || 'categories'
  }

  private storeProfileTable(): string {
    return this.tables.storeProfiles || 'store_profiles'
  }

  private storePwaProfileTable(): string {
    return this.tables.storePwaProfiles || 'store_pwa_profiles'
  }

  private pushDevicesTable(): string {
    return this.tables.pushDevices || 'push_devices'
  }

  private announcementsTable(): string {
    return this.tables.announcements || 'announcements'
  }

  private appointmentSettingsTable(): string {
    return this.tables.appointmentSettings || 'appointment_settings'
  }

  private appointmentRequestsTable(): string {
    return this.tables.appointmentRequests || 'appointment_requests'
  }

  private storesTable(): string {
    return this.tables.stores || 'stores'
  }

  private chatConversationsTable(): string {
    return this.tables.chatConversations || 'chat_conversations'
  }

  private chatMessagesTable(): string {
    return this.tables.chatMessages || 'chat_messages'
  }

  private chatThreadSummariesView(): string {
    return this.tables.chatThreadSummariesView || 'chat_thread_summaries'
  }

  private merchantStoreMembershipsTable(): string {
    return this.tables.merchantStoreMemberships || 'merchant_store_memberships'
  }

  private dishImagesBucket(): string {
    return this.buckets.dishImages || 'dish-images'
  }

  private storeImagesBucket(): string {
    return this.buckets.storeImages || 'store-images'
  }

  private announcementImagesBucket(): string {
    return this.buckets.announcementImages || 'announcement-images'
  }

  private chatImagesBucket(): string {
    return this.buckets.chatImages || 'chat-images'
  }

  private restUrl(path: string): string {
    return this.scopedCloud.restUrl(path)
  }

  private authUrl(path: string): string {
    return this.scopedCloud.authUrl(path)
  }

  private storageObjectUrl(bucket: string, path: string): string {
    return this.scopedCloud.storageObjectUrl(bucket, path)
  }

  private storagePublicUrl(bucket: string, path: string): string {
    return this.scopedCloud.storagePublicObjectUrl(bucket, path)
  }

  private functionUrl(name: string): string {
    return this.scopedCloud.functionUrl(name)
  }

  private urlEncode(value: string): string {
    return encodeURIComponent(value)
  }

  private encodeEq(value: string): string {
    return encodeURIComponent(`eq.${value}`)
  }

  private encodeIlike(value: string): string {
    return encodeURIComponent(`*${value}*`)
  }

  private async request(url: string, options: ShowcaseRepositoryRequestOptions = {}): Promise<ShowcaseRepositoryHttpResult> {
    try {
      return await this.scopedCloud.request(url, options)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Network error')

      if ((options.method || 'GET') === 'GET') {
        this.markReadFailure({
          label: 'request',
          message,
          url
        })
      }

      return {
        code: 0,
        body: message,
        headers: new Headers()
      }
    }
  }

  private async httpGet(
    url: string,
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    const result = await this.request(url, {
      method: 'GET',
      scopeStoreId,
      scopeClientId
    })
    return [result.code, result.body]
  }

  private async httpPost(
    url: string,
    body: ShowcaseRepositoryJson | string,
    prefer: string | null = 'return=representation',
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    const result = await this.request(url, {
      method: 'POST',
      body,
      prefer,
      scopeStoreId,
      scopeClientId
    })
    return [result.code, result.body]
  }

  private async httpPatch(
    url: string,
    body: ShowcaseRepositoryJson | string,
    prefer: string | null = 'return=representation',
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    const result = await this.request(url, {
      method: 'PATCH',
      body,
      prefer,
      scopeStoreId,
      scopeClientId
    })
    return [result.code, result.body]
  }

  private async httpDelete(
    url: string,
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    const result = await this.request(url, {
      method: 'DELETE',
      prefer: 'return=minimal',
      scopeStoreId,
      scopeClientId
    })
    return [result.code, result.body]
  }

  private async httpPutBytes(
    url: string,
    bytes: Blob | ArrayBuffer | Uint8Array,
    contentType: string,
    authorization: string | null = null,
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    const result = await this.request(url, {
      method: 'PUT',
      body: bytes,
      contentType,
      authorization,
      scopeStoreId,
      scopeClientId,
      extraHeaders: {
        'x-upsert': 'true'
      }
    })
    return [result.code, result.body]
  }

  private async httpAuthPutBytes(
    url: string,
    bytes: Blob | ArrayBuffer | Uint8Array,
    contentType: string,
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    const result = await requestWithMerchantAuth(authorization => this.request(url, {
      method: 'PUT',
      body: bytes,
      contentType,
      authorization,
      scopeStoreId,
      scopeClientId,
      extraHeaders: {
        'x-upsert': 'true'
      }
    }))
    return [result.code, result.body]
  }

  isMerchantAuthExpired(code: number | null | undefined, body: string | null | undefined): boolean {
    return isMerchantAuthExpiredResponse(code, body)
  }

  private async httpAuthRequest(
    url: string,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    body: ShowcaseRepositoryJson | string | null = null,
    prefer: string | null = method === 'GET' ? null : 'return=representation',
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    const result = await requestWithMerchantAuth(authorization => this.request(url, {
      method,
      body,
      prefer,
      authorization,
      scopeStoreId,
      scopeClientId
    }))
    return [result.code, result.body]
  }

  private async httpAuthGet(
    url: string,
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    return this.httpAuthRequest(url, 'GET', null, null, scopeStoreId, scopeClientId)
  }

  private async httpAuthPost(
    url: string,
    body: ShowcaseRepositoryJson | string,
    prefer: string | null = 'return=representation',
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    return this.httpAuthRequest(url, 'POST', body, prefer, scopeStoreId, scopeClientId)
  }

  private async httpAuthPatch(
    url: string,
    body: ShowcaseRepositoryJson | string,
    prefer: string | null = 'return=representation',
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    return this.httpAuthRequest(url, 'PATCH', body, prefer, scopeStoreId, scopeClientId)
  }

  private async httpAuthDelete(
    url: string,
    scopeStoreId?: string | null,
    scopeClientId?: string | null
  ): Promise<[number, string | null]> {
    return this.httpAuthRequest(url, 'DELETE', null, 'return=minimal', scopeStoreId, scopeClientId)
  }

  private async executeOnce<T>(
    label: string,
    block: () => Promise<T>,
    fallback: T
  ): Promise<T> {
    try {
      return await block()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Cloud read failed.')
      console.warn(`[ShowcaseCloudRepository] ${label} failed`, error)
      this.markReadFailure({
        label,
        message
      })
      return fallback
    }
  }

  private parseObjectArray(body: string | null): Record<string, unknown>[] {
    const arr = safeParseJsonArray(body)
    return arr.filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Record<string, unknown>[]
  }

  private parseFirstObject(body: string | null): Record<string, unknown> | null {
    const arr = this.parseObjectArray(body)
    return arr[0] || safeParseJsonObject(body)
  }

  private buildSelectUrl(table: string, query: string): string {
    return this.restUrl(`${table}?${query}`)
  }

  private buildStorageUploadPath(input: UploadBytesInput): string {
    const safeStoreId = normalizePathPart(this.requireStoreId(input.storeId))
    const safePrefix = normalizePathPart(input.pathPrefix || 'uploads')
    const cleanFileName = normalizePathPart(input.fileName || `${createUuidLikeId()}.bin`)
    return `${safeStoreId}/${safePrefix}/${cleanFileName}`
  }

  private buildChatStorageUploadPath(input: UploadBytesInput): string {
    const safeStoreId = normalizePathPart(this.requireStoreId(input.storeId))
    const safeClientId = normalizePathPart(input.clientId || input.pathPrefix || 'client')
    const cleanFileName = normalizePathPart(input.fileName || `${createUuidLikeId()}.bin`)
    return `${safeStoreId}/${safeClientId}/${cleanFileName}`
  }

  private buildStoragePublicObjectUrl(bucket: string, path: string): string {
    return this.storagePublicUrl(bucket, path)
  }

  private formatIsoUtcMillis(value: number | null | undefined): string | null {
    return formatIsoUtcMillis(value)
  }

  private parseIsoMillis(value: unknown): number | null {
    return parseIsoMillis(value)
  }

  private parseStringArray(value: unknown): string[] {
    return parseStringArray(value)
  }

private parseStoreProfile(raw: Record<string, unknown>, storeIdFallback: string): CloudStoreProfile {
  const titleFallback = jsonString(raw, 'title', jsonString(raw, 'display_name', 'Showcase Store'))
  const subtitleFallback = jsonString(raw, 'subtitle', jsonString(raw, 'tagline', ''))
  const descriptionFallback = jsonString(raw, 'description')
  const addressFallback = jsonString(raw, 'address')
  const hoursFallback = jsonString(raw, 'hours', jsonString(raw, 'business_hours', ''))
  const businessStatusFallback = jsonString(raw, 'business_status')

  return {
    storeId: jsonString(raw, 'store_id', storeIdFallback),
    title: pickI18nText(jsonRecord(raw, 'title_i18n'), titleFallback),
    subtitle: pickI18nText(jsonRecord(raw, 'subtitle_i18n'), subtitleFallback),
    description: pickI18nText(jsonRecord(raw, 'description_i18n'), descriptionFallback),
    address: pickI18nText(jsonRecord(raw, 'address_i18n'), addressFallback),
    hours: pickI18nText(jsonRecord(raw, 'hours_i18n'), hoursFallback),
    mapUrl: jsonString(raw, 'map_url'),
    extraContactsJson: typeof raw.extra_contacts_json === 'string'
      ? raw.extra_contacts_json
      : JSON.stringify(raw.extra_contacts || []),
    servicesJson: typeof raw.services_json === 'string'
      ? raw.services_json
      : JSON.stringify(raw.services || []),
    coverUrl: jsonString(raw, 'cover_url'),
    logoUrl: jsonString(raw, 'logo_url'),
    coverImageVariants: parseCloudImageVariants(raw.cover_image_variants),
    logoImageVariants: parseCloudImageVariants(raw.logo_image_variants),
    businessStatus: pickI18nText(jsonRecord(raw, 'business_status_i18n'), businessStatusFallback),
    updatedAt: this.parseIsoMillis(raw.updated_at)
  }
}

private parseStorePwaProfile(raw: Record<string, unknown>, storeIdFallback: string): CloudStorePwaProfile {
  const appName = jsonString(raw, 'app_name', 'NDJC')
  const shortName = jsonString(raw, 'short_name', appName)

  return {
    storeId: jsonString(raw, 'store_id', storeIdFallback),
    appName,
    merchantEmail: jsonString(raw, 'merchant_email'),
    shortName,
    description: jsonString(raw, 'description', `${appName} official PWA app.`),
    notificationIconUrl: jsonString(raw, 'notification_icon_url'),
    icon192Url: jsonString(raw, 'icon_192_url'),
    icon512Url: jsonString(raw, 'icon_512_url'),
    maskable192Url: jsonString(raw, 'maskable_192_url'),
    maskable512Url: jsonString(raw, 'maskable_512_url'),
    appleTouchIconUrl: jsonString(raw, 'apple_touch_icon_url'),
    themeColor: jsonString(raw, 'theme_color', '#ffffff'),
    backgroundColor: jsonString(raw, 'background_color', '#ffffff'),
    updatedAt: this.parseIsoMillis(raw.updated_at)
  }
}

private storeProfilePayload(profile: CloudStoreProfile): Record<string, ShowcaseRepositoryJson> {
  return {
    store_id: profile.storeId,
    title: profile.title,
    title_i18n: buildI18nValue({
      default: profile.title
    }),
    subtitle: profile.subtitle,
    subtitle_i18n: buildI18nValue({
      default: profile.subtitle
    }),
    description: profile.description,
    description_i18n: buildI18nValue({
      default: profile.description
    }),
    address: profile.address,
    address_i18n: buildI18nValue({
      default: profile.address
    }),
    hours: profile.hours,
    hours_i18n: buildI18nValue({
      default: profile.hours
    }),
    map_url: profile.mapUrl,
    extra_contacts_json: profile.extraContactsJson || '[]',
    services_json: profile.servicesJson || '[]',
    cover_url: profile.coverUrl,
    logo_url: profile.logoUrl,
    cover_image_variants: profile.coverImageVariants || null,
    logo_image_variants: profile.logoImageVariants || null,
    business_status: profile.businessStatus,
    business_status_i18n: buildI18nValue({
      default: profile.businessStatus
    }),
    updated_at: new Date().toISOString()
  }
}
async fetchCategories(storeIdInput?: string | null): Promise<CloudCategory[]> {
    return this.catalogRepository.fetchCategories(storeIdInput)
  }

  async fetchCategoryMap(storeIdInput?: string | null): Promise<Map<string, CloudCategory>> {
    return this.catalogRepository.fetchCategoryMap(storeIdInput)
  }
  async fetchDishImagesByDishIds(
    storeIdInput: string | null | undefined,
    dishIds: string[]
  ): Promise<Map<string, string[]>> {
    return this.catalogRepository.fetchDishImagesByDishIds(storeIdInput, dishIds)
  }

  async enrichDishesWithImages(storeIdInput: string | null | undefined, dishes: CloudDish[]): Promise<CloudDish[]> {
    return this.catalogRepository.enrichDishesWithImages(storeIdInput, dishes)
  }

async fetchDishes(storeIdInput?: string | null): Promise<DemoDish[]> {
    return this.catalogRepository.fetchDishes(storeIdInput)
  }

  async fetchDishesPaged(input: {
    storeId?: string | null
    limit?: number
    offset?: number
  } = {}): Promise<DemoDish[]> {
    return this.catalogRepository.fetchDishesPaged(input)
  }

  async fetchDishesByIds(
    storeIdInput: string | null | undefined,
    dishIdsInput: string[]
  ): Promise<DemoDish[]> {
    return this.catalogRepository.fetchDishesByIds(storeIdInput, dishIdsInput)
  }

  async searchDishes(input: {
    storeId?: string | null
    query: string
    limit?: number
  }): Promise<DemoDish[]> {
    return this.catalogRepository.searchDishes(input)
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
    return this.catalogRepository.fetchDishesFilteredPage(input)
  }

  async fetchDishFilterRows(input: {
    storeId?: string | null
    includeHidden?: boolean
    hiddenOnly?: boolean
    limit?: number
  } = {}): Promise<CloudDishFilterRow[]> {
    return this.catalogRepository.fetchDishFilterRows(input)
  }

  async getCategoryIdByName(storeIdInput: string | null | undefined, nameInput: string): Promise<string | null> {
    return this.catalogRepository.getCategoryIdByName(storeIdInput, nameInput)
  }

  async hasAnyDishReferencingCategoryId(storeIdInput: string | null | undefined, categoryIdInput: string): Promise<boolean> {
    return this.catalogRepository.hasAnyDishReferencingCategoryId(storeIdInput, categoryIdInput)
  }

async ensureCategoryExists(storeIdInput: string | null | undefined, nameInput: string): Promise<CategoryWriteResult> {
    return this.catalogRepository.ensureCategoryExists(storeIdInput, nameInput)
  }
async resolveOrCreateCategoryId(storeIdInput: string | null | undefined, categoryNameInput: string | null | undefined): Promise<string | null> {
    return this.catalogRepository.resolveOrCreateCategoryId(storeIdInput, categoryNameInput)
  }

  async replaceDishImages(input: {
    storeId: string
    dishId: string
    imageUrls: string[]
  }): Promise<boolean> {
    return this.catalogRepository.replaceDishImages(input)
  }

  async deleteDishImageByUrl(storeIdInput: string | null | undefined, imageUrlInput: string): Promise<boolean> {
    return this.catalogRepository.deleteDishImageByUrl(storeIdInput, imageUrlInput)
  }

  async upsertDishFromDemo(storeIdInput: string | null | undefined, dish: DemoDish): Promise<boolean> {
    return this.catalogRepository.upsertDishFromDemo(storeIdInput, dish)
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
    return this.catalogRepository.upsertDishSchemeA(input)
  }

  async deleteDishById(storeIdInput: string | null | undefined, dishIdInput: string): Promise<boolean> {
    return this.catalogRepository.deleteDishById(storeIdInput, dishIdInput)
  }

  async deleteCategoryByName(storeIdInput: string | null | undefined, categoryNameInput: string): Promise<CategoryWriteResult> {
    return this.catalogRepository.deleteCategoryByName(storeIdInput, categoryNameInput)
  }

async renameCategoryById(input: {
  storeId: string
  categoryId: string
  newName: string
}): Promise<CategoryWriteResult> {
    return this.catalogRepository.renameCategoryById(input)
  }

  async setCategorySortOrder(input: {
    storeId: string
    categoryId: string
    sortOrder: number
  }): Promise<CategoryWriteResult> {
    return this.catalogRepository.setCategorySortOrder(input)
  }

  async uploadDishImageBytes(input: UploadBytesInput): Promise<string | null> {
    return this.catalogRepository.uploadDishImageBytes(input)
  }

  async uploadStoreImageBytes(input: UploadBytesInput): Promise<string | null> {
    const path = this.buildStorageUploadPath(input)
    const bucket = this.storeImagesBucket()
    const url = this.storageObjectUrl(bucket, path)

    const [code, body] = await this.httpAuthPutBytes(
      url,
      input.bytes,
      input.contentType,
      input.storeId
    )

    this.lastStoreImageUploadCode = code
    this.lastStoreImageUploadBody = body

    if (code < 200 || code > 299) return null

    return this.buildStoragePublicObjectUrl(bucket, path)
  }

  async fetchStoreProfile(storeIdInput?: string | null): Promise<CloudStoreProfile | null> {
    const storeId = this.requireStoreId(storeIdInput)
    const query = [
      'select=*',
      `store_id=${this.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.buildSelectUrl(this.storeProfileTable(), query)

    return this.executeOnce('fetchStoreProfile', async () => {
      const [code, body] = await this.httpGet(url, storeId)
      if (code < 200 || code > 299) return null

      const row = this.parseFirstObject(body)
      if (!row) return null

      return this.parseStoreProfile(row, storeId)
    }, null)
  }

  async fetchStorePwaProfile(storeIdInput?: string | null): Promise<CloudStorePwaProfile | null> {
    const storeId = this.requireStoreId(storeIdInput)
    const query = [
      'select=store_id,app_name,merchant_email,short_name,description,notification_icon_url,icon_192_url,icon_512_url,maskable_192_url,maskable_512_url,apple_touch_icon_url,theme_color,background_color,updated_at',
      `store_id=${this.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.buildSelectUrl(this.storePwaProfileTable(), query)

    return this.executeOnce('fetchStorePwaProfile', async () => {
      const [code, body] = await this.httpGet(url, storeId)
      if (code < 200 || code > 299) return null

      const row = this.parseFirstObject(body)
      if (!row) return null

      return this.parseStorePwaProfile(row, storeId)
    }, null)
  }

  async upsertStoreProfile(profileInput: CloudStoreProfile): Promise<boolean> {
    const storeId = this.requireStoreId(profileInput.storeId)
    const profile: CloudStoreProfile = {
      ...profileInput,
      storeId
    }

    const table = this.storeProfileTable()
    const payload = this.storeProfilePayload(profile)

    const checkQuery = [
      'select=store_id',
      `store_id=${this.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const checkUrl = this.buildSelectUrl(table, checkQuery)
    const [checkCode, checkBody] = await this.httpAuthGet(checkUrl, storeId)

    const exists = checkCode >= 200 &&
      checkCode <= 299 &&
      this.parseObjectArray(checkBody).length > 0

    let code = 0
    let body: string | null = null

    if (exists) {
      const patchUrl = this.restUrl(`${table}?store_id=${this.encodeEq(storeId)}`)
      const result = await this.httpAuthPatch(
        patchUrl,
        payload,
        'return=representation',
        storeId
      )

      code = result[0]
      body = result[1]
    } else {
      const postUrl = this.restUrl(table)
      const result = await this.httpAuthPost(
        postUrl,
        payload,
        'return=representation',
        storeId
      )

      code = result[0]
      body = result[1]

      if (
        code === 409 ||
        body?.includes('duplicate key value violates unique constraint') ||
        body?.includes('uq_store_profiles_store_id')
      ) {
        const patchUrl = this.restUrl(`${table}?store_id=${this.encodeEq(storeId)}`)
        const retryResult = await this.httpAuthPatch(
          patchUrl,
          payload,
          'return=representation',
          storeId
        )

        code = retryResult[0]
        body = retryResult[1]
      }
    }

    if ((code < 200 || code > 299) && isCloudImageVariantSchemaError(body)) {
      const legacyPayload = stripCloudImageVariantColumns(payload)

      if (exists) {
        const patchUrl = this.restUrl(`${table}?store_id=${this.encodeEq(storeId)}`)
        const legacyResult = await this.httpAuthPatch(
          patchUrl,
          legacyPayload,
          'return=representation',
          storeId
        )

        code = legacyResult[0]
        body = legacyResult[1]
      } else {
        const postUrl = this.restUrl(table)
        const legacyResult = await this.httpAuthPost(
          postUrl,
          legacyPayload,
          'return=representation',
          storeId
        )

        code = legacyResult[0]
        body = legacyResult[1]

        if (
          code === 409 ||
          body?.includes('duplicate key value violates unique constraint') ||
          body?.includes('uq_store_profiles_store_id')
        ) {
          const patchUrl = this.restUrl(`${table}?store_id=${this.encodeEq(storeId)}`)
          const retryResult = await this.httpAuthPatch(
            patchUrl,
            legacyPayload,
            'return=representation',
            storeId
          )

          code = retryResult[0]
          body = retryResult[1]
        }
      }
    }

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }
  private parseAppointmentSettings(raw: Record<string, unknown>, storeIdFallback: string): CloudAppointmentSettings {
    return {
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      enabled: jsonBoolean(raw, 'enabled', true),
      bookingWindowDays: jsonNumber(raw, 'booking_window_days', 7),
      availableStartTime: jsonString(raw, 'available_start_time', '09:00'),
      availableEndTime: jsonString(raw, 'available_end_time', '18:00'),
      slotIntervalMinutes: jsonNumber(raw, 'slot_interval_minutes', 30),
      closedDays: this.parseStringArray(raw.closed_days),
      minimumNotice: jsonString(raw, 'minimum_notice', 'No notice'),
      updatedAt: this.parseIsoMillis(raw.updated_at)
    }
  }

  private appointmentSettingsPayload(settings: CloudAppointmentSettings): Record<string, ShowcaseRepositoryJson> {
    return {
      store_id: settings.storeId,
      enabled: settings.enabled,
      booking_window_days: settings.bookingWindowDays,
      available_start_time: settings.availableStartTime,
      available_end_time: settings.availableEndTime,
      slot_interval_minutes: settings.slotIntervalMinutes,
      closed_days: settings.closedDays,
      minimum_notice: settings.minimumNotice,
      updated_at: new Date().toISOString()
    }
  }

  private parseAppointmentRequest(raw: Record<string, unknown>, storeIdFallback: string): CloudAppointmentRequest {
    return {
      id: jsonString(raw, 'id'),
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      clientId: jsonString(raw, 'client_id'),
      customerName: jsonString(raw, 'customer_name'),
      customerContact: jsonString(raw, 'customer_contact'),
      serviceTitle: jsonString(raw, 'service_title'),
      preferredDate: jsonString(raw, 'preferred_date'),
      preferredTime: jsonString(raw, 'preferred_time'),
      note: jsonString(raw, 'note'),
      sourceDishId: jsonNullableString(raw, 'source_dish_id'),
      sourcePriceSnapshot: jsonNullableString(raw, 'source_price_snapshot'),
      sourceImageUrlSnapshot: jsonNullableString(raw, 'source_image_url_snapshot'),
      sourceCategorySnapshot: jsonNullableString(raw, 'source_category_snapshot'),
      sourceRecommendedSnapshot: Boolean(raw.source_recommended_snapshot),
      status: jsonString(raw, 'status', 'Pending'),
      cancelledBy: jsonNullableString(raw, 'cancelled_by'),
      cancelledAt: this.parseIsoMillis(raw.cancelled_at),
      createdAt: this.parseIsoMillis(raw.created_at)
    }
  }

  private appointmentRequestPayload(input: {
    storeId: string
    clientId: string
    customerName: string
    customerContact: string
    serviceTitle: string
    preferredDate: string
    preferredTime: string
    note?: string | null
    sourceDishId?: string | null
    sourcePriceSnapshot?: string | null
    sourceImageUrlSnapshot?: string | null
    sourceCategorySnapshot?: string | null
    sourceRecommendedSnapshot?: boolean | null
    status?: string | null
  }): Record<string, ShowcaseRepositoryJson> {
    return {
      store_id: input.storeId,
      client_id: String(input.clientId || '').trim(),
      customer_name: String(input.customerName || ''),
      customer_contact: String(input.customerContact || ''),
      service_title: String(input.serviceTitle || ''),
      preferred_date: String(input.preferredDate || ''),
      preferred_time: String(input.preferredTime || ''),
      note: String(input.note || ''),
      source_dish_id: input.sourceDishId ? String(input.sourceDishId) : null,
      source_price_snapshot: input.sourcePriceSnapshot ? String(input.sourcePriceSnapshot) : null,
      source_image_url_snapshot: input.sourceImageUrlSnapshot ? String(input.sourceImageUrlSnapshot) : null,
      source_category_snapshot: input.sourceCategorySnapshot ? String(input.sourceCategorySnapshot) : null,
      source_recommended_snapshot: Boolean(input.sourceRecommendedSnapshot),
      status: String(input.status || 'pending').trim().toLowerCase()
    }
  }

  async fetchAppointmentSettings(storeIdInput?: string | null): Promise<CloudAppointmentSettings | null> {
    const storeId = this.requireStoreId(storeIdInput)
    const query = [
      'select=*',
      `store_id=${this.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.buildSelectUrl(this.appointmentSettingsTable(), query)

    return this.executeOnce('fetchAppointmentSettings', async () => {
      const [code, body] = await this.httpGet(url, storeId)
      if (code < 200 || code > 299) return null

      const row = this.parseFirstObject(body)
      if (!row) return null

      return this.parseAppointmentSettings(row, storeId)
    }, null)
  }

  async upsertAppointmentSettings(settingsInput: CloudAppointmentSettings): Promise<boolean> {
    const storeId = this.requireStoreId(settingsInput.storeId)
    const settings: CloudAppointmentSettings = {
      ...settingsInput,
      storeId
    }

    const url = this.restUrl(this.appointmentSettingsTable())
    const [code, body] = await this.httpAuthPost(
      url,
      this.appointmentSettingsPayload(settings),
      'resolution=merge-duplicates,return=representation',
      storeId
    )

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }

  async submitAppointmentRequest(input: {
    storeId?: string | null
    clientId: string
    customerName: string
    customerContact: string
    serviceTitle: string
    preferredDate: string
    preferredTime: string
    note?: string | null
    sourceDishId?: string | null
    sourcePriceSnapshot?: string | null
    sourceImageUrlSnapshot?: string | null
    sourceCategorySnapshot?: string | null
    sourceRecommendedSnapshot?: boolean | null
  }): Promise<CloudAppointmentRequest | null> {
    const storeId = this.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()

    if (!clientId) return null

    const payload = this.appointmentRequestPayload({
      storeId,
      clientId,
      customerName: input.customerName,
      customerContact: input.customerContact,
      serviceTitle: input.serviceTitle,
      preferredDate: input.preferredDate,
      preferredTime: input.preferredTime,
      note: input.note || '',
      sourceDishId: input.sourceDishId || null,
      sourcePriceSnapshot: input.sourcePriceSnapshot || null,
      sourceImageUrlSnapshot: input.sourceImageUrlSnapshot || null,
      sourceCategorySnapshot: input.sourceCategorySnapshot || null,
      sourceRecommendedSnapshot: Boolean(input.sourceRecommendedSnapshot),
      status: 'pending'
    })

    const url = this.restUrl(this.appointmentRequestsTable())
    const [code, body] = await this.httpPost(
      url,
      payload,
      'return=representation',
      storeId,
      clientId
    )

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    if (code < 200 || code > 299) return null

    const row = this.parseFirstObject(body)
    if (!row) return null

    return this.parseAppointmentRequest(row, storeId)
  }

  async fetchAppointmentRequests(input: {
    storeId?: string | null
    clientId?: string | null
    status?: string | null
    cancelledBy?: string | null
    cancelledByNot?: string | null
    merchant?: boolean
    preferredDate?: string | null
    preferredDateGte?: string | null
    preferredDateLt?: string | null
    serviceTitle?: string | null
    limit?: number
    offset?: number
  } = {}): Promise<CloudAppointmentRequest[]> {
    const storeId = this.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()
    const status = String(input.status || '').trim()
    const cancelledBy = String(input.cancelledBy || '').trim()
    const cancelledByNot = String(input.cancelledByNot || '').trim()
    const merchant = Boolean(input.merchant)
    const preferredDate = String(input.preferredDate || '').trim()
    const preferredDateGte = String(input.preferredDateGte || '').trim()
    const preferredDateLt = String(input.preferredDateLt || '').trim()
    const serviceTitle = String(input.serviceTitle || '').trim()
    const defaultLimit = merchant
      ? SHOWCASE_PAGE_SIZE.merchantAppointments
      : SHOWCASE_PAGE_SIZE.clientAppointments
    const limit = Math.max(1, Math.min(Number(input.limit || defaultLimit), 200))
    const offset = Math.max(0, Number(input.offset || 0))

    const query = [
      'select=id,store_id,client_id,customer_name,customer_contact,service_title,preferred_date,preferred_time,note,source_dish_id,source_price_snapshot,source_image_url_snapshot,source_category_snapshot,source_recommended_snapshot,status,cancelled_by,cancelled_at,created_at',
      `store_id=${this.encodeEq(storeId)}`,
      clientId ? `client_id=${this.encodeEq(clientId)}` : '',
      status ? `status=${this.encodeEq(status)}` : '',
      cancelledBy ? `cancelled_by=${this.encodeEq(cancelledBy)}` : '',
      cancelledByNot ? `or=${this.urlEncode(`(cancelled_by.is.null,cancelled_by.neq.${cancelledByNot})`)}` : '',
      preferredDate ? `preferred_date=${this.encodeEq(preferredDate)}` : '',
      preferredDateGte ? `preferred_date=gte.${this.urlEncode(preferredDateGte)}` : '',
      preferredDateLt ? `preferred_date=lt.${this.urlEncode(preferredDateLt)}` : '',
      serviceTitle ? `service_title=${this.encodeEq(serviceTitle)}` : '',
      'order=created_at.desc',
      `limit=${limit}`,
      `offset=${offset}`
    ].filter(Boolean).join('&')

    const url = this.buildSelectUrl(this.appointmentRequestsTable(), query)

    return this.executeOnce(merchant ? 'fetchAppointmentRequestsForMerchant' : 'fetchAppointmentRequestsForClient', async () => {
      const [code, body] = merchant
        ? await this.httpAuthGet(url, storeId)
        : await this.httpGet(url, storeId, clientId || null)

      if (code < 200 || code > 299) return []

      return this.parseObjectArray(body).map(row => this.parseAppointmentRequest(row, storeId))
    }, [])
  }

  async fetchAppointmentFilterRows(input: {
    storeId?: string | null
    clientId?: string | null
    merchant?: boolean
    limit?: number
  } = {}): Promise<CloudAppointmentFilterRow[]> {
    const storeId = this.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()
    const merchant = Boolean(input.merchant)

    if (!merchant && !clientId) return []

    const pageSize = Math.max(1, Math.min(Number(input.limit || 500), 1000))
    const maxRows = 5000

    return this.executeOnce(merchant ? 'fetchAppointmentFilterRowsForMerchant' : 'fetchAppointmentFilterRowsForClient', async () => {
      const result: CloudAppointmentFilterRow[] = []
      let offset = 0

      while (offset < maxRows) {
        const query = [
          'select=preferred_date,service_title,status,cancelled_by',
          `store_id=${this.encodeEq(storeId)}`,
          !merchant && clientId ? `client_id=${this.encodeEq(clientId)}` : '',
          'order=created_at.desc',
          `limit=${pageSize}`,
          `offset=${offset}`
        ].filter(Boolean).join('&')

        const url = this.buildSelectUrl(this.appointmentRequestsTable(), query)

        const [code, body] = merchant
          ? await this.httpAuthGet(url, storeId)
          : await this.httpGet(url, storeId, clientId)

        if (code < 200 || code > 299) break

        const rows = this.parseObjectArray(body)

        rows.forEach(row => {
          result.push({
            preferredDate: jsonString(row, 'preferred_date'),
            serviceTitle: jsonString(row, 'service_title'),
            status: jsonString(row, 'status', 'pending'),
            cancelledBy: jsonNullableString(row, 'cancelled_by')
          })
        })

        if (rows.length < pageSize) break

        offset += rows.length
      }

      return result
    }, [])
  }

  async fetchAppointmentRequestsForMerchant(storeIdInput?: string | null): Promise<CloudAppointmentRequest[]> {
    return this.fetchAppointmentRequests({
      storeId: storeIdInput,
      merchant: true,
      limit: SHOWCASE_PAGE_SIZE.merchantAppointments,
      offset: 0
    })
  }

  async fetchAppointmentRequestsForClient(
    storeIdInput: string | null | undefined,
    clientIdInput: string
  ): Promise<CloudAppointmentRequest[]> {
    const clientId = String(clientIdInput || '').trim()
    if (!clientId) return []

    return this.fetchAppointmentRequests({
      storeId: storeIdInput,
      clientId,
      merchant: false,
      limit: SHOWCASE_PAGE_SIZE.clientAppointments,
      offset: 0
    })
  }

async updateAppointmentStatus(input: {
  storeId?: string | null
  appointmentId: string
  status: string
}): Promise<boolean> {
  const storeId = this.requireStoreId(input.storeId)
  const appointmentId = String(input.appointmentId || '').trim()
  const status = String(input.status || '').trim().toLowerCase()

  if (!appointmentId || !status) return false

  const allowedStatuses = ['pending', 'confirmed', 'cancelled', 'completed', 'no_show']

  if (!allowedStatuses.includes(status)) return false

  const query = [
    `id=${this.encodeEq(appointmentId)}`,
    `store_id=${this.encodeEq(storeId)}`
  ].join('&')

  const nowIso = new Date().toISOString()
  const payload: Record<string, ShowcaseRepositoryJson> = {
    status,
    cancelled_by: status === 'cancelled' ? 'merchant' : null,
    cancelled_at: status === 'cancelled' ? nowIso : null
  }

  const url = this.restUrl(`${this.appointmentRequestsTable()}?${query}`)
  const [code, body] = await this.httpAuthPatch(url, payload, 'return=representation', storeId)

  this.lastUpsertCode = code
  this.lastUpsertBody = body

  return code >= 200 && code <= 299
}

async cancelAppointmentByCustomer(input: {
  storeId?: string | null
  appointmentId: string
  clientId: string
}): Promise<boolean> {
  const storeId = this.requireStoreId(input.storeId)
  const appointmentId = String(input.appointmentId || '').trim()
  const clientId = String(input.clientId || '').trim()

  if (!appointmentId || !clientId) return false

  const query = [
    `id=${this.encodeEq(appointmentId)}`,
    `store_id=${this.encodeEq(storeId)}`,
    `client_id=${this.encodeEq(clientId)}`,
    'status=in.(pending,confirmed)'
  ].join('&')

  const url = this.restUrl(`${this.appointmentRequestsTable()}?${query}`)
  const [code, body] = await this.httpPatch(url, {
    status: 'cancelled',
    cancelled_by: 'customer',
    cancelled_at: new Date().toISOString()
  }, 'return=representation', storeId, clientId)

  this.lastUpsertCode = code
  this.lastUpsertBody = body

  if (code < 200 || code > 299) return false

  const updatedRow = this.parseFirstObject(body)
  const updatedId = String(updatedRow?.id || '').trim()
  const updatedStatus = String(updatedRow?.status || '').trim().toLowerCase()
  const updatedCancelledBy = String(updatedRow?.cancelled_by || '').trim().toLowerCase()

  return updatedId === appointmentId &&
    updatedStatus === 'cancelled' &&
    updatedCancelledBy === 'customer'
}

private parseAnnouncement(raw: Record<string, unknown>, storeIdFallback: string): CloudAnnouncement {
  const bodyFallback = jsonString(raw, 'body')
  const bodyI18n = jsonRecord(raw, 'body_i18n')
  const body = pickI18nText(bodyI18n, bodyFallback)

  return {
    id: jsonString(raw, 'id'),
    storeId: jsonString(raw, 'store_id', storeIdFallback),
    coverUrl: jsonNullableString(raw, 'cover_url'),
    coverImageVariants: parseCloudImageVariants(raw.cover_image_variants),
    body,
    status: jsonString(raw, 'status', 'draft'),
    updatedAt: this.parseIsoMillis(raw.updated_at),
    createdAt: this.parseIsoMillis(raw.created_at),
    viewCount: jsonNumber(raw, 'view_count', 0)
  }
}

private announcementPayload(input: {
  id?: string | null
  storeId: string
  coverUrl?: string | null
  coverImageVariants?: ShowcaseImageVariants | null
  body: string
  status: string
  updatedAt?: number | null
  viewCount?: number | null
}): Record<string, ShowcaseRepositoryJson> {
  const body = String(input.body || '').trim()

  const payload: Record<string, ShowcaseRepositoryJson> = {
    store_id: input.storeId,
    cover_url: input.coverUrl || null,
    cover_image_variants: input.coverImageVariants || null,
    title: null,
    title_i18n: buildI18nValue({}),
    body,
    body_i18n: buildI18nValue({
      default: body
    }),
    status: input.status,
    view_count: Number(input.viewCount || 0),
    updated_at: formatIsoUtcMillis(input.updatedAt) || new Date().toISOString()
  }

  if (input.id) {
    payload.id = input.id
  }

  return payload
}

  async fetchAnnouncements(input: {
    storeId?: string | null
    includeDrafts?: boolean
    limit?: number
    offset?: number
  } = {}): Promise<CloudAnnouncement[]> {
    const storeId = this.requireStoreId(input.storeId)
    const defaultLimit = input.includeDrafts
      ? SHOWCASE_PAGE_SIZE.adminAnnouncements
      : SHOWCASE_PAGE_SIZE.publicAnnouncements
    const limit = Math.max(1, Math.min(Number(input.limit || defaultLimit), 300))
    const offset = Math.max(0, Number(input.offset || 0))

const query = [
  'select=id,store_id,cover_url,cover_image_variants,title,title_i18n,body,body_i18n,status,updated_at,created_at,view_count',
  `store_id=${this.encodeEq(storeId)}`,
  input.includeDrafts ? '' : `status=${encodeURIComponent('eq.published')}`,
  'order=updated_at.desc',
  `limit=${limit}`,
  `offset=${offset}`
].filter(Boolean).join('&')

const legacyQuery = [
  'select=id,store_id,cover_url,title,title_i18n,body,body_i18n,status,updated_at,created_at,view_count',
  `store_id=${this.encodeEq(storeId)}`,
  input.includeDrafts ? '' : `status=${encodeURIComponent('eq.published')}`,
  'order=updated_at.desc',
  `limit=${limit}`,
  `offset=${offset}`
].filter(Boolean).join('&')

    const url = this.buildSelectUrl(this.announcementsTable(), query)
    const legacyUrl = this.buildSelectUrl(this.announcementsTable(), legacyQuery)

    return this.executeOnce('fetchAnnouncements', async () => {
      let [code, body] = input.includeDrafts
        ? await this.httpAuthGet(url, storeId)
        : await this.httpGet(url, storeId)

      if ((code < 200 || code > 299) && isCloudImageVariantSchemaError(body)) {
        const legacyResult = input.includeDrafts
          ? await this.httpAuthGet(legacyUrl, storeId)
          : await this.httpGet(legacyUrl, storeId)

        code = legacyResult[0]
        body = legacyResult[1]
      }

      if (code < 200 || code > 299) return []

      return this.parseObjectArray(body).map(row => this.parseAnnouncement(row, storeId))
    }, [])
  }

  async upsertAnnouncement(input: {
    id?: string | null
    storeId?: string | null
    coverUrl?: string | null
    coverImageVariants?: ShowcaseImageVariants | null
    body: string
    status: string
    updatedAt?: number | null
    viewCount?: number | null
  }): Promise<CloudAnnouncement | null> {
    const storeId = this.requireStoreId(input.storeId)
    const payload = this.announcementPayload({
      id: input.id || null,
      storeId,
      coverUrl: input.coverUrl || null,
      coverImageVariants: input.coverImageVariants || null,
      body: input.body,
      status: input.status,
      updatedAt: input.updatedAt || null,
      viewCount: input.viewCount || 0
    })

    const rows = [payload]
    const rawPayload: Record<string, ShowcaseRepositoryJson> = {
      __raw_array__: JSON.stringify(rows)
    }

    const url = this.restUrl(`${this.announcementsTable()}?on_conflict=store_id,id&select=*`)
    let [code, body] = await this.httpAuthPost(
      url,
      rawPayload,
      'resolution=merge-duplicates,return=representation',
      storeId
    )

    if ((code < 200 || code > 299) && isCloudImageVariantSchemaError(body)) {
      const legacyRows = [stripCloudImageVariantColumns(payload)]
      const legacyPayload: Record<string, ShowcaseRepositoryJson> = {
        __raw_array__: JSON.stringify(legacyRows)
      }

      const legacyResult = await this.httpAuthPost(
        url,
        legacyPayload,
        'resolution=merge-duplicates,return=representation',
        storeId
      )

      code = legacyResult[0]
      body = legacyResult[1]
    }

    this.lastAnnouncementUpsertCode = code
    this.lastAnnouncementUpsertBody = body

    if (code < 200 || code > 299) return null

    const row = this.parseFirstObject(body)
    if (!row) return null

    return this.parseAnnouncement(row, storeId)
  }

  async deleteAnnouncement(storeIdInput: string | null | undefined, idInput: string): Promise<boolean> {
    const storeId = this.requireStoreId(storeIdInput)
    const id = String(idInput || '').trim()
    if (!id) return false

    const url = this.restUrl(
      `${this.announcementsTable()}?store_id=${this.encodeEq(storeId)}&id=${this.encodeEq(id)}&status=${this.encodeEq('draft')}`
    )
    const [code, body] = await this.httpAuthDelete(url, storeId)

    this.lastDeleteCode = code
    this.lastDeleteBody = body

    return code >= 200 && code <= 299
  }

  async deleteAnnouncements(storeIdInput: string | null | undefined, idsInput: string[]): Promise<boolean> {
    const storeId = this.requireStoreId(storeIdInput)
    const ids = idsInput.map(id => String(id || '').trim()).filter(Boolean)

    if (!ids.length) return true

    const inValue = `in.(${ids.map(id => `"${id.replace(/"/g, '\\"')}"`).join(',')})`
    const url = this.restUrl(
      `${this.announcementsTable()}?store_id=${this.encodeEq(storeId)}&status=${this.encodeEq('draft')}&id=${encodeURIComponent(inValue)}`
    )

    const [code, body] = await this.httpAuthDelete(url, storeId)

    this.lastDeleteCode = code
    this.lastDeleteBody = body

    return code >= 200 && code <= 299
  }

  async incrementAnnouncementViewCount(input: {
    storeId?: string | null
    announcementId: string
  }): Promise<boolean> {
    const storeId = this.requireStoreId(input.storeId)
    const announcementId = String(input.announcementId || '').trim()

    if (!announcementId) return false

    const url = this.restUrl('rpc/ndjc_inc_announcement_view_count')
    const payload: Record<string, ShowcaseRepositoryJson> = {
      p_store_id: storeId,
      p_announcement_id: announcementId
    }

    const [code, body] = await this.httpPost(
      url,
      payload,
      'return=minimal',
      storeId
    )

    this.lastAnnouncementUpsertCode = code
    this.lastAnnouncementUpsertBody = body

    return code >= 200 && code <= 299
  }

  async uploadAnnouncementImageBytes(input: UploadBytesInput): Promise<string | null> {
    const safeStoreId = normalizePathPart(this.requireStoreId(input.storeId))
    const cleanFileName = normalizePathPart(input.fileName || `${createUuidLikeId()}.bin`)
    const path = `${safeStoreId}/${cleanFileName}`
    const bucket = this.announcementImagesBucket()
    const url = this.storageObjectUrl(bucket, path)

    const [code, body] = await this.httpAuthPutBytes(
      url,
      input.bytes,
      input.contentType,
      input.storeId
    )

    this.lastAnnouncementUpsertCode = code
    this.lastAnnouncementUpsertBody = body

    if (code < 200 || code > 299) return null

    return this.buildStoragePublicObjectUrl(bucket, path)
  }

  private parseChatConversation(raw: Record<string, unknown>, storeIdFallback: string): ChatConversation {
    const customerSeq = jsonNumber(raw, 'customer_seq', 0)

    return {
      id: jsonString(raw, 'conversation_id', jsonString(raw, 'id')),
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      clientId: jsonNullableString(raw, 'client_id'),
      merchantAuthUserId: jsonNullableString(raw, 'merchant_auth_user_id'),
      customerName: jsonNullableString(raw, 'customer_name'),
      customerContact: jsonNullableString(raw, 'customer_contact'),
      customerSeq: customerSeq > 0 ? customerSeq : null,
      createdAt: this.parseIsoMillis(raw.created_at),
      updatedAt: this.parseIsoMillis(raw.updated_at)
    }
  }
  private parseChatMessage(raw: Record<string, unknown>, storeIdFallback: string): ChatMessage {
    return {
      id: jsonString(raw, 'id'),
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      conversationId: jsonString(raw, 'conversation_id'),
      senderRole: jsonString(raw, 'sender_role'),
      senderId: jsonNullableString(raw, 'sender_id'),
      body: jsonString(raw, 'body'),
      imageUrls: this.parseStringArray(raw.image_urls),
      productDishId: jsonNullableString(raw, 'product_dish_id'),
      quotedMessageId: jsonNullableString(raw, 'quoted_message_id'),
      createdAt: this.parseIsoMillis(raw.created_at),
      readAt: this.parseIsoMillis(raw.read_at)
    }
  }

  private parseChatThreadSummary(raw: Record<string, unknown>, storeIdFallback: string): ChatThreadSummary {
    const customerSeq = jsonNumber(raw, 'customer_seq', 0)

    return {
      conversationId: jsonString(raw, 'conversation_id', jsonString(raw, 'id')),
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      clientId: jsonNullableString(raw, 'client_id'),
      title: jsonString(raw, 'title', jsonString(raw, 'customer_name', 'Customer')),
      lastMessage: jsonString(raw, 'last_message'),
      lastMessageAt: this.parseIsoMillis(raw.last_message_at || raw.updated_at),
      unreadCount: jsonNumber(raw, 'unread_count', 0),
      pinned: jsonBoolean(raw, 'pinned', false),
      customerSeq: customerSeq > 0 ? Math.trunc(customerSeq) : null
    }
  }
    buildConversationId(storeIdInput: string, clientIdInput: string): string {
    const storeId = String(storeIdInput || '').trim()
    const clientId = String(clientIdInput || '').trim()
    return `cloud:${storeId}:${clientId}`
  }

  async upsertChatConversation(
    conversationIdInput: string,
    storeIdInput: string,
    clientIdInput: string
  ): Promise<boolean> {
    const conversationId = String(conversationIdInput || '').trim()
    const storeId = this.requireStoreId(storeIdInput)
    const clientId = String(clientIdInput || '').trim()

    if (!conversationId || !storeId || !clientId) return false

    const rows = [
      {
        conversation_id: conversationId,
        store_id: storeId,
        client_id: clientId,
        updated_at: new Date().toISOString()
      }
    ]

    const payload: Record<string, ShowcaseRepositoryJson> = {
      __raw_array__: JSON.stringify(rows)
    }

    const url = this.restUrl(`${this.chatConversationsTable()}?on_conflict=store_id,conversation_id`)
    const [code, body] = await this.httpPost(
      url,
      payload,
      'resolution=merge-duplicates,return=minimal',
      storeId,
      clientId
    )

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }

  async findChatConversation(input: {
    storeId?: string | null
    clientId: string
  }): Promise<ChatConversation | null> {
    const storeId = this.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()
    const conversationId = this.buildConversationId(storeId, clientId)

    if (!clientId || !conversationId) return null

    const query = [
      'select=*',
      `conversation_id=${this.encodeEq(conversationId)}`,
      `store_id=${this.encodeEq(storeId)}`,
      `client_id=${this.encodeEq(clientId)}`,
      'limit=1'
    ].join('&')

    const existingUrl = this.buildSelectUrl(this.chatConversationsTable(), query)
    const [existingCode, existingBody] = await this.httpGet(existingUrl, storeId, clientId)

    if (existingCode < 200 || existingCode > 299) return null

    const row = this.parseFirstObject(existingBody)
    if (!row) return null

    return this.parseChatConversation(row, storeId)
  }

  async findOrCreateChatConversation(input: {
    storeId?: string | null
    clientId: string
    customerName?: string | null
    customerContact?: string | null
  }): Promise<ChatConversation | null> {
    const storeId = this.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()
    const conversationId = this.buildConversationId(storeId, clientId)

    if (!clientId || !conversationId) return null

    const existing = await this.findChatConversation({
      storeId,
      clientId
    })

    if (existing) return existing

    const rows = [
      {
        conversation_id: conversationId,
        store_id: storeId,
        client_id: clientId,
        customer_name: input.customerName || null,
        customer_contact: input.customerContact || null,
        updated_at: new Date().toISOString()
      }
    ]

    const payload: Record<string, ShowcaseRepositoryJson> = {
      __raw_array__: JSON.stringify(rows)
    }

    const createUrl = this.restUrl(`${this.chatConversationsTable()}?on_conflict=store_id,conversation_id&select=*`)
    const [code, body] = await this.httpPost(
      createUrl,
      payload,
      'resolution=merge-duplicates,return=representation',
      storeId,
      clientId
    )

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    if (code < 200 || code > 299) return null

    const created = this.parseFirstObject(body)
    if (!created) return null

    return this.parseChatConversation(created, storeId)
  }

  async fetchChatMessages(input: {
    storeId?: string | null
    clientId?: string | null
    conversationId: string
    limit?: number
  }): Promise<ChatMessage[]> {
    const storeId = this.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()
    const conversationId = String(input.conversationId || '').trim()
    if (!conversationId) return []

    const limit = Math.max(1, Math.min(Number(input.limit || 200), 500))
    const query = [
      'select=*',
      `store_id=${this.encodeEq(storeId)}`,
      ...(clientId ? [`client_id=${this.encodeEq(clientId)}`] : []),
      `conversation_id=${this.encodeEq(conversationId)}`,
      'order=created_at.asc',
      `limit=${limit}`
    ].join('&')

    const url = this.buildSelectUrl(this.chatMessagesTable(), query)

    return this.executeOnce('fetchChatMessages', async () => {
      const [code, body] = await this.httpGet(url, storeId, clientId || null)
      if (code < 200 || code > 299) return []

      return this.parseObjectArray(body).map(row => this.parseChatMessage(row, storeId))
    }, [])
  }

  async insertChatMessage(input: {
    storeId?: string | null
    clientId?: string | null
    conversationId: string
    senderRole: string
    senderId?: string | null
    body: string
    imageUrls?: string[]
    productDishId?: string | null
    quotedMessageId?: string | null
  }): Promise<ChatMessage | null> {
    const storeId = this.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()
    const conversationId = String(input.conversationId || '').trim()
    if (!conversationId) return null

    const payload: Record<string, ShowcaseRepositoryJson> = {
      store_id: storeId,
      client_id: clientId || null,
      conversation_id: conversationId,
      sender_role: input.senderRole,
      sender_id: input.senderId || null,
      body: input.body || '',
      image_urls: input.imageUrls || [],
      product_dish_id: input.productDishId || null,
      quoted_message_id: input.quotedMessageId || null
    }

    const url = this.restUrl(`${this.chatMessagesTable()}?select=*`)
    const [code, body] = await this.httpPost(
      url,
      payload,
      'return=representation',
      storeId,
      clientId || null
    )

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    if (code < 200 || code > 299) return null

    const row = this.parseFirstObject(body)
    if (!row) return null

    await this.touchChatConversation(storeId, conversationId, clientId || null)

    return this.parseChatMessage(row, storeId)
  }

  async touchChatConversation(
    storeIdInput: string | null | undefined,
    conversationIdInput: string,
    clientIdInput?: string | null
  ): Promise<boolean> {
    const storeId = this.requireStoreId(storeIdInput)
    const conversationId = String(conversationIdInput || '').trim()
    const clientId = String(clientIdInput || '').trim()
    if (!conversationId) return false

    const url = this.restUrl(
      `${this.chatConversationsTable()}?store_id=${this.encodeEq(storeId)}&conversation_id=${this.encodeEq(conversationId)}`
    )
    const [code, body] = await this.httpPatch(url, {
      updated_at: new Date().toISOString()
    }, 'return=minimal', storeId, clientId || null)

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }

  async markChatMessagesRead(input: {
    storeId?: string | null
    clientId?: string | null
    conversationId: string
    readerRole: string
  }): Promise<boolean> {
    const storeId = this.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()
    const conversationId = String(input.conversationId || '').trim()
    const readerRole = String(input.readerRole || '').trim()

    if (!conversationId || !readerRole) return false

    const url = this.restUrl(
      `${this.chatMessagesTable()}?store_id=${this.encodeEq(storeId)}${clientId ? `&client_id=${this.encodeEq(clientId)}` : ''}&conversation_id=${this.encodeEq(conversationId)}&sender_role=neq.${encodeURIComponent(readerRole)}&read_at=is.null`
    )

    const [code, body] = await this.httpPatch(url, {
      read_at: new Date().toISOString()
    }, 'return=minimal', storeId, clientId || null)

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }
  async markUserMessagesRead(
    storeIdInput: string | null | undefined,
    conversationIdInput: string,
    clientIdInput?: string | null
  ): Promise<boolean> {
    const storeId = this.requireStoreId(storeIdInput)
    const clientId = String(clientIdInput || '').trim()
    const conversationId = String(conversationIdInput || '').trim()

    if (!conversationId) return false

    const url = this.restUrl(
      `${this.chatMessagesTable()}?store_id=${this.encodeEq(storeId)}${clientId ? `&client_id=${this.encodeEq(clientId)}` : ''}&conversation_id=${this.encodeEq(conversationId)}&sender_role=${this.encodeEq('user')}&read_at=is.null`
    )

    const [code, body] = await this.httpAuthPatch(url, {
      read_at: new Date().toISOString()
    }, 'return=minimal', storeId)

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }

  async fetchChatThreadSummaries(input: {
    storeId?: string | null
    limit?: number
  } = {}): Promise<ChatThreadSummary[]> {
    const storeId = this.requireStoreId(input.storeId)
    const limit = Math.max(1, Math.min(Number(input.limit || 100), 300))

    const query = [
      'select=*',
      `store_id=${this.encodeEq(storeId)}`,
      'order=last_message_at.desc.nullslast,updated_at.desc.nullslast',
      `limit=${limit}`
    ].join('&')

    const url = this.buildSelectUrl(this.chatThreadSummariesView(), query)

    return this.executeOnce('fetchChatThreadSummaries', async () => {
      const [code, body] = await this.httpAuthGet(url, storeId)
      if (code < 200 || code > 299) return []

      return this.parseObjectArray(body).map(row => this.parseChatThreadSummary(row, storeId))
    }, [])
  }

  async updateChatThreadPinned(input: {
    storeId?: string | null
    conversationId: string
    pinned: boolean
  }): Promise<boolean> {
    const storeId = this.requireStoreId(input.storeId)
    const conversationId = String(input.conversationId || '').trim()
    if (!conversationId) return false

    const url = this.restUrl(`${this.chatConversationsTable()}?store_id=${this.encodeEq(storeId)}&conversation_id=${this.encodeEq(conversationId)}`)
    const [code, body] = await this.httpAuthPatch(url, {
      pinned: input.pinned,
      updated_at: new Date().toISOString()
    }, 'return=minimal', storeId)

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }

  async deleteChatThread(
    storeIdInput: string | null | undefined,
    conversationIdInput: string
  ): Promise<boolean> {
    const storeId = this.requireStoreId(storeIdInput)
    const conversationId = String(conversationIdInput || '').trim()
    if (!conversationId) return false

    const messagesUrl = this.restUrl(
      `${this.chatMessagesTable()}?store_id=${this.encodeEq(storeId)}&conversation_id=${this.encodeEq(conversationId)}`
    )
    await this.httpAuthDelete(messagesUrl, storeId)

    const threadUrl = this.restUrl(
      `${this.chatConversationsTable()}?store_id=${this.encodeEq(storeId)}&conversation_id=${this.encodeEq(conversationId)}`
    )
    const [code, body] = await this.httpAuthDelete(threadUrl, storeId)

    this.lastDeleteCode = code
    this.lastDeleteBody = body

    return code >= 200 && code <= 299
  }

  async uploadChatImageBytes(input: UploadBytesInput): Promise<string | null> {
    const path = this.buildChatStorageUploadPath(input)
    const bucket = this.chatImagesBucket()
    const url = this.storageObjectUrl(bucket, path)

    const [code, body] = await this.httpPutBytes(
      url,
      input.bytes,
      input.contentType,
      null,
      input.storeId,
      input.clientId || null
    )

    this.lastStoreImageUploadCode = code
    this.lastStoreImageUploadBody = body

    if (code < 200 || code > 299) return null

    return this.buildStoragePublicObjectUrl(bucket, path)
  }

  async upsertPushDevice(input: PushDeviceUpsert): Promise<boolean> {
    const storeId = this.requireStoreId(input.storeId)
    const token = String(input.token || '').trim()
    const audience = normalizePushAudience(input.audience)
    const clientId = String(input.clientId || '').trim()
    const merchantId = String(input.merchantId || '').trim()
    const rawConversationId = String(input.conversationId || '').trim()
    const deviceInstallId = String(input.deviceInstallId || '').trim()
    const appOrigin = String(input.appOrigin || resolveCurrentPushAppOrigin()).trim()
    const appEnvironment = String(
      input.appEnvironment || resolvePushEnvironmentFromOrigin(appOrigin)
    ).trim()

    if (!token || !isSupportedPushAudience(audience)) return false
    if (!deviceInstallId) return false

    if ((audience === 'chat_client' || audience === 'appointment_client') && !clientId) {
      return false
    }

    if (audience === 'chat_client' && !rawConversationId) {
      return false
    }

    const conversationId =
      rawConversationId ||
      (audience === 'announcement_subscriber'
        ? '__announcement__'
        : audience === 'chat_merchant'
          ? '__merchant__'
          : audience === 'appointment_merchant'
            ? '__appointment_merchant__'
            : audience === 'appointment_client'
              ? '__appointment_client__'
              : null)

    const nowIso = new Date().toISOString()

    const edgePayload: Record<string, ShowcaseRepositoryJson> = {
      action: 'register_push_device',
      store_id: storeId,
      audience,
      token,
      conversation_id: conversationId || null,
      client_id: clientId || null,
      merchant_id: merchantId || null,
      platform: input.platform || 'web',
      app_version: input.appVersion || null,
      app_origin: appOrigin || null,
      app_environment: appEnvironment || null,
      device_install_id: deviceInstallId,
      updated_at: nowIso,
      last_seen_at: nowIso
    }

    const restPayload: Record<string, ShowcaseRepositoryJson> = {
      store_id: storeId,
      audience,
      token,
      conversation_id: conversationId || null,
      client_id: clientId || null,
      merchant_id: merchantId || null,
      platform: input.platform || 'web',
      app_version: input.appVersion || null,
      app_origin: appOrigin || null,
      app_environment: appEnvironment || null,
      device_install_id: deviceInstallId,
      updated_at: nowIso,
      last_seen_at: nowIso
    }

    const useEdgeFunctionRegistration =
      audience === 'announcement_subscriber' ||
      audience === 'chat_client' ||
      audience === 'appointment_client'

    if (useEdgeFunctionRegistration) {
      const url = this.functionUrl(this.edgeFunctions.sendPush)
      const scopeClientId = clientId || null

      const [code, body] = await this.httpPost(
        url,
        edgePayload,
        null,
        storeId,
        scopeClientId
      )

      this.lastUpsertCode = code
      this.lastUpsertBody = body

      return code >= 200 && code <= 299
    }

    const upsertUrl = this.restUrl(
      `${this.pushDevicesTable()}?on_conflict=store_id,device_install_id,audience,conversation_scope`
    )

    const [code, body] = await this.httpAuthPost(
      upsertUrl,
      restPayload,
      'resolution=merge-duplicates,return=minimal',
      storeId
    )

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }

  async unregisterPushDevice(input: PushDeviceUnregister): Promise<boolean> {
    const storeId = this.requireStoreId(input.storeId)
    const audience = normalizePushAudience(input.audience)
    const token = String(input.token || '').trim()
    const conversationId = String(input.conversationId || '').trim()
    const clientId = String(input.clientId || '').trim()
    const merchantId = String(input.merchantId || '').trim()
    const deviceInstallId = String(input.deviceInstallId || '').trim()

    if (!isSupportedPushAudience(audience)) return false
    if (!deviceInstallId && !token) return false

    const payload: Record<string, ShowcaseRepositoryJson> = {
      action: 'unregister_push_device',
      store_id: storeId,
      audience,
      token: token || null,
      conversation_id: conversationId || null,
      client_id: clientId || null,
      merchant_id: merchantId || null,
      device_install_id: deviceInstallId || null
    }

    const url = this.functionUrl(this.edgeFunctions.sendPush)
    const scopeClientId = clientId || null
    const shouldUseMerchantAuth =
      audience === 'chat_merchant' ||
      audience === 'appointment_merchant'

    const [code, body] = shouldUseMerchantAuth
      ? await this.httpAuthPost(
          url,
          payload,
          null,
          storeId,
          scopeClientId
        )
      : await this.httpPost(
          url,
          payload,
          null,
          storeId,
          scopeClientId
        )

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }

private async dispatchPush(
  payload: Record<string, ShowcaseRepositoryJson>,
  options: {
    storeId: string
    actor: PushRequestActor
    scopeClientId?: string | null
  }
): Promise<boolean> {
  this.lastAnnouncementPushCode = null
  this.lastAnnouncementPushBody = null

  try {
    const storeId = this.requireStoreId(options.storeId)
    const scopeClientId = String(options.scopeClientId || '').trim() || null
    const url = this.functionUrl(this.edgeFunctions.sendPush)
    const pushAppOrigin = resolveCurrentPushAppOrigin()
    const pushAppEnvironment = resolvePushEnvironmentFromOrigin(pushAppOrigin)
    const preparedPayload = await this.buildPushPayloadWithNotificationImages(payload, storeId)
    const preparedData = preparedPayload.data

    const nextPayload: Record<string, ShowcaseRepositoryJson> = {
      ...preparedPayload,
      target_app_origin: pushAppOrigin || null,
      targetAppOrigin: pushAppOrigin || null,
      target_environment: pushAppEnvironment || null,
      targetEnvironment: pushAppEnvironment || null,
      data: preparedData && typeof preparedData === 'object' && !Array.isArray(preparedData)
        ? {
            ...(preparedData as Record<string, ShowcaseRepositoryJson>),
            target_app_origin: pushAppOrigin || '',
            targetAppOrigin: pushAppOrigin || '',
            target_environment: pushAppEnvironment || '',
            targetEnvironment: pushAppEnvironment || ''
          }
        : preparedData
    }

    console.log('[NDJC_PUSH] dispatchPush request prepared.', {
      storeId,
      actor: options.actor,
      scopeClientId,
      url,
      type: nextPayload.type,
      push_type: nextPayload.push_type,
      audience: nextPayload.audience,
      target_audience: nextPayload.target_audience,
      appointment_id: nextPayload.appointment_id,
      open_as: nextPayload.open_as,
      target_client_id: nextPayload.target_client_id,
      target_app_origin: nextPayload.target_app_origin,
      target_environment: nextPayload.target_environment
    })

    const [code, body] = options.actor === 'merchant'
      ? await this.httpAuthPost(url, nextPayload, null, storeId)
      : await this.httpPost(url, nextPayload, null, storeId, scopeClientId)

    this.lastAnnouncementPushCode = code
    this.lastAnnouncementPushBody = body

    console.log('[NDJC_PUSH] dispatchPush response received.', {
      storeId,
      actor: options.actor,
      scopeClientId,
      code,
      body
    })

    return code >= 200 && code <= 299
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || 'Unknown dispatchPush error')

    this.lastAnnouncementPushCode = 0
    this.lastAnnouncementPushBody = message

    console.error('[NDJC_PUSH] dispatchPush threw before receiving send_push response.', {
      actor: options.actor,
      storeId: options.storeId,
      scopeClientId: options.scopeClientId || null,
      message,
      payload
    })

    return false
  }
}

  private async buildPushPayloadWithNotificationImages(
    payload: Record<string, ShowcaseRepositoryJson>,
    storeId: string
  ): Promise<Record<string, ShowcaseRepositoryJson>> {
    const pushType = String(payload.push_type || payload.type || '').trim().toLowerCase()
    const badgeUrl = pushBadgeUrlForPushType(pushType)
    let iconUrl = ''
    let appName = 'NDJC'

    try {
      const profile = await this.fetchStorePwaProfile(storeId)
      iconUrl = pickCloudStorePwaPushIconUrl(profile)
      appName = pickCloudStorePwaAppName(profile)
    } catch {
      iconUrl = ''
      appName = 'NDJC'
    }

    const payloadTitle = String(payload.title || '').trim()
    const nextPayload: Record<string, ShowcaseRepositoryJson> = {
      ...payload,
      title: payloadTitle || appName,
      notification_app_name: appName,
      app_name: appName,
      notification_badge: badgeUrl,
      badge: badgeUrl
    }

    if (iconUrl) {
      nextPayload.notification_icon = iconUrl
      nextPayload.icon = iconUrl
    }

    const rawData = payload.data

    if (rawData && typeof rawData === 'object' && !Array.isArray(rawData)) {
      const data = rawData as Record<string, ShowcaseRepositoryJson>
      const dataTitle = String(data.title || '').trim()

      nextPayload.data = {
        ...data,
        title: dataTitle || payloadTitle || appName,
        notification_app_name: appName,
        app_name: appName,
        notification_badge: badgeUrl,
        badge: badgeUrl
      }

      if (iconUrl) {
        nextPayload.data.notification_icon = iconUrl
        nextPayload.data.icon = iconUrl
      }
    } else {
      nextPayload.data = {
        notification_app_name: appName,
        app_name: appName,
        notification_badge: badgeUrl,
        badge: badgeUrl
      }

      if (iconUrl) {
        nextPayload.data.notification_icon = iconUrl
        nextPayload.data.icon = iconUrl
      }
    }

    return nextPayload
  }

  async dispatchChatPush(input: {
    storeId?: string | null
    conversationId: string
    title: string
    body: string
    senderRole: string
    targetAudience?: string | null
    openAs?: string | null
    targetClientId?: string | null
    senderClientId?: string | null
  }): Promise<boolean> {
    const storeId = this.requireStoreId(input.storeId)
    const senderRole = String(input.senderRole || '').trim().toLowerCase()
    const actor: PushRequestActor = senderRole === 'merchant' ? 'merchant' : 'public'
    const normalizedTargetAudience = normalizePushAudience(input.targetAudience)
    const targetAudience = normalizedTargetAudience || (
      actor === 'merchant'
        ? 'chat_client'
        : 'chat_merchant'
    )
    const openAs = String(input.openAs || '').trim() || (
      targetAudience === 'chat_merchant'
        ? 'merchant'
        : 'client'
    )
    const scopeClientId = actor === 'public'
      ? String(input.senderClientId || input.targetClientId || '').trim()
      : null

    return this.dispatchPush({
      type: 'chat_message',
      push_type: 'chat_message',
      audience: targetAudience,
      target_audience: targetAudience,
      store_id: storeId,
      conversation_id: input.conversationId,
      title: input.title,
      body: input.body,
      actor,
      sender_role: input.senderRole,
      open_as: openAs,
      target_client_id: input.targetClientId || null,
      sender_client_id: input.senderClientId || null,
      data: {
        type: 'chat_message',
        push_type: 'chat_message',
        store_id: storeId,
        storeId,
        conversation_id: input.conversationId,
        conversationId: input.conversationId,
        audience: targetAudience,
        target_audience: targetAudience,
        open_as: openAs,
        openAs,
        target_client_id: input.targetClientId || '',
        targetClientId: input.targetClientId || '',
        sender_client_id: input.senderClientId || '',
        senderClientId: input.senderClientId || ''
      }
    }, {
      storeId,
      actor,
      scopeClientId
    })
  }

async dispatchAppointmentPush(input: {
  storeId?: string | null
  appointmentId: string
  title: string
  body: string
  bodyPreview?: string | null
  targetAudience?: string | null
  openAs?: string | null
  targetClientId?: string | null
  scopeClientId?: string | null
  actor?: string | null
  pushType?: string | null
  appointmentStatus?: string | null
}): Promise<boolean> {
  const storeId = this.requireStoreId(input.storeId)
  const actor = normalizePushActor(input.actor || 'merchant')
  const requestedPushType = String(input.pushType || '').trim().toLowerCase()
  const pushType = requestedPushType === 'appointment_created' ||
    requestedPushType === 'appointment_status' ||
    requestedPushType === 'appointment_cancelled'
    ? requestedPushType
    : actor === 'public'
      ? 'appointment_created'
      : 'appointment_status'
  const appointmentStatus = String(input.appointmentStatus || '').trim()
  const normalizedTargetAudience = normalizePushAudience(input.targetAudience)
  const targetAudience = normalizedTargetAudience || (
    actor === 'public'
      ? 'appointment_merchant'
      : 'appointment_client'
  )
  const openAs = String(input.openAs || '').trim() || (
    actor === 'public'
      ? 'merchant'
      : 'client'
  )
  const scopeClientId = actor === 'public'
    ? String(input.scopeClientId || input.targetClientId || '').trim()
    : null

  return this.dispatchPush({
    type: pushType,
    push_type: pushType,
    audience: targetAudience,
    target_audience: targetAudience,
    store_id: storeId,
    appointment_id: input.appointmentId,
    appointment_status: appointmentStatus || null,
    appointmentStatus: appointmentStatus || null,
    open_as: openAs,
    target_client_id: input.targetClientId || null,
    scope_client_id: input.scopeClientId || null,
    actor,
    title: input.title,
    body: input.body,
    body_preview: input.bodyPreview || input.body,
    data: {
      type: pushType,
      push_type: pushType,
      store_id: storeId,
      storeId,
      appointment_id: input.appointmentId,
      appointmentId: input.appointmentId,
      appointment_status: appointmentStatus || '',
      appointmentStatus: appointmentStatus || '',
      status: appointmentStatus || '',
      audience: targetAudience,
      target_audience: targetAudience,
      open_as: openAs,
      openAs,
      target_client_id: input.targetClientId || '',
      targetClientId: input.targetClientId || ''
    }
  }, {
    storeId,
    actor,
    scopeClientId
  })
}
    async incrementDishClickCount(
    storeIdInput: string | null | undefined,
    dishIdInput: string
  ): Promise<boolean> {
    return this.catalogRepository.incrementDishClickCount(storeIdInput, dishIdInput)
  }

  async dispatchAnnouncementPush(input: {
    storeId?: string | null
    announcementId: string
    bodyPreview: string
  }): Promise<boolean> {
    const storeId = this.requireStoreId(input.storeId)
    const bodyPreview = String(input.bodyPreview || '').trim() || 'Tap to view the latest update'

    return this.dispatchPush({
      type: 'announcement',
      push_type: 'announcement',
      audience: 'announcement_subscriber',
      target_audience: 'announcement_subscriber',
      store_id: storeId,
      announcement_id: input.announcementId,
      actor: 'merchant',
      open_as: 'client',
      title: 'New announcement',
      body: bodyPreview,
      data: {
        type: 'announcement',
        push_type: 'announcement',
        store_id: storeId,
        storeId,
        announcement_id: input.announcementId,
        announcementId: input.announcementId,
        audience: 'announcement_subscriber',
        target_audience: 'announcement_subscriber',
        open_as: 'client',
        openAs: 'client'
      }
    }, {
      storeId,
      actor: 'merchant',
      scopeClientId: null
    })
  }

  async signInMerchant(input: {
    loginName: string
    password: string
  }): Promise<MerchantAuthSession | null> {
    const loginName = String(input.loginName || '').trim()
    const password = String(input.password || '').trim()

    if (!loginName || !password) return null

    try {
      const snapshot = await signInShowcaseAuthWithPassword({
        email: loginName,
        password
      })

      this.lastMerchantAuthCode = 200
      this.lastMerchantAuthBody = JSON.stringify({
        auth_user_id: snapshot.authUserId,
        email: snapshot.email,
        expires_at: snapshot.expiresAt
      })

      const session: MerchantAuthSession = {
        accessToken: snapshot.accessToken,
        refreshToken: null,
        authUserId: snapshot.authUserId,
        loginName: snapshot.email || loginName,
        expiresAt: snapshot.expiresAt || tokenExpiresAt(snapshot.accessToken)
      }

      this.merchantSession = session

      return session
    } catch (error) {
      const status = typeof (error as { status?: unknown })?.status === 'number'
        ? (error as { status: number }).status
        : 0
      const code = typeof (error as { code?: unknown })?.code === 'string'
        ? String((error as { code: string }).code)
        : ''
      const name = typeof (error as { name?: unknown })?.name === 'string'
        ? String((error as { name: string }).name)
        : ''
      const message = error instanceof Error ? error.message : 'Invalid account or password.'

      this.lastMerchantAuthCode = status
      this.lastMerchantAuthBody = JSON.stringify({
        error: message,
        code: code || name || 'auth_sign_in_failed',
        status
      })
      this.merchantSession = null

      return null
    }
  }

  async signOutMerchant(): Promise<void> {
    this.merchantSession = null

    try {
      await signOutShowcaseAuth()
    } catch {
      return
    }
  }

  async fetchMerchantStoreMemberships(authUserIdInput?: string | null): Promise<MerchantStoreMembership[]> {
    const authUserId = String(authUserIdInput || this.merchantSession?.authUserId || '').trim()
    if (!authUserId) return []

    const query = [
      'select=*',
      `auth_user_id=${this.encodeEq(authUserId)}`
    ].join('&')

    const url = this.buildSelectUrl(this.merchantStoreMembershipsTable(), query)

    return this.executeOnce('fetchMerchantStoreMemberships', async () => {
      const [code, body] = await this.httpAuthGet(url)
      if (code < 200 || code > 299) return []

      return this.parseObjectArray(body).map(row => ({
        storeId: jsonString(row, 'store_id'),
        authUserId: jsonString(row, 'auth_user_id'),
        loginName: jsonNullableString(row, 'login_name')
      }))
    }, [])
  }
    async fetchMerchantBindingForCurrentStore(storeIdInput: string): Promise<MerchantStoreMembership | null> {
    const storeId = this.requireStoreId(storeIdInput)

    const query = [
      'select=store_id,auth_user_id,login_name',
      `store_id=${this.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.buildSelectUrl(this.merchantStoreMembershipsTable(), query)

    return this.executeOnce('fetchMerchantBindingForCurrentStore', async () => {
      const [code, body] = await this.httpAuthGet(url, storeId)
      if (code < 200 || code > 299) return null

      const row = this.parseFirstObject(body)
      if (!row) return null

      return {
        storeId: jsonString(row, 'store_id'),
        authUserId: jsonString(row, 'auth_user_id'),
        loginName: jsonNullableString(row, 'login_name')
      }
    }, null)
  }

  async fetchMerchantBindingForStoreAndAuthUser(
    storeIdInput: string,
    authUserIdInput: string
  ): Promise<MerchantStoreMembership | null> {
    const storeId = String(storeIdInput || '').trim()
    const authUserId = String(authUserIdInput || '').trim()

    this.lastMerchantBindingCode = null
    this.lastMerchantBindingBody = null

    if (!storeId || !authUserId) {
      this.lastMerchantBindingCode = 0
      this.lastMerchantBindingBody = JSON.stringify({
        error: 'Missing store id or auth user id.'
      })
      return null
    }

    const query = [
      'select=store_id,auth_user_id,login_name',
      `store_id=${this.encodeEq(storeId)}`,
      `auth_user_id=${this.encodeEq(authUserId)}`,
      'limit=1'
    ].join('&')

    const url = this.buildSelectUrl(this.merchantStoreMembershipsTable(), query)

    return this.executeOnce('fetchMerchantBindingForStoreAndAuthUser', async () => {
      const [code, body] = await this.httpAuthGet(url, storeId)

      this.lastMerchantBindingCode = code
      this.lastMerchantBindingBody = body

      if (code < 200 || code > 299) return null

      const row = this.parseFirstObject(body)
      if (!row) {
        this.lastMerchantBindingCode = 404
        this.lastMerchantBindingBody = JSON.stringify({
          error: 'Merchant account is not bound to current store.'
        })
        return null
      }

      return {
        storeId: jsonString(row, 'store_id'),
        authUserId: jsonString(row, 'auth_user_id'),
        loginName: jsonNullableString(row, 'login_name')
      }
    }, null)
  }

  async updateMerchantPassword(input: {
    newPassword: string
  }): Promise<boolean> {
    const newPassword = String(input.newPassword || '').trim()
    if (!newPassword) return false

    let accessToken: string

    try {
      accessToken = await requireFreshShowcaseAccessToken()
    } catch {
      return false
    }

    const first = await this.request(this.authUrl('/user'), {
      method: 'PUT',
      authorization: `Bearer ${accessToken}`,
      body: {
        password: newPassword
      }
    })

    this.lastMerchantAuthCode = first.code
    this.lastMerchantAuthBody = first.body

    if (first.code >= 200 && first.code <= 299) {
      return true
    }

    if (!isMerchantAuthExpiredResponse(first.code, first.body)) {
      return false
    }

    let retryAccessToken = ''

    try {
      const refreshed = await refreshShowcaseAuthSession()
      retryAccessToken = refreshed?.accessToken || ''
    } catch {
      return false
    }

    if (!retryAccessToken || retryAccessToken === accessToken) {
      return false
    }

    const second = await this.request(this.authUrl('/user'), {
      method: 'PUT',
      authorization: `Bearer ${retryAccessToken}`,
      body: {
        password: newPassword
      }
    })

    this.lastMerchantAuthCode = second.code
    this.lastMerchantAuthBody = second.body

    return second.code >= 200 && second.code <= 299
  }

  async updateMerchantLoginName(input: {
    newLoginName: string
  }): Promise<boolean> {
    const newLoginName = String(input.newLoginName || '').trim()
    if (!newLoginName) return false

    let accessToken: string

    try {
      accessToken = await requireFreshShowcaseAccessToken()
    } catch {
      return false
    }

    const first = await this.request(this.authUrl('/user'), {
      method: 'PUT',
      authorization: `Bearer ${accessToken}`,
      body: {
        email: newLoginName
      }
    })

    this.lastMerchantAuthCode = first.code
    this.lastMerchantAuthBody = first.body

    if (first.code >= 200 && first.code <= 299 && this.merchantSession) {
      this.merchantSession = {
        ...this.merchantSession,
        loginName: newLoginName
      }
      return true
    }

    if (!isMerchantAuthExpiredResponse(first.code, first.body)) {
      return false
    }

    let retryAccessToken = ''

    try {
      const refreshed = await refreshShowcaseAuthSession()
      retryAccessToken = refreshed?.accessToken || ''
    } catch {
      return false
    }

    if (!retryAccessToken || retryAccessToken === accessToken) {
      return false
    }

    const second = await this.request(this.authUrl('/user'), {
      method: 'PUT',
      authorization: `Bearer ${retryAccessToken}`,
      body: {
        email: newLoginName
      }
    })

    this.lastMerchantAuthCode = second.code
    this.lastMerchantAuthBody = second.body

    if (second.code >= 200 && second.code <= 299 && this.merchantSession) {
      this.merchantSession = {
        ...this.merchantSession,
        loginName: newLoginName
      }
      return true
    }

    return false
  }

  private parseStoreServiceStatus(raw: Record<string, unknown>, storeIdFallback: string): CloudStoreServiceStatus {
    return {
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      planType: jsonString(raw, 'plan_type', 'trial'),
      serviceStatus: jsonString(raw, 'service_status', 'active'),
      serviceEndAt: jsonNullableString(raw, 'service_end_at'),
      deleteAt: jsonNullableString(raw, 'delete_at'),
      isWriteAllowed: jsonBoolean(raw, 'is_write_allowed', true)
    }
  }

  async fetchStoreServiceStatus(storeIdInput?: string | null): Promise<CloudStoreServiceStatus | null> {
    const storeId = this.requireStoreId(storeIdInput)
    const query = [
      'select=*',
      `store_id=${this.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.buildSelectUrl(this.storesTable(), query)

    return this.executeOnce('fetchStoreServiceStatus', async () => {
      const accessToken = await getFreshShowcaseAccessToken()
      const [code, body] = accessToken
        ? await this.httpAuthGet(url, storeId)
        : await this.httpGet(url, storeId)

      if (code < 200 || code > 299) {
        if (this.isMerchantAuthExpired(code, body)) {
          throw new Error(`Merchant auth expired while fetching store service status: ${body || code}`)
        }

        return null
      }

      const row = this.parseFirstObject(body)
      if (!row) return null

      return this.parseStoreServiceStatus(row, storeId)
    }, null)
  }
    async isStoreWriteAllowed(storeIdInput?: string | null): Promise<boolean> {
    const status = await this.fetchStoreServiceStatus(storeIdInput)
    if (!status) return true

    const serviceStatus = status.serviceStatus.trim().toLowerCase()

    return Boolean(
      status.isWriteAllowed &&
      serviceStatus !== 'read_only' &&
      serviceStatus !== 'deleted'
    )
  }

  async updateStoreServiceStatus(input: {
    storeId?: string | null
    planType?: string | null
    serviceStatus?: string | null
    serviceEndAt?: string | null
    deleteAt?: string | null
    isWriteAllowed?: boolean | null
  }): Promise<boolean> {
    const storeId = this.requireStoreId(input.storeId)

    const payload: Record<string, ShowcaseRepositoryJson> = {
      store_id: storeId,
      updated_at: new Date().toISOString()
    }

    if (input.planType != null) payload.plan_type = input.planType
    if (input.serviceStatus != null) payload.service_status = input.serviceStatus
    if (input.serviceEndAt !== undefined) payload.service_end_at = input.serviceEndAt
    if (input.deleteAt !== undefined) payload.delete_at = input.deleteAt
    if (input.isWriteAllowed != null) payload.is_write_allowed = input.isWriteAllowed

    const url = this.restUrl(this.storesTable())
    const [code, body] = await this.httpAuthPost(url, payload, 'resolution=merge-duplicates,return=representation', storeId)

    this.lastUpsertCode = code
    this.lastUpsertBody = body

    return code >= 200 && code <= 299
  }
}

export function createShowcaseCloudRepository(config: RepositoryConfigInput = {}): ShowcaseCloudRepository {
  return new ShowcaseCloudRepository(config)
}

export const showcaseCloudRepository = createShowcaseCloudRepository()

export default showcaseCloudRepository