import type { CloudStoreProfile, CloudStorePwaProfile, CloudStoreServiceStatus, ShowcaseRepositoryJson, UploadBytesInput } from '../showcaseRepositoryCommon'
import { buildI18nValue, getFreshShowcaseAccessToken, jsonRecord, pickI18nText } from '../showcaseRepositoryCommon'
import { jsonBoolean, jsonNullableString, jsonString, isCloudImageVariantSchemaError, parseCloudImageVariants, stripCloudImageVariantColumns } from '../shared/responseParser'
import { parseIsoMillis } from '../../showcaseDateTime'

type StoreProfileRepositoryContext = {
  requireStoreId: (storeId: string | null | undefined) => string
  encodeEq: (value: string) => string
  buildSelectUrl: (table: string, query: string) => string
  storeProfileTable: () => string
  storePwaProfileTable: () => string
  storesTable: () => string
  storeImagesBucket: () => string
  restUrl: (path: string) => string
  storageObjectUrl: (bucket: string, path: string) => string
  buildStorageUploadPath: (input: UploadBytesInput) => string
  buildStoragePublicObjectUrl: (bucket: string, path: string) => string
  executeOnce: <T>(label: string, block: () => Promise<T>, fallback: T) => Promise<T>
  parseObjectArray: (body: string | null) => Record<string, unknown>[]
  parseFirstObject: (body: string | null) => Record<string, unknown> | null
  isMerchantAuthExpired: (code: number | null | undefined, body: string | null | undefined) => boolean
  httpGet: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthGet: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthPost: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthPatch: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthPutBytes: (url: string, bytes: Blob | ArrayBuffer | Uint8Array, contentType: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  recordUpsertResult: (code: number, body: string | null) => void
  recordStoreImageUploadResult: (code: number, body: string | null) => void
}

export class StoreProfileRepository {
  constructor(private readonly context: StoreProfileRepositoryContext) {}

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
      updatedAt: parseIsoMillis(raw.updated_at)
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
      updatedAt: parseIsoMillis(raw.updated_at)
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

  async uploadStoreImageBytes(input: UploadBytesInput): Promise<string | null> {
    const path = this.context.buildStorageUploadPath(input)
    const bucket = this.context.storeImagesBucket()
    const url = this.context.storageObjectUrl(bucket, path)

    const [code, body] = await this.context.httpAuthPutBytes(
      url,
      input.bytes,
      input.contentType,
      input.storeId
    )

    this.context.recordStoreImageUploadResult(code, body)

    if (code < 200 || code > 299) return null

    return this.context.buildStoragePublicObjectUrl(bucket, path)
  }

  async fetchStoreProfile(storeIdInput?: string | null): Promise<CloudStoreProfile | null> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const query = [
      'select=*',
      `store_id=${this.context.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.storeProfileTable(), query)

    return this.context.executeOnce('fetchStoreProfile', async () => {
      const [code, body] = await this.context.httpGet(url, storeId)
      if (code < 200 || code > 299) return null

      const row = this.context.parseFirstObject(body)
      if (!row) return null

      return this.parseStoreProfile(row, storeId)
    }, null)
  }

  async fetchStorePwaProfile(storeIdInput?: string | null): Promise<CloudStorePwaProfile | null> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const query = [
      'select=store_id,app_name,merchant_email,short_name,description,notification_icon_url,icon_192_url,icon_512_url,maskable_192_url,maskable_512_url,apple_touch_icon_url,theme_color,background_color,updated_at',
      `store_id=${this.context.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.storePwaProfileTable(), query)

    return this.context.executeOnce('fetchStorePwaProfile', async () => {
      const [code, body] = await this.context.httpGet(url, storeId)
      if (code < 200 || code > 299) return null

      const row = this.context.parseFirstObject(body)
      if (!row) return null

      return this.parseStorePwaProfile(row, storeId)
    }, null)
  }

  async upsertStoreProfile(profileInput: CloudStoreProfile): Promise<boolean> {
    const storeId = this.context.requireStoreId(profileInput.storeId)
    const profile: CloudStoreProfile = {
      ...profileInput,
      storeId
    }

    const table = this.context.storeProfileTable()
    const payload = this.storeProfilePayload(profile)

    const checkQuery = [
      'select=store_id',
      `store_id=${this.context.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const checkUrl = this.context.buildSelectUrl(table, checkQuery)
    const [checkCode, checkBody] = await this.context.httpAuthGet(checkUrl, storeId)

    const exists = checkCode >= 200 &&
      checkCode <= 299 &&
      this.context.parseObjectArray(checkBody).length > 0

    let code = 0
    let body: string | null = null

    if (exists) {
      const patchUrl = this.context.restUrl(`${table}?store_id=${this.context.encodeEq(storeId)}`)
      const result = await this.context.httpAuthPatch(
        patchUrl,
        payload,
        'return=representation',
        storeId
      )

      code = result[0]
      body = result[1]
    } else {
      const postUrl = this.context.restUrl(table)
      const result = await this.context.httpAuthPost(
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
        const patchUrl = this.context.restUrl(`${table}?store_id=${this.context.encodeEq(storeId)}`)
        const retryResult = await this.context.httpAuthPatch(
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
        const patchUrl = this.context.restUrl(`${table}?store_id=${this.context.encodeEq(storeId)}`)
        const legacyResult = await this.context.httpAuthPatch(
          patchUrl,
          legacyPayload,
          'return=representation',
          storeId
        )

        code = legacyResult[0]
        body = legacyResult[1]
      } else {
        const postUrl = this.context.restUrl(table)
        const legacyResult = await this.context.httpAuthPost(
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
          const patchUrl = this.context.restUrl(`${table}?store_id=${this.context.encodeEq(storeId)}`)
          const retryResult = await this.context.httpAuthPatch(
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

    this.context.recordUpsertResult(code, body)

    return code >= 200 && code <= 299
  }

  private parseStoreServiceStatus(raw: Record<string, unknown>, storeIdFallback: string): CloudStoreServiceStatus {
    return {
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      planType: jsonString(raw, 'plan_type', 'standard'),
      serviceStatus: jsonString(raw, 'service_status', 'active'),
      serviceEndAt: jsonNullableString(raw, 'service_end_at'),
      deleteAt: jsonNullableString(raw, 'delete_at'),
      isWriteAllowed: jsonBoolean(raw, 'is_write_allowed', true)
    }
  }

  async fetchStoreServiceStatus(storeIdInput?: string | null): Promise<CloudStoreServiceStatus | null> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const query = [
      'select=*',
      `store_id=${this.context.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.storesTable(), query)

    return this.context.executeOnce('fetchStoreServiceStatus', async () => {
      const accessToken = await getFreshShowcaseAccessToken()
      const [code, body] = accessToken
        ? await this.context.httpAuthGet(url, storeId)
        : await this.context.httpGet(url, storeId)

      if (code < 200 || code > 299) {
        if (this.context.isMerchantAuthExpired(code, body)) {
          throw new Error(`Merchant auth expired while fetching store service status: ${body || code}`)
        }

        return null
      }

      const row = this.context.parseFirstObject(body)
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
    const storeId = this.context.requireStoreId(input.storeId)

    const payload: Record<string, ShowcaseRepositoryJson> = {
      store_id: storeId,
      updated_at: new Date().toISOString()
    }

    if (input.planType != null) payload.plan_type = input.planType
    if (input.serviceStatus != null) payload.service_status = input.serviceStatus
    if (input.serviceEndAt !== undefined) payload.service_end_at = input.serviceEndAt
    if (input.deleteAt !== undefined) payload.delete_at = input.deleteAt
    if (input.isWriteAllowed != null) payload.is_write_allowed = input.isWriteAllowed

    const url = this.context.restUrl(this.context.storesTable())
    const [code, body] = await this.context.httpAuthPost(url, payload, 'resolution=merge-duplicates,return=representation', storeId)

    this.context.recordUpsertResult(code, body)

    return code >= 200 && code <= 299
  }
}