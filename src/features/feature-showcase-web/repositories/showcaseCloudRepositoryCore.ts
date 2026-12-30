import { getShowcaseScopedAuthorization } from '../auth/showcaseGuestIdentity'
import { BookingDepositQuoteChangedError } from '@/contracts/showcase-ui/bookingPayments'
import { ShowcaseChatFacadeRepository } from '../chat/showcaseChatCloudRepository'
import { PushDeviceRepository } from './domains/pushDeviceRepository'
import { AccountRepository } from './domains/accountRepository'
import { AnnouncementRepository } from './domains/announcementRepository'
import { BookingRepository } from './domains/bookingRepository'
import { EmployeeRepository } from './domains/employeeRepository'
import type { ShowcaseEmployee } from '../../../contracts/showcase-ui/employees'
import { StoreProfileRepository } from './domains/storeProfileRepository'
import { CatalogRepository } from './domains/catalogRepository'
import { isMerchantAuthExpiredResponse, requestWithMerchantAuth } from './shared/authHelpers'
import { storeScopedCloudErrorResult } from '../showcaseStoreScopedCloudClient'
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
  CloudBookingAvailability,
  CloudAppointmentSettings,
  CloudAppointmentRequest,
  CloudAppointmentFilterRow,
  MerchantAuthSession,
  MerchantStoreMembership,
  CloudStoreServiceStatus,
  CategoryWriteResult,
  CategoryMutationResult,
  PushDeviceUpsert,
  PushDeviceUnregister,
  ChatConversation,
  ChatMessage,
  ChatThreadSummary,
  UploadBytesInput,
  RepositoryConfigInput,
  RepositoryTableNames,
  RepositoryBucketNames,
  RepositoryEdgeFunctionNames
} from './showcaseRepositoryCommon'
import {
  StoreScopedCloudClient,
  DEFAULT_TABLES,
  DEFAULT_BUCKETS,
  DEFAULT_EDGE_FUNCTIONS,
  resolveSupabaseUrl,
  resolveSupabaseAnonKey,
  normalizeStoreId,
  normalizePathPart,
  createUuidLikeId
} from './showcaseRepositoryCommon'
import { safeParseJsonObject, safeParseJsonArray, parseStringArray } from './shared/responseParser'
import { parseIsoMillis } from '../showcaseDateTime'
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
  private readonly chatRepository: ShowcaseChatFacadeRepository
  private readonly pushDeviceRepository: PushDeviceRepository
  private readonly accountRepository: AccountRepository
  private readonly announcementRepository: AnnouncementRepository
  private readonly employeeRepository: EmployeeRepository
  private readonly bookingRepository: BookingRepository
  private readonly storeProfileRepository: StoreProfileRepository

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
    this.storeProfileRepository = new StoreProfileRepository({
      buildSelectUrl: (...args) => this.buildSelectUrl(...args),
      buildStoragePublicObjectUrl: (...args) => this.buildStoragePublicObjectUrl(...args),
      buildStorageUploadPath: (...args) => this.buildStorageUploadPath(...args),
      encodeEq: (...args) => this.encodeEq(...args),
      executeOnce: (...args) => this.executeOnce(...args),
      httpAuthGet: (...args) => this.httpAuthGet(...args),
      httpAuthPatch: (...args) => this.httpAuthPatch(...args),
      httpAuthPost: (...args) => this.httpAuthPost(...args),
      httpAuthPutBytes: (...args) => this.httpAuthPutBytes(...args),
      httpGet: (...args) => this.httpGet(...args),
      isMerchantAuthExpired: (...args) => this.isMerchantAuthExpired(...args),
      parseFirstObject: (...args) => this.parseFirstObject(...args),
      parseObjectArray: (...args) => this.parseObjectArray(...args),
      requireStoreId: (...args) => this.requireStoreId(...args),
      restUrl: (...args) => this.restUrl(...args),
      storageObjectUrl: (...args) => this.storageObjectUrl(...args),
      storeImagesBucket: (...args) => this.storeImagesBucket(...args),
      removeStorageObject: async (bucket, path, storeId) => {
        const url = this.storageObjectUrl(bucket, 'placeholder').replace(/\/placeholder$/, '')
        return this.httpAuthRequest(url, 'DELETE', { prefixes: [path] }, 'return=representation', storeId)
      },
      storeProfileTable: (...args) => this.storeProfileTable(...args),
      storePwaProfileTable: (...args) => this.storePwaProfileTable(...args),
      storesTable: (...args) => this.storesTable(...args),
      recordUpsertResult: (code, body) => {
        this.lastUpsertCode = code
        this.lastUpsertBody = body
      },
      recordStoreImageUploadResult: (code, body) => {
        this.lastStoreImageUploadCode = code
        this.lastStoreImageUploadBody = body
      }
    })
    this.employeeRepository = new EmployeeRepository({
      httpAuthPatch: (...args) => this.httpAuthPatch(...args),
      requireStoreId: (...args) => this.requireStoreId(...args),
      restUrl: (...args) => this.restUrl(...args),
      encodeEq: (...args) => this.encodeEq(...args),
      httpAuthGet: (...args) => this.httpAuthGet(...args),
      httpAuthPost: (...args) => this.httpAuthPost(...args),
      parseObjectArray: (...args) => this.parseObjectArray(...args)
    })
    this.bookingRepository = new BookingRepository({
      appointmentRequestsTable: (...args) => this.appointmentRequestsTable(...args),
      appointmentSettingsTable: (...args) => this.appointmentSettingsTable(...args),
      buildSelectUrl: (...args) => this.buildSelectUrl(...args),
      encodeEq: (...args) => this.encodeEq(...args),
      executeOnce: (...args) => this.executeOnce(...args),
      httpAuthGet: (...args) => this.httpAuthGet(...args),
      httpAuthPatch: (...args) => this.httpAuthPatch(...args),
      httpAuthPost: (...args) => this.httpAuthPost(...args),
      httpGet: (...args) => this.httpGet(...args),
      httpPatch: (...args) => this.httpPatch(...args),
      httpPost: (...args) => this.httpPost(...args),
      parseFirstObject: (...args) => this.parseFirstObject(...args),
      parseObjectArray: (...args) => this.parseObjectArray(...args),
      requireStoreId: (...args) => this.requireStoreId(...args),
      restUrl: (...args) => this.restUrl(...args),
      urlEncode: (...args) => this.urlEncode(...args),
      recordUpsertResult: (code, body) => {
        this.lastUpsertCode = code
        this.lastUpsertBody = body
      }
    })
    this.announcementRepository = new AnnouncementRepository({
      removeStorageObject: async (bucket, path, storeId) => {
        const url = this.storageObjectUrl(bucket, 'placeholder').replace(/\/placeholder$/, '')
        return this.httpAuthRequest(url, 'DELETE', { prefixes: [path] }, 'return=representation', storeId)
      },
      announcementImagesBucket: (...args) => this.announcementImagesBucket(...args),
      announcementsTable: (...args) => this.announcementsTable(...args),
      buildSelectUrl: (...args) => this.buildSelectUrl(...args),
      buildStoragePublicObjectUrl: (...args) => this.buildStoragePublicObjectUrl(...args),
      encodeEq: (...args) => this.encodeEq(...args),
      executeOnce: (...args) => this.executeOnce(...args),
      httpAuthDelete: (...args) => this.httpAuthDelete(...args),
      httpAuthGet: (...args) => this.httpAuthGet(...args),
      httpAuthPost: (...args) => this.httpAuthPost(...args),
      httpAuthPutBytes: (...args) => this.httpAuthPutBytes(...args),
      httpGet: (...args) => this.httpGet(...args),
      httpPost: (...args) => this.httpPost(...args),
      parseFirstObject: (...args) => this.parseFirstObject(...args),
      parseObjectArray: (...args) => this.parseObjectArray(...args),
      requireStoreId: (...args) => this.requireStoreId(...args),
      restUrl: (...args) => this.restUrl(...args),
      storageObjectUrl: (...args) => this.storageObjectUrl(...args),
      recordAnnouncementUpsertResult: (code, body) => {
        this.lastAnnouncementUpsertCode = code
        this.lastAnnouncementUpsertBody = body
      },
      recordDeleteResult: (code, body) => {
        this.lastDeleteCode = code
        this.lastDeleteBody = body
      }
    })
    this.accountRepository = new AccountRepository({
      authUrl: (...args) => this.authUrl(...args),
      buildSelectUrl: (...args) => this.buildSelectUrl(...args),
      encodeEq: (...args) => this.encodeEq(...args),
      executeOnce: (...args) => this.executeOnce(...args),
      httpAuthGet: (...args) => this.httpAuthGet(...args),
      merchantStoreMembershipsTable: (...args) => this.merchantStoreMembershipsTable(...args),
      parseFirstObject: (...args) => this.parseFirstObject(...args),
      parseObjectArray: (...args) => this.parseObjectArray(...args),
      request: (...args) => this.request(...args),
      requireStoreId: (...args) => this.requireStoreId(...args),
      getSession: () => this.currentMerchantSession,
      setSession: session => this.setMerchantSession(session),
      setAuthCode: code => { this.lastMerchantAuthCode = code },
      setAuthBody: body => { this.lastMerchantAuthBody = body },
      setBindingCode: code => { this.lastMerchantBindingCode = code },
      setBindingBody: body => { this.lastMerchantBindingBody = body }
    })
    this.pushDeviceRepository = new PushDeviceRepository({
      fetchStorePwaProfile: (...args) => this.fetchStorePwaProfile(...args),
      httpAuthPost: (...args) => this.httpAuthPost(...args),
      httpPost: (...args) => this.httpPost(...args),
      pushDevicesTable: (...args) => this.pushDevicesTable(...args),
      requireStoreId: (...args) => this.requireStoreId(...args),
      restUrl: (...args) => this.restUrl(...args),
      sendPushUrl: () => this.functionUrl(this.edgeFunctions.sendPush),
      setUpsertCode: code => { this.lastUpsertCode = code },
      setUpsertBody: body => { this.lastUpsertBody = body },
      setPushCode: code => { this.lastAnnouncementPushCode = code },
      setPushBody: body => { this.lastAnnouncementPushBody = body }
    })
    this.chatRepository = new ShowcaseChatFacadeRepository({
      buildChatStorageUploadPath: (...args) => this.buildChatStorageUploadPath(...args),
      buildSelectUrl: (...args) => this.buildSelectUrl(...args),
      buildStoragePublicObjectUrl: (...args) => this.buildStoragePublicObjectUrl(...args),
      chatConversationsTable: (...args) => this.chatConversationsTable(...args),
      chatImagesBucket: (...args) => this.chatImagesBucket(...args),
      chatMessagesTable: (...args) => this.chatMessagesTable(...args),
      chatThreadSummariesView: (...args) => this.chatThreadSummariesView(...args),
      encodeEq: (...args) => this.encodeEq(...args),
      executeOnce: (label, block, fallback) => this.executeOnce(label, block, fallback),
      httpAuthDelete: (...args) => this.httpAuthDelete(...args),
      httpAuthGet: (...args) => this.httpAuthGet(...args),
      httpAuthPatch: (...args) => this.httpAuthPatch(...args),
      httpGet: (...args) => this.httpGet(...args),
      httpPatch: (...args) => this.httpPatch(...args),
      httpPost: (...args) => this.httpPost(...args),
      httpPutBytes: (...args) => this.httpPutBytes(...args),
      parseFirstObject: (...args) => this.parseFirstObject(...args),
      parseIsoMillis: (...args) => this.parseIsoMillis(...args),
      parseObjectArray: (...args) => this.parseObjectArray(...args),
      parseStringArray: (...args) => this.parseStringArray(...args),
      requireStoreId: (...args) => this.requireStoreId(...args),
      restUrl: (...args) => this.restUrl(...args),
      storageObjectUrl: (...args) => this.storageObjectUrl(...args),
      setUpsertCode: code => { this.lastUpsertCode = code },
      setUpsertBody: body => { this.lastUpsertBody = body },
      setDeleteCode: code => { this.lastDeleteCode = code },
      setDeleteBody: body => { this.lastDeleteBody = body },
      setUploadCode: code => { this.lastStoreImageUploadCode = code },
      setUploadBody: body => { this.lastStoreImageUploadBody = body }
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
      removeStorageObject: async (bucket, path, storeId) => {
        const url = this.storageObjectUrl(bucket, 'placeholder').replace(/\/placeholder$/, '')
        const result = await this.httpAuthRequest(url, 'DELETE', { prefixes: [path] }, 'return=representation', storeId)
        return result
      },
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


  private async request(url: string, options: ShowcaseRepositoryRequestOptions = {}): Promise<ShowcaseRepositoryHttpResult> {
    try {
      return await this.scopedCloud.request(url, options)
    } catch (error) {
      const result = storeScopedCloudErrorResult(error, 'Network error')

      if ((options.method || 'GET') === 'GET') {
        this.markReadFailure({
          label: 'request',
          message: result.body,
          url
        })
      }

      return result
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
    scopeClientId?: string | null,
    prefer = 'return=minimal'
  ): Promise<[number, string | null]> {
    return this.httpAuthRequest(url, 'DELETE', null, prefer, scopeStoreId, scopeClientId)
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


  private parseIsoMillis(value: unknown): number | null {
    return parseIsoMillis(value)
  }

  private parseStringArray(value: unknown): string[] {
    return parseStringArray(value)
  }

async fetchCategories(storeIdInput?: string | null, merchant = false): Promise<CloudCategory[]> {
    return this.catalogRepository.fetchCategories(storeIdInput, merchant)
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
    deferCategoryLookup?: boolean
    requireSuccess?: boolean
  } = {}): Promise<DemoDish[]> {
    return this.catalogRepository.fetchDishesPaged(input)
  }

  async fetchDishesByIds(
    storeIdInput: string | null | undefined,
    dishIdsInput: string[],
    requireSuccess = false
  ): Promise<DemoDish[]> {
    return this.catalogRepository.fetchDishesByIds(storeIdInput, dishIdsInput, requireSuccess)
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
    depositOnly?: boolean
    minPrice?: number | null
    maxPrice?: number | null
    hiddenOnly?: boolean
    includeHidden?: boolean
    sortMode?: string | null
    limit?: number
    offset?: number
    deferCategoryLookup?: boolean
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

  async mutateCategory(input: {
    storeId: string
    action: 'create' | 'rename' | 'delete'
    categoryId?: string | null
    expectedName?: string | null
    name?: string | null
  }): Promise<CategoryMutationResult> {
    return this.catalogRepository.mutateCategory(input)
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

  async upsertDishFromDemo(storeIdInput: string | null | undefined, dish: DemoDish, guard?: {
    expectedUpdatedAt: number | null; categoryId: string; nameChanged: boolean; descriptionChanged: boolean
  }): Promise<boolean> {
    return this.catalogRepository.upsertDishFromDemo(storeIdInput, dish, guard)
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

  async deleteDishById(storeIdInput: string | null | undefined, dishIdInput: string, expectedUpdatedAt?: number): Promise<boolean> {
    return this.catalogRepository.deleteDishById(storeIdInput, dishIdInput, expectedUpdatedAt)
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

  async reorderCategories(input: {
    storeId: string
    expectedIds: string[]
    orderedIds: string[]
  }): Promise<CategoryWriteResult> {
    return this.catalogRepository.reorderCategories(input)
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
    return this.storeProfileRepository.uploadStoreImageBytes(input)
  }

  async deleteStoreProfileImageByUrl(storeId: string, url: string): Promise<boolean> {
    return this.storeProfileRepository.deleteStoreProfileImageByUrl(storeId, url)
  }

  async fetchStoreProfile(storeIdInput?: string | null): Promise<CloudStoreProfile | null> {
    return this.storeProfileRepository.fetchStoreProfile(storeIdInput)
  }

  async fetchStorePwaProfile(storeIdInput?: string | null): Promise<CloudStorePwaProfile | null> {
    return this.storeProfileRepository.fetchStorePwaProfile(storeIdInput)
  }

  async upsertStoreProfile(profileInput: CloudStoreProfile): Promise<boolean> {
    return this.storeProfileRepository.upsertStoreProfile(profileInput)
  }
  async loadEmployees(storeId: string): Promise<ShowcaseEmployee[]> {
    return this.employeeRepository.load(storeId)
  }
  async loadBookingEmployees(storeId: string): Promise<ShowcaseEmployee[]> {
    return this.employeeRepository.load(storeId, true)
  }

  async saveEmployee(storeId: string, employee: ShowcaseEmployee): Promise<boolean> {
    return this.employeeRepository.save(storeId, employee)
  }
  async employeeRemovalPlan(storeId: string, employee: ShowcaseEmployee) {
    return this.employeeRepository.removalPlan(storeId, employee)
  }
  async removeEmployee(storeId: string, employee: ShowcaseEmployee): Promise<void> {
    return this.employeeRepository.remove(storeId, employee)
  }

  async fetchDepositQuote(storeId: string, clientId: string, dishId: string): Promise<unknown> {
    return this.bookingPaymentAction(storeId, 'quote', { dishId }, clientId)
  }

  async bookingPaymentAction(storeId: string, action: string, payload: Record<string, unknown> = {}, clientId?: string): Promise<unknown> {
    const body = { ...payload, storeId, action } as ShowcaseRepositoryJson
    let code: number
    let text: string | null
    if (process.env.NEXT_PUBLIC_BOOKING_PAYMENTS_BACKEND === 'vercel') {
      const send = (authorization: string) => this.request('/api/booking-payments', {
        method: 'POST', body, authorization,
        extraHeaders: clientId ? { 'x-ndjc-client-id': clientId } : {}
      })
      const result = clientId
        ? await send(await getShowcaseScopedAuthorization(clientId))
        : await requestWithMerchantAuth(send)
      code = result.code
      text = result.body
    } else {
      const url = this.functionUrl('booking_payments')
      ;[code, text] = clientId
        ? await this.httpPost(url, body, null, storeId, clientId)
        : await this.httpAuthPost(url, body, null, storeId)
    }
    if (code === 409 && text) {
      try {
        if (JSON.parse(text)?.error === 'deposit_quote_changed') throw new BookingDepositQuoteChangedError()
      } catch (error) {
        if (error instanceof BookingDepositQuoteChangedError) throw error
      }
    }
    if (code < 200 || code >= 300 || !text) throw new Error('Payment service unavailable or access denied.')
    return JSON.parse(text) as unknown
  }

  async fetchRescheduleSlots(input: Parameters<BookingRepository['fetchRescheduleSlots']>[0]): ReturnType<BookingRepository['fetchRescheduleSlots']> {
    return this.bookingRepository.fetchRescheduleSlots(input)
  }

  async rescheduleBooking(input: Parameters<BookingRepository['rescheduleBooking']>[0]): ReturnType<BookingRepository['rescheduleBooking']> {
    return this.bookingRepository.rescheduleBooking(input)
  }

  async fetchBookingAvailability(storeId: string, dishId: string): Promise<CloudBookingAvailability | null> {
    return this.bookingRepository.fetchBookingAvailability(storeId, dishId)
  }

  async saveBookingChanges(input: {
    storeId: string; bookingId: string; employeeId: string | null; status: string; updatedAt: string
    schedule?: { date: string; time: string }
  }) {
    return this.bookingRepository.saveBookingChanges(input)
  }

  async assignBookingEmployee(storeId: string, bookingId: string, employeeId: string, updatedAt: string) {
    return this.bookingRepository.assignBookingEmployee(storeId, bookingId, employeeId, updatedAt)
  }

  async fetchAppointmentSettings(storeIdInput?: string | null): Promise<CloudAppointmentSettings | null> {
    return this.bookingRepository.fetchAppointmentSettings(storeIdInput)
  }

  async upsertAppointmentSettings(settingsInput: CloudAppointmentSettings): Promise<boolean> {
    return this.bookingRepository.upsertAppointmentSettings(settingsInput)
  }

  async submitAppointmentRequest(input: {
    requestId: string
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
    return this.bookingRepository.submitAppointmentRequest(input)
  }

  async fetchMerchantCalendarRequests(storeId: string, startDate: string, endDate: string): Promise<CloudAppointmentRequest[]> {
    return this.bookingRepository.fetchMerchantCalendarRequests(storeId, startDate, endDate)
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
    employee?: string | null
    limit?: number
    offset?: number
    orderedForList?: boolean
    onPageReady?: (rows: CloudAppointmentRequest[]) => void
  } = {}): Promise<CloudAppointmentRequest[]> {
    return this.bookingRepository.fetchAppointmentRequests(input)
  }

  async notificationReceipts(input: {
    storeId: string; clientId: string; kind: 'booking' | 'announcement'; mark?: boolean; localKeys?: string[]
  }): Promise<{ count: number; keys: string[] }> {
    const [code, body] = await this.httpPost(this.restUrl('rpc/ndjc_notification_receipts'), {
      p_store_id: input.storeId, p_client_id: input.clientId, p_kind: input.kind,
      p_mark: Boolean(input.mark), p_local_keys: input.localKeys || []
    }, null, input.storeId, input.clientId)
    if (code < 200 || code >= 300 || !body) throw new Error('Unable to refresh notification receipts.')
    const row = JSON.parse(body) as { count?: unknown; keys?: unknown }
    if (typeof row.count !== 'number' || !Array.isArray(row.keys)) throw new Error('Invalid notification receipts.')
    return { count: Math.max(0, row.count), keys: row.keys.filter((k): k is string => typeof k === 'string') }
  }

  async fetchBookingBadge(input: {
    storeId: string; clientId?: string; merchant: boolean; today: string
    seenKeys?: string[]; includeKeys?: boolean
  }): Promise<{ count: number; keys: string[] }> {
    return this.bookingRepository.fetchBookingBadge(input)
  }

  async fetchAppointmentCalendarDates(input: import('./domains/bookingRepository').BookingCalendarDateQuery): Promise<string[]> {
    return this.bookingRepository.fetchAppointmentCalendarDates(input)
  }

  async fetchAppointmentFilterRows(input: {
    storeId?: string | null
    clientId?: string | null
    merchant?: boolean
    limit?: number
  } = {}): Promise<CloudAppointmentFilterRow[]> {
    return this.bookingRepository.fetchAppointmentFilterRows(input)
  }

  async fetchAppointmentRequestsForMerchant(storeIdInput?: string | null): Promise<CloudAppointmentRequest[]> {
    return this.bookingRepository.fetchAppointmentRequestsForMerchant(storeIdInput)
  }

  async fetchAppointmentRequestsForClient(
    storeIdInput: string | null | undefined,
    clientIdInput: string
  ): Promise<CloudAppointmentRequest[]> {
    return this.bookingRepository.fetchAppointmentRequestsForClient(storeIdInput, clientIdInput)
  }

async updateAppointmentStatus(input: {
  storeId?: string | null
  appointmentId: string
  status: string
  expectedStatus?: string
  expectedUpdatedAt?: string | null
}): Promise<boolean> {
    return this.bookingRepository.updateAppointmentStatus(input)
  }

async cancelAppointmentByCustomer(input: {
  storeId?: string | null
  appointmentId: string
  clientId: string
  expectedUpdatedAt?: string | null
}): Promise<boolean> {
    return this.bookingRepository.cancelAppointmentByCustomer(input)
  }

  async fetchAnnouncements(input: {
    storeId?: string | null
    includeDrafts?: boolean
    limit?: number
    offset?: number
    throwOnError?: boolean
  } = {}): Promise<CloudAnnouncement[]> {
    return this.announcementRepository.fetchAnnouncements(input)
  }

  async fetchPublishedAnnouncementById(storeId: string, id: string): Promise<CloudAnnouncement | null> {
    return this.announcementRepository.fetchPublishedAnnouncementById(storeId, id)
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
    return this.announcementRepository.upsertAnnouncement(input)
  }

  async saveAnnouncementDraft(input: {
    storeId: string; id: string; coverUrl: string | null
    coverImageVariants: ShowcaseImageVariants | null; body: string; expectedRevision: number | null
  }): Promise<CloudAnnouncement | null> {
    return this.announcementRepository.saveAnnouncementDraft(input)
  }

  async deleteAnnouncementDrafts(storeId: string, items: Array<{ id: string; revision: number | null }>): Promise<boolean> {
    return this.announcementRepository.deleteAnnouncementDrafts(storeId, items)
  }

  async publishAnnouncement(input: {
    storeId?: string | null
    id: string
    coverUrl: string
    coverImageVariants: ShowcaseImageVariants | null
    body: string
    expectedRevision?: number | null
  }): Promise<{ announcement: CloudAnnouncement; total: number } | null> {
    return this.announcementRepository.publishAnnouncement(input)
  }

  async deleteAnnouncement(storeIdInput: string | null | undefined, idInput: string): Promise<boolean> {
    return this.announcementRepository.deleteAnnouncement(storeIdInput, idInput)
  }

  async deleteAnnouncements(storeIdInput: string | null | undefined, idsInput: string[]): Promise<boolean> {
    return this.announcementRepository.deleteAnnouncements(storeIdInput, idsInput)
  }

  async incrementAnnouncementViewCount(input: {
    storeId?: string | null
    announcementId: string
  }): Promise<boolean> {
    return this.announcementRepository.incrementAnnouncementViewCount(input)
  }

  async deleteUnpublishedAnnouncementUpload(storeId: string, url: string): Promise<boolean> {
    return this.announcementRepository.deleteUnpublishedAnnouncementUpload(storeId, url)
  }

  async uploadAnnouncementImageBytes(input: UploadBytesInput): Promise<string | null> {
    return this.announcementRepository.uploadAnnouncementImageBytes(input)
  }

    buildConversationId(storeIdInput: string, clientIdInput: string): string {
    return this.chatRepository.buildConversationId(storeIdInput, clientIdInput)
  }

  async upsertChatConversation(
    conversationIdInput: string,
    storeIdInput: string,
    clientIdInput: string
  ): Promise<boolean> {
    return this.chatRepository.upsertChatConversation(conversationIdInput, storeIdInput, clientIdInput)
  }

  async findChatConversation(input: {
    storeId?: string | null
    clientId: string
  }): Promise<ChatConversation | null> {
    return this.chatRepository.findChatConversation(input)
  }

  async findOrCreateChatConversation(input: {
    storeId?: string | null
    clientId: string
    customerName?: string | null
    customerContact?: string | null
  }): Promise<ChatConversation | null> {
    return this.chatRepository.findOrCreateChatConversation(input)
  }

  async fetchChatMessages(input: {
    storeId?: string | null
    clientId?: string | null
    conversationId: string
    limit?: number
  }): Promise<ChatMessage[]> {
    return this.chatRepository.fetchChatMessages(input)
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
    return this.chatRepository.insertChatMessage(input)
  }

  async touchChatConversation(
    storeIdInput: string | null | undefined,
    conversationIdInput: string,
    clientIdInput?: string | null
  ): Promise<boolean> {
    return this.chatRepository.touchChatConversation(storeIdInput, conversationIdInput, clientIdInput)
  }

  async markChatMessagesRead(input: {
    storeId?: string | null
    clientId?: string | null
    conversationId: string
    readerRole: string
  }): Promise<boolean> {
    return this.chatRepository.markChatMessagesRead(input)
  }
  async markUserMessagesRead(
    storeIdInput: string | null | undefined,
    conversationIdInput: string,
    clientIdInput?: string | null
  ): Promise<boolean> {
    return this.chatRepository.markUserMessagesRead(storeIdInput, conversationIdInput, clientIdInput)
  }

  async fetchChatThreadSummaries(input: {
    storeId?: string | null
    limit?: number
  } = {}): Promise<ChatThreadSummary[]> {
    return this.chatRepository.fetchChatThreadSummaries(input)
  }

  async updateChatThreadPinned(input: {
    storeId?: string | null
    conversationId: string
    pinned: boolean
  }): Promise<boolean> {
    return this.chatRepository.updateChatThreadPinned(input)
  }

  async deleteChatThread(
    storeIdInput: string | null | undefined,
    conversationIdInput: string
  ): Promise<boolean> {
    return this.chatRepository.deleteChatThread(storeIdInput, conversationIdInput)
  }

  async uploadChatImageBytes(input: UploadBytesInput): Promise<string | null> {
    return this.chatRepository.uploadChatImageBytes(input)
  }

  async disableGuestDevicePush(storeId: string, clientId: string, deviceInstallId: string): Promise<boolean> {
    const result = await this.request(this.restUrl('rpc/ndjc_disable_guest_device_push'), {
      method: 'POST', scopeStoreId: storeId, scopeClientId: clientId,
      body: { p_store_id: storeId, p_device_install_id: deviceInstallId }
    })
    return result.code >= 200 && result.code < 300
  }

  async upsertPushDevice(input: PushDeviceUpsert): Promise<boolean> {
    return this.pushDeviceRepository.upsertPushDevice(input)
  }

  async disableGuestAnnouncementPush(storeId: string, clientId: string, deviceInstallId: string): Promise<boolean> {
    const result = await this.request(this.restUrl('rpc/ndjc_disable_guest_announcement_push'), {
      method: 'POST', scopeStoreId: storeId, scopeClientId: clientId,
      body: { p_store_id: storeId, p_device_install_id: deviceInstallId }
    })
    return result.code >= 200 && result.code < 300
  }

  async unregisterPushDevice(input: PushDeviceUnregister): Promise<boolean> {
    return this.pushDeviceRepository.unregisterPushDevice(input)
  }

  async dispatchChatPush(input: {
    storeId?: string | null
    conversationId: string
    messageId: string
    title: string
    body: string
    senderRole: string
    targetAudience?: string | null
    openAs?: string | null
    targetClientId?: string | null
    senderClientId?: string | null
  }): Promise<boolean> {
    return this.pushDeviceRepository.dispatchChatPush(input)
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
    return this.pushDeviceRepository.dispatchAppointmentPush(input)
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
    return this.pushDeviceRepository.dispatchAnnouncementPush(input)
  }

  async signInMerchant(input: {
    loginName: string
    password: string
  }): Promise<MerchantAuthSession | null> {
    return this.accountRepository.signInMerchant(input)
  }

  async signOutMerchant(): Promise<void> {
    return this.accountRepository.signOutMerchant()
  }

  async fetchMerchantStoreMemberships(authUserIdInput?: string | null): Promise<MerchantStoreMembership[]> {
    return this.accountRepository.fetchMerchantStoreMemberships(authUserIdInput)
  }
    async fetchMerchantBindingForCurrentStore(storeIdInput: string): Promise<MerchantStoreMembership | null> {
    return this.accountRepository.fetchMerchantBindingForCurrentStore(storeIdInput)
  }

  async fetchMerchantBindingForStoreAndAuthUser(
    storeIdInput: string,
    authUserIdInput: string
  ): Promise<MerchantStoreMembership | null> {
    return this.accountRepository.fetchMerchantBindingForStoreAndAuthUser(storeIdInput, authUserIdInput)
  }

  async verifyMerchantCurrentPassword(input: {
    email: string
    password: string
    authUserId: string
  }) {
    return this.accountRepository.verifyMerchantCurrentPassword(input)
  }

  async updateMerchantPassword(input: {
    newPassword: string
    currentPassword: string
    authUserId: string
  }): Promise<'updated' | 'session_expired' | 'unconfirmed' | 'failed'> {
    return this.accountRepository.updateMerchantPassword(input)
  }

  async updateMerchantLoginName(input: {
    newLoginName: string
  }): Promise<boolean> {
    return this.accountRepository.updateMerchantLoginName(input)
  }

  async fetchStoreServiceStatus(storeIdInput?: string | null): Promise<CloudStoreServiceStatus | null> {
    return this.storeProfileRepository.fetchStoreServiceStatus(storeIdInput)
  }
    async isStoreWriteAllowed(storeIdInput?: string | null): Promise<boolean> {
    return this.storeProfileRepository.isStoreWriteAllowed(storeIdInput)
  }

  async updateStoreServiceStatus(input: {
    storeId?: string | null
    planType?: string | null
    serviceStatus?: string | null
    serviceEndAt?: string | null
    deleteAt?: string | null
    isWriteAllowed?: boolean | null
  }): Promise<boolean> {
    return this.storeProfileRepository.updateStoreServiceStatus(input)
  }
}

export function createShowcaseCloudRepository(config: RepositoryConfigInput = {}): ShowcaseCloudRepository {
  return new ShowcaseCloudRepository(config)
}

export const showcaseCloudRepository = createShowcaseCloudRepository()

export default showcaseCloudRepository
