import { resolveCurrentPushAppOrigin, resolvePushEnvironmentFromOrigin } from '../shared/pushEnvironment'
import type { CloudAnnouncement, ShowcaseImageVariants, ShowcaseRepositoryJson, UploadBytesInput } from '../showcaseRepositoryCommon'
import { SHOWCASE_PAGE_SIZE, buildI18nValue, createUuidLikeId, jsonRecord, normalizePathPart, pickI18nText } from '../showcaseRepositoryCommon'
import { jsonNullableString, jsonNumber, jsonString, isCloudImageVariantSchemaError, parseCloudImageVariants, stripCloudImageVariantColumns } from '../shared/responseParser'
import { formatIsoUtcMillis, parseIsoMillis } from '../../showcaseDateTime'

type AnnouncementRepositoryContext = {
  requireStoreId: (storeId: string | null | undefined) => string
  encodeEq: (value: string) => string
  announcementsTable: () => string
  announcementImagesBucket: () => string
  buildSelectUrl: (table: string, query: string) => string
  buildStoragePublicObjectUrl: (bucket: string, path: string) => string
  restUrl: (path: string) => string
  storageObjectUrl: (bucket: string, path: string) => string
  executeOnce: <T>(label: string, block: () => Promise<T>, fallback: T) => Promise<T>
  parseObjectArray: (body: string | null) => Record<string, unknown>[]
  parseFirstObject: (body: string | null) => Record<string, unknown> | null
  httpGet: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpPost: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthGet: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthPost: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  removeStorageObject: (bucket: string, path: string, storeId: string) => Promise<[number, string | null]>
  httpAuthDelete: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null, prefer?: string) => Promise<[number, string | null]>
  httpAuthPutBytes: (url: string, bytes: Blob | ArrayBuffer | Uint8Array, contentType: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  recordAnnouncementUpsertResult: (code: number, body: string | null) => void
  recordDeleteResult: (code: number, body: string | null) => void
}

export class AnnouncementRepository {
  constructor(private readonly context: AnnouncementRepositoryContext) {}

  private parseAnnouncement(raw: Record<string, unknown>, storeIdFallback: string): CloudAnnouncement {
    const bodyFallback = jsonString(raw, 'body')
    const bodyI18n = jsonRecord(raw, 'body_i18n')
    const body = pickI18nText(bodyI18n, bodyFallback)

    return {
      revision: typeof raw.revision === 'number' ? raw.revision : null,
      id: jsonString(raw, 'id'),
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      coverUrl: jsonNullableString(raw, 'cover_url'),
      coverImageVariants: parseCloudImageVariants(raw.cover_image_variants),
      body,
      status: jsonString(raw, 'status', 'draft'),
      updatedAt: parseIsoMillis(raw.updated_at),
      createdAt: parseIsoMillis(raw.created_at),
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
    throwOnError?: boolean
  } = {}): Promise<CloudAnnouncement[]> {
    const storeId = this.context.requireStoreId(input.storeId)
    const defaultLimit = input.includeDrafts
      ? SHOWCASE_PAGE_SIZE.adminAnnouncements
      : SHOWCASE_PAGE_SIZE.publicAnnouncements
    const limit = Math.max(1, Math.min(Number(input.limit || defaultLimit), 300))
    const offset = Math.max(0, Number(input.offset || 0))

const query = [
  'select=id,store_id,cover_url,cover_image_variants,title,title_i18n,body,body_i18n,status,updated_at,created_at,view_count,revision',
  `store_id=${this.context.encodeEq(storeId)}`,
  input.includeDrafts ? '' : `status=${encodeURIComponent('eq.published')}`,
  'order=updated_at.desc,id.desc',
  `limit=${limit}`,
  `offset=${offset}`
].filter(Boolean).join('&')

const legacyQuery = [
  'select=id,store_id,cover_url,title,title_i18n,body,body_i18n,status,updated_at,created_at,view_count,revision',
  `store_id=${this.context.encodeEq(storeId)}`,
  input.includeDrafts ? '' : `status=${encodeURIComponent('eq.published')}`,
  'order=updated_at.desc,id.desc',
  `limit=${limit}`,
  `offset=${offset}`
].filter(Boolean).join('&')

    const url = this.context.buildSelectUrl(this.context.announcementsTable(), query)
    const legacyUrl = this.context.buildSelectUrl(this.context.announcementsTable(), legacyQuery)

    const load = async () => {
      let [code, body] = input.includeDrafts
        ? await this.context.httpAuthGet(url, storeId)
        : await this.context.httpGet(url, storeId)

      if ((code < 200 || code > 299) && isCloudImageVariantSchemaError(body)) {
        const legacyResult = input.includeDrafts
          ? await this.context.httpAuthGet(legacyUrl, storeId)
          : await this.context.httpGet(legacyUrl, storeId)

        code = legacyResult[0]
        body = legacyResult[1]
      }

      if (code < 200 || code > 299) throw new Error('Failed to load announcements.')

      return this.context.parseObjectArray(body).map(row => this.parseAnnouncement(row, storeId))
    }
    return input.throwOnError ? load() : this.context.executeOnce('fetchAnnouncements', load, [])
  }

  async fetchPublishedAnnouncementById(storeIdInput: string, idInput: string): Promise<CloudAnnouncement | null> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const id = idInput.trim()
    if (!id) return null
    const query = [
      'select=id,store_id,cover_url,cover_image_variants,title,title_i18n,body,body_i18n,status,updated_at,created_at,view_count,revision',
      'store_id=' + this.context.encodeEq(storeId), 'id=' + this.context.encodeEq(id),
      'status=' + this.context.encodeEq('published'), 'limit=1'
    ].join('&')
    const [code, body] = await this.context.httpGet(
      this.context.buildSelectUrl(this.context.announcementsTable(), query), storeId
    )
    if (code < 200 || code > 299) throw new Error('Failed to load announcement.')
    const row = this.context.parseFirstObject(body)
    return row ? this.parseAnnouncement(row, storeId) : null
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
    const storeId = this.context.requireStoreId(input.storeId)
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

    const url = this.context.restUrl(`${this.context.announcementsTable()}?on_conflict=store_id,id&select=*`)
    let [code, body] = await this.context.httpAuthPost(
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

      const legacyResult = await this.context.httpAuthPost(
        url,
        legacyPayload,
        'resolution=merge-duplicates,return=representation',
        storeId
      )

      code = legacyResult[0]
      body = legacyResult[1]
    }

    this.context.recordAnnouncementUpsertResult(code, body)

    if (code < 200 || code > 299) return null

    const row = this.context.parseFirstObject(body)
    if (!row) return null

    return this.parseAnnouncement(row, storeId)
  }

  async saveAnnouncementDraft(input: {
    storeId: string; id: string; coverUrl: string | null
    coverImageVariants: ShowcaseImageVariants | null; body: string; expectedRevision: number | null
  }): Promise<CloudAnnouncement | null> {
    const storeId = this.context.requireStoreId(input.storeId)
    const [code, body] = await this.context.httpAuthPost(this.context.restUrl('rpc/ndjc_save_announcement_draft'), {
      p_store: storeId, p_id: input.id, p_cover: input.coverUrl, p_variants: input.coverImageVariants,
      p_body: input.body, p_expected: input.expectedRevision
    }, null, storeId)
    this.context.recordAnnouncementUpsertResult(code, body)
    const row = code >= 200 && code < 300 ? this.context.parseFirstObject(body) : null
    return row?.id ? this.parseAnnouncement(row, storeId) : null
  }

  async publishAnnouncement(input: {
    storeId?: string | null
    id: string
    coverUrl: string
    coverImageVariants: ShowcaseImageVariants | null
    body: string
    expectedRevision?: number | null
  }): Promise<{ announcement: CloudAnnouncement; total: number } | null> {
    const storeId = this.context.requireStoreId(input.storeId)
    const origin = resolveCurrentPushAppOrigin()
    const [code, body] = await this.context.httpAuthPost(
      this.context.restUrl('rpc/ndjc_publish_announcement_checked'),
      {
        p_store: storeId, p_id: input.id, p_cover: input.coverUrl,
        p_variants: input.coverImageVariants, p_body: input.body, p_expected: input.expectedRevision ?? null,
        p_origin: origin, p_environment: resolvePushEnvironmentFromOrigin(origin)
      },
      null, storeId
    )
    this.context.recordAnnouncementUpsertResult(code, body)
    if (code < 200 || code > 299 || !body) return null
    try {
      const result = JSON.parse(body) as { announcement?: Record<string, unknown>; total?: number }
      if (!result.announcement?.id || typeof result.total !== 'number') return null
      return { announcement: this.parseAnnouncement(result.announcement, storeId), total: result.total }
    } catch {
      return null
    }
  }

  async deleteAnnouncementDrafts(storeIdInput: string, items: Array<{ id: string; revision: number | null }>): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const [code, body] = await this.context.httpAuthPost(this.context.restUrl('rpc/ndjc_delete_announcement_drafts'),
      { p_store: storeId, p_items: items }, null, storeId)
    this.context.recordDeleteResult(code, body)
    return code >= 200 && code < 300 && body === 'true'
  }

  async deleteAnnouncement(storeIdInput: string | null | undefined, idInput: string): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const id = String(idInput || '').trim()
    if (!id) return false

    const url = this.context.restUrl(
      `${this.context.announcementsTable()}?store_id=${this.context.encodeEq(storeId)}&id=${this.context.encodeEq(id)}&status=${this.context.encodeEq('draft')}`
    )
    const [code, body] = await this.context.httpAuthDelete(url, storeId, null, 'return=representation')

    this.context.recordDeleteResult(code, body)

    return code >= 200 && code <= 299 && this.context.parseObjectArray(body).some(row => row.id === id)
  }

  async deleteAnnouncements(storeIdInput: string | null | undefined, idsInput: string[]): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const ids = idsInput.map(id => String(id || '').trim()).filter(Boolean)

    if (!ids.length) return true

    const inValue = `in.(${ids.map(id => `"${id.replace(/"/g, '\\"')}"`).join(',')})`
    const url = this.context.restUrl(
      `${this.context.announcementsTable()}?store_id=${this.context.encodeEq(storeId)}&status=${this.context.encodeEq('draft')}&id=${encodeURIComponent(inValue)}`
    )

    const [code, body] = await this.context.httpAuthDelete(url, storeId, null, 'return=representation')

    this.context.recordDeleteResult(code, body)

    const deletedIds = new Set(this.context.parseObjectArray(body).map(row => String(row.id || '')))
    return code >= 200 && code <= 299 && ids.every(id => deletedIds.has(id))
  }

  async incrementAnnouncementViewCount(input: {
    storeId?: string | null
    announcementId: string
  }): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    const announcementId = String(input.announcementId || '').trim()

    if (!announcementId) return false

    const url = this.context.restUrl('rpc/ndjc_inc_announcement_view_count')
    const payload: Record<string, ShowcaseRepositoryJson> = {
      p_store_id: storeId,
      p_announcement_id: announcementId
    }

    const [code, body] = await this.context.httpPost(
      url,
      payload,
      'return=minimal',
      storeId
    )

    this.context.recordAnnouncementUpsertResult(code, body)

    return code >= 200 && code <= 299
  }

  // Storage enforces ownership and refuses to remove referenced objects.
  async deleteUnpublishedAnnouncementUpload(storeIdInput: string, imageUrl: string): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const safeStore = normalizePathPart(storeId)
    const fileName = imageUrl.slice(imageUrl.lastIndexOf('/') + 1)
    if (!/^image_[0-9a-f-]+-(original|large|medium|thumb|blur)\.jpg$/i.test(fileName)) return false
    const path = `${safeStore}/${fileName}`
    const bucket = this.context.announcementImagesBucket()
    if (imageUrl !== this.context.buildStoragePublicObjectUrl(bucket, path)) return false
    const [code, body] = await this.context.removeStorageObject(bucket, path, storeId)
    return code >= 200 && code <= 299 && this.context.parseObjectArray(body).some(row => row.name === path)
  }

  async uploadAnnouncementImageBytes(input: UploadBytesInput): Promise<string | null> {
    const safeStoreId = normalizePathPart(this.context.requireStoreId(input.storeId))
    const cleanFileName = normalizePathPart(input.fileName || `${createUuidLikeId()}.bin`)
    const path = `${safeStoreId}/${cleanFileName}`
    const bucket = this.context.announcementImagesBucket()
    const url = this.context.storageObjectUrl(bucket, path)

    const [code, body] = await this.context.httpAuthPutBytes(
      url,
      input.bytes,
      input.contentType,
      input.storeId
    )

    this.context.recordAnnouncementUpsertResult(code, body)

    if (code < 200 || code > 299) return null

    return this.context.buildStoragePublicObjectUrl(bucket, path)
  }
}