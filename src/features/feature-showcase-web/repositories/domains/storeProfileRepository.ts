import { hasOnlyRemoteStoreProfileImages } from '../../storeProfile/showcaseStoreProfileDomain'
import type { CloudStoreProfile, CloudStorePwaProfile, CloudStoreServiceStatus, ShowcaseRepositoryJson, UploadBytesInput } from '../showcaseRepositoryCommon'
import { getFreshShowcaseAccessToken, jsonRecord, pickI18nText } from '../showcaseRepositoryCommon'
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
  removeStorageObject: (bucket: string, path: string, storeId: string) => Promise<[number, string | null]>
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

    const defaultText = (key: string, fallback: string) => {
      const value = jsonRecord(raw, key + '_i18n').default
      return typeof value === 'string' ? value : fallback
    }

    return {
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      defaultTexts: {
        title: defaultText('title', titleFallback),
        subtitle: defaultText('subtitle', subtitleFallback),
        description: defaultText('description', descriptionFallback),
        address: defaultText('address', addressFallback),
        hours: defaultText('hours', hoursFallback),
        businessStatus: defaultText('business_status', businessStatusFallback)
      },
      title: pickI18nText(jsonRecord(raw, 'title_i18n'), titleFallback),
      subtitle: pickI18nText(jsonRecord(raw, 'subtitle_i18n'), subtitleFallback),
      description: pickI18nText(jsonRecord(raw, 'description_i18n'), descriptionFallback),
      address: pickI18nText(jsonRecord(raw, 'address_i18n'), addressFallback),
      hours: pickI18nText(jsonRecord(raw, 'hours_i18n'), hoursFallback),
      mapUrl: jsonString(raw, 'map_url'),
      extraContactsJson: typeof raw.extra_contacts_json === 'string'
        ? raw.extra_contacts_json
        : JSON.stringify(raw.extra_contacts_json ?? raw.extra_contacts ?? []),
      servicesJson: typeof raw.services_json === 'string'
        ? raw.services_json
        : JSON.stringify(raw.services_json ?? raw.services ?? []),
      coverUrl: jsonString(raw, 'cover_url'),
      logoUrl: jsonString(raw, 'logo_url'),
      coverImageVariants: parseCloudImageVariants(raw.cover_image_variants),
      logoImageVariants: parseCloudImageVariants(raw.logo_image_variants),
      businessStatus: pickI18nText(jsonRecord(raw, 'business_status_i18n'), businessStatusFallback),
      version: typeof raw.updated_at === 'string' ? raw.updated_at : null,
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
      sourceIconUrl: jsonString(raw, 'source_icon_url'),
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
      subtitle: profile.subtitle,
      description: profile.description,
      address: profile.address,
      hours: profile.hours,
      map_url: profile.mapUrl,
      extra_contacts_json: JSON.parse(profile.extraContactsJson || '[]'),
      services_json: JSON.parse(profile.servicesJson || '[]'),
      cover_url: profile.coverUrl,
      logo_url: profile.logoUrl,
      cover_image_variants: profile.coverImageVariants || null,
      logo_image_variants: profile.logoImageVariants || null,
      business_status: profile.businessStatus,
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

  async deleteStoreProfileImageByUrl(storeIdInput: string, imageUrl: string): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const bucket = this.context.storeImagesBucket()
    try {
      const url = new URL(imageUrl)
      const marker = '/storage/v1/object/public/' + encodeURIComponent(bucket) + '/'
      if (!url.pathname.startsWith(marker) || url.search || url.hash) return false
      const path = decodeURIComponent(url.pathname.slice(marker.length))
      const parts = path.split('/')
      if (parts.length !== 3 || parts[0] !== storeId ||
          !['logo', 'cover'].includes(parts[1]) || !/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(parts[2])) return false
      if (url.origin !== new URL(this.context.storageObjectUrl(bucket, path)).origin ||
          imageUrl !== this.context.buildStoragePublicObjectUrl(bucket, path)) return false
      const [code, body] = await this.context.removeStorageObject(bucket, path, storeId)
      return code >= 200 && code <= 299 && this.context.parseObjectArray(body).some(row => row.name === path)
    } catch {
      return false
    }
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
      'select=store_id,app_name,merchant_email,short_name,description,source_icon_url,notification_icon_url,icon_192_url,icon_512_url,maskable_192_url,maskable_512_url,apple_touch_icon_url,theme_color,background_color,updated_at',
      `store_id=${this.context.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.storePwaProfileTable(), query)

    const [code, body] = await this.context.httpGet(url, storeId)
    if (code < 200 || code > 299 || body == null) {
      throw new Error('Unable to load store information. Please retry.')
    }

    const row = this.context.parseFirstObject(body)
    return row ? this.parseStorePwaProfile(row, storeId) : null
  }

  async upsertStoreProfile(profileInput: CloudStoreProfile): Promise<boolean> {
    const storeId = this.context.requireStoreId(profileInput.storeId)
    const profile: CloudStoreProfile = {
      ...profileInput,
      storeId
    }

    if (!hasOnlyRemoteStoreProfileImages(profile.logoUrl, profile.coverUrl, profile.logoImageVariants, profile.coverImageVariants)) {
      this.context.recordUpsertResult(400, 'Local image addresses cannot be saved.')
      return false
    }

    const table = this.context.storeProfileTable()
    const payload = this.storeProfilePayload(profile)

    // A missing version means a new profile. Never overwrite an existing row on conflict.
    const version = profile.version || null
    const patchUrl = version
      ? this.context.restUrl(`${table}?store_id=${this.context.encodeEq(storeId)}&updated_at=${this.context.encodeEq(version)}`)
      : null
    const send = (body: Record<string, ShowcaseRepositoryJson>) => patchUrl
      ? this.context.httpAuthPatch(patchUrl, body, 'return=representation', storeId)
      : this.context.httpAuthPost(this.context.restUrl(table), body, 'return=representation', storeId)

    let [code, body] = await send(payload)
    if ((code < 200 || code > 299) && isCloudImageVariantSchemaError(body)) {
      ;[code, body] = await send(stripCloudImageVariantColumns(payload))
    }

    const rows = this.context.parseObjectArray(body)
    const saved = rows.length === 1 && rows[0].store_id === storeId && typeof rows[0].updated_at === 'string'
    if (code >= 200 && code <= 299 && !saved) {
      this.context.recordUpsertResult(409, 'Store profile changed or is no longer writable. Refresh and try again.')
      return false
    }
    this.context.recordUpsertResult(code, body)
    return code >= 200 && code <= 299 && saved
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