import * as guestIdentity from '../../../src/features/feature-showcase-web/auth/showcaseGuestIdentity'
import { trimTrailingSlashes, trimLeadingSlashes, trimSlashes, normalizePathPart } from '../../../src/features/feature-showcase-web/showcaseCloudConfig'
import { trimSlashes as repositoryTrimSlashes, normalizePathPart as repositoryNormalizePathPart } from '../../../src/features/feature-showcase-web/repositories/showcaseRepositoryCommon'
import assert from 'node:assert/strict'
import { beforeEach, test, type TestContext } from 'node:test'
import {
  createShowcaseCloudRepository,
  showcaseCloudRepository,
  DEFAULT_TABLES,
  DEFAULT_BUCKETS,
  DEFAULT_EDGE_FUNCTIONS,
  resolveSupabaseUrl,
  resolveSupabaseAnonKey,
  decodeJwtPayload,
  tokenExpiresAt,
  StoreScopedCloudClient,
  isRawArrayPayload,
  stringifyRequestBody,
  safeParseJsonObject,
  safeParseJsonArray,
  jsonNullableString,
  jsonNumber,
  jsonBoolean,
  parseStringArray,
  parseCloudImageVariants,
  stripCloudImageVariantColumns,
  isCloudImageVariantSchemaError,
  parseIsoMillis,
  formatIsoUtcMillis,
  normalizePushAudience,
  isSupportedPushAudience,
  normalizePushActor,
  normalizePushNotificationImageUrl,
  pushBadgeUrlForPushType,
  type MerchantAuthSession,
  type ShowcaseRepositoryHttpResult
} from '../../../src/features/feature-showcase-web/showcaseCloudRepository'
import type { Session } from '@supabase/supabase-js'
import { safeParseJsonObject as sharedParseObject, parseCloudImageVariants as sharedParseVariants, normalizePushAudience as sharedNormalizeAudience } from '../../../src/features/feature-showcase-web/repositories/shared/responseParser'
import { parseIsoMillis as sharedParseIsoMillis } from '../../../src/features/feature-showcase-web/showcaseDateTime'
import { isStoreScopedCloudSuccess, storeScopedCloudErrorResult } from '../../../src/features/feature-showcase-web/showcaseStoreScopedCloudClient'
import { getShowcaseSupabaseClient } from '../../../src/features/feature-showcase-web/auth/showcaseAuthSessionManager'
import { createShowcaseChatCloudRepository } from '../../../src/features/feature-showcase-web/chat/showcaseChatCloudRepository'
import {
  DEFAULT_TABLES as sharedTables,
  DEFAULT_BUCKETS as sharedBuckets,
  DEFAULT_EDGE_FUNCTIONS as sharedEdgeFunctions
} from '../../../src/features/feature-showcase-web/repositories/shared/repositoryConfig'
import {
  decodeJwtPayload as sharedDecodeJwtPayload,
  tokenExpiresAt as sharedTokenExpiresAt,
  isMerchantAuthExpiredResponse,
  requestWithMerchantAuth
} from '../../../src/features/feature-showcase-web/repositories/shared/authHelpers'

beforeEach(t => {
  if ('mock' in t) t.mock.method(guestIdentity, 'getShowcaseScopedAuthorization', async (clientId: string) => 'Bearer test-guest-' + clientId)
})

function response(code: number, body: string | null): ShowcaseRepositoryHttpResult {
  return { code, body, headers: new Headers({ 'x-test': 'response' }) }
}

test('merchant expiry detection retains the existing response rules', () => {
  assert.equal(isMerchantAuthExpiredResponse(400, 'JWT expired'), true)
  assert.equal(isMerchantAuthExpiredResponse(403, 'invalid JWT'), true)
  assert.equal(isMerchantAuthExpiredResponse(401, 'Unauthorized'), true)
  assert.equal(isMerchantAuthExpiredResponse(401, 'permission denied'), false)
  assert.equal(isMerchantAuthExpiredResponse(403, 'unauthorized'), false)
  assert.equal(isMerchantAuthExpiredResponse(null, null), false)
})

test('successful authenticated requests preserve the response without refreshing', async () => {
  const first = response(200, 'ok')
  let refreshes = 0
  const sent: string[] = []
  const result = await requestWithMerchantAuth(async authorization => {
    sent.push(authorization)
    return first
  }, {
    requireFreshAccessToken: async () => 'old',
    refreshSession: async () => { refreshes++; return { accessToken: 'new' } }
  })

  assert.equal(result, first)
  assert.deepEqual(sent, ['Bearer old'])
  assert.equal(refreshes, 0)
})

test('expired authenticated requests retry once with the refreshed token', async () => {
  const first = response(401, 'JWT expired')
  const second = response(401, 'JWT expired again')
  const sent: string[] = []
  let refreshes = 0
  const result = await requestWithMerchantAuth(async authorization => {
    sent.push(authorization)
    return sent.length === 1 ? first : second
  }, {
    requireFreshAccessToken: async () => 'old',
    refreshSession: async () => { refreshes++; return { accessToken: 'new' } }
  })

  assert.equal(result, second)
  assert.deepEqual(sent, ['Bearer old', 'Bearer new'])
  assert.equal(refreshes, 1)
})

test('refresh failure or an unchanged token preserves the first response', async () => {
  const first = response(401, 'JWT expired')

  for (const refreshSession of [
    async () => null,
    async () => ({ accessToken: 'old' }),
    async (): Promise<null> => { throw new Error('refresh failed') }
  ]) {
    let sends = 0
    const result = await requestWithMerchantAuth(async () => {
      sends++
      return first
    }, {
      requireFreshAccessToken: async () => 'old',
      refreshSession
    })
    assert.equal(result, first)
    assert.equal(sends, 1)
  }
})

test('missing merchant session returns code zero without sending a request', async () => {
  let sends = 0
  const result = await requestWithMerchantAuth(async () => {
    sends++
    return response(200, 'unexpected')
  }, {
    requireFreshAccessToken: async () => { throw new Error('session unavailable') },
    refreshSession: async () => null
  })

  assert.equal(result.code, 0)
  assert.equal(result.body, 'session unavailable')
  assert.equal(sends, 0)
})

test('repository facade preserves scoped read requests and network failure reporting', async t => {
  const requests: { url: string; headers: Headers; method: string | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(input), headers: new Headers(init?.headers), method: init?.method })
    return new Response('[]', { status: 200 })
  })

  const repository = createShowcaseCloudRepository({
    supabaseUrl: 'https://example.invalid',
    supabaseAnonKey: 'test-anon-key',
    defaultStoreId: 'store-1'
  })
  assert.ok(showcaseCloudRepository)
  assert.deepEqual(await repository.fetchCategories('store-1'), [])
  assert.equal(requests.length, 1)
  assert.match(requests[0].url, /^https:\/\/example\.invalid\/rest\/v1\/categories\?/)
  assert.equal(requests[0].method, 'GET')
  assert.equal(requests[0].headers.get('apikey'), 'test-anon-key')
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-anon-key')
  assert.equal(requests[0].headers.get('x-ndjc-store-id'), 'store-1')

  t.mock.method(globalThis, 'fetch', async () => { throw new Error('network unavailable') })
  await assert.rejects(repository.fetchCategories('store-1'), /Unable to load item categories/)
  assert.equal(repository.lastReadFailureLabel, 'request')
  assert.equal(repository.lastReadFailureMessage, 'network unavailable')
  assert.match(repository.lastReadFailureUrl || '', /\/rest\/v1\/categories\?/)
})

process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.invalid'
process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY = 'test-anon-key'

const merchant: MerchantAuthSession = {
  accessToken: 'test-token',
  refreshToken: null,
  authUserId: 'user-1',
  loginName: 'merchant@example.com',
  expiresAt: 2000000000
}

function createRepository() {
  return createShowcaseCloudRepository({
    supabaseUrl: 'https://example.invalid',
    supabaseAnonKey: 'test-anon-key',
    defaultStoreId: 'store-1'
  })
}

function mockSession(t: TestContext) {
  const session: Session = {
    access_token: 'test-token',
    refresh_token: 'test-refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: 'user-1',
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z'
    }
  }
  t.mock.method(getShowcaseSupabaseClient().auth, 'getSession', async () => ({ data: { session }, error: null }))
}

type RecordedRequest = { url: URL; method: string | undefined; headers: Headers; body: string | null }

function mockRequests(t: TestContext, respond: (request: RecordedRequest) => Response) {
  const requests: RecordedRequest[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const request = {
      url: new URL(String(input)),
      method: init?.method,
      headers: new Headers(init?.headers),
      body: init?.body ? String(init.body) : null
    }
    requests.push(request)
    return respond(request)
  })
  return requests
}

test('chat facade preserves conversation identifiers, public scope and creation responses', async t => {
  const requests = mockRequests(t, request => {
    if (request.method === 'GET') return Response.json([])
    return Response.json([{ conversation_id: 'cloud:store-1:client-1', store_id: 'store-1', client_id: 'client-1', customer_name: 'Customer', customer_seq: 3 }])
  })
  const repository = createRepository()
  assert.equal(repository.buildConversationId(' store-1 ', ' client-1 '), 'cloud:store-1:client-1')
  assert.equal(await repository.upsertChatConversation('', 'store-1', 'client-1'), false)
  assert.equal(requests.length, 0)
  const conversation = await repository.findOrCreateChatConversation({ storeId: 'store-1', clientId: 'client-1', customerName: 'Customer' })
  assert.equal(conversation?.id, 'cloud:store-1:client-1')
  assert.equal(conversation?.customerSeq, 3)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].url.searchParams.get('client_id'), 'eq.client-1')
  assert.equal(requests[1].headers.get('x-ndjc-store-id'), 'store-1')
  assert.equal(requests[1].headers.get('x-ndjc-client-id'), 'client-1')
  assert.equal(requests[1].headers.get('authorization'), 'Bearer test-guest-client-1')
  const rows = JSON.parse(requests[1].body || '[]')
  assert.equal(rows[0].conversation_id, conversation?.id)
  assert.equal(rows[0].customer_name, 'Customer')
  assert.equal(repository.lastUpsertCode, 200)
})

test('chat facade preserves message mapping, conversation touch and write diagnostics', async t => {
  const requests = mockRequests(t, request => {
    if (request.method === 'POST') {
      return Response.json([{ id: 'message-1', store_id: 'store-1', conversation_id: 'conversation-1', sender_role: 'user', body: 'Hello', image_urls: ['https://example.invalid/image.png'] }])
    }
    return new Response(null, { status: 204 })
  })
  const repository = createRepository()
  const message = await repository.insertChatMessage({
    storeId: 'store-1', clientId: 'client-1', conversationId: 'conversation-1',
    senderRole: 'user', senderId: 'client-1', body: 'Hello', imageUrls: ['https://example.invalid/image.png']
  })
  assert.equal(message?.body, 'Hello')
  assert.deepEqual(message?.imageUrls, ['https://example.invalid/image.png'])
  assert.equal(requests.length, 2)
  assert.equal(requests[0].url.pathname, '/rest/v1/chat_messages')
  assert.equal(requests[1].method, 'PATCH')
  assert.equal(requests[1].url.pathname, '/rest/v1/chat_conversations')
  assert.equal(repository.lastUpsertCode, 204)
})

test('chat facade keeps read limits, merchant mutations and image bucket configuration', async t => {
  mockSession(t)
  const requests = mockRequests(t, request => {
    if (request.method === 'GET') return Response.json([{ id: 'message-1', conversation_id: 'conversation-1', store_id: 'store-1', body: 'Hello' }])
    return new Response(null, { status: 204 })
  })
  const repository = createShowcaseCloudRepository({
    supabaseUrl: 'https://example.invalid',
    supabaseAnonKey: 'test-anon-key',
    defaultStoreId: 'store-1',
    buckets: { chatImages: 'custom-chat-images' }
  })
  repository.setMerchantSession(merchant)
  const messages = await repository.fetchChatMessages({ storeId: 'store-1', clientId: 'client-1', conversationId: 'conversation-1', limit: 999 })
  assert.equal(messages[0].body, 'Hello')
  assert.equal(requests[0].url.searchParams.get('limit'), '500')
  assert.equal(await repository.markUserMessagesRead('store-1', 'conversation-1'), true)
  assert.equal(requests[1].headers.get('authorization'), 'Bearer test-token')
  assert.equal(requests[1].url.searchParams.get('sender_role'), 'eq.user')
  assert.equal(await repository.updateChatThreadPinned({ storeId: 'store-1', conversationId: 'conversation-1', pinned: true }), true)
  assert.equal(JSON.parse(requests[2].body || '{}').pinned, true)
  assert.equal(await repository.deleteChatThread('store-1', 'conversation-1'), true)
  assert.equal(requests[3].method, 'DELETE')
  assert.equal(requests[4].method, 'DELETE')
  assert.equal(repository.lastDeleteCode, 204)
  const url = await repository.uploadChatImageBytes({
    storeId: 'store-1', clientId: 'client-1', pathPrefix: 'chat', fileName: 'image.png',
    contentType: 'image/png', bytes: new Uint8Array([1, 2, 3])
  })
  assert.match(url || '', /custom-chat-images\/store-1\/client-1\/image.png$/)
  assert.equal(repository.lastStoreImageUploadCode, 204)
})

test('existing chat cloud and relay keep their distinct wire formats', async t => {
  t.mock.method(console, 'error', () => {})
  const requests = mockRequests(t, request => {
    if (request.method === 'GET') return Response.json([{
      id: 'relay-1', conversation_id: 'conversation-1', store_id: 'store-1',
      client_id: 'client-1', from_role: 'client', payload: { text: 'Hello' }
    }])
    return new Response(null, { status: 204 })
  })
  const cloud = createShowcaseChatCloudRepository('TestChat')
  assert.equal(await cloud.enqueueRelay({
    id: 'relay-1', conversationId: 'conversation-1', storeId: 'store-1',
    clientId: 'client-1', fromRole: 'client', payload: { text: 'Hello' }
  }), true)
  assert.equal(requests[0].url.pathname, '/rest/v1/chat_relay')
  assert.equal(requests[0].headers.get('x-ndjc-client-id'), 'client-1')
  assert.equal(JSON.parse(requests[0].body || '{}').from_role, 'client')
  const rows = await cloud.pullRelayByStore('store-1', 'client-1')
  assert.equal(rows[0].id, 'relay-1')
  assert.equal(requests[1].method, 'GET')
  assert.equal(await cloud.deleteRelay('store-1', []), true)
  assert.equal(requests.length, 2)
})

test('chat summary and read updates retain existing filters and failure results', async t => {
  mockSession(t)
  const requests = mockRequests(t, request => {
    if (request.method === 'GET') {
      return Response.json([{
        conversation_id: 'conversation-1', store_id: 'store-1', client_id: 'client-1',
        customer_name: 'Customer', last_message: 'Hello', unread_count: 2, pinned: true
      }])
    }
    return new Response('rejected', { status: 403 })
  })
  const repository = createRepository()
  repository.setMerchantSession(merchant)
  const summaries = await repository.fetchChatThreadSummaries({ storeId: 'store-1', limit: 999 })
  assert.equal(summaries[0].title, 'Customer')
  assert.equal(summaries[0].unreadCount, 2)
  assert.equal(summaries[0].pinned, true)
  assert.equal(requests[0].url.searchParams.get('limit'), '300')
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-token')
  assert.equal(await repository.markChatMessagesRead({
    storeId: 'store-1', clientId: 'client-1', conversationId: 'conversation-1', readerRole: 'user'
  }), false)
  assert.equal(requests[1].url.searchParams.get('sender_role'), 'neq.user')
  assert.equal(requests[1].headers.get('x-ndjc-client-id'), 'client-1')
  assert.equal(repository.lastUpsertCode, 403)
  assert.equal(repository.lastUpsertBody, 'rejected')
})

test('repository configuration exports retain the shared defaults and explicit overrides', () => {
  assert.equal(DEFAULT_TABLES, sharedTables)
  assert.equal(DEFAULT_BUCKETS, sharedBuckets)
  assert.equal(DEFAULT_EDGE_FUNCTIONS, sharedEdgeFunctions)
  assert.equal(DEFAULT_TABLES.appointmentRequests, 'appointment_requests')
  assert.equal(DEFAULT_BUCKETS.chatImages, 'chat-images')
  assert.equal(DEFAULT_EDGE_FUNCTIONS.sendPush, 'send_push')
  assert.equal(resolveSupabaseUrl('https://example.test///'), 'https://example.test')
  assert.equal(resolveSupabaseAnonKey('explicit-key'), 'explicit-key')
})

test('JWT compatibility exports preserve decoding and expiry fallback behavior', t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { atob } })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'window', descriptor)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  t.mock.method(Date, 'now', () => 1_700_000_000_000)
  const jwt = (payload: unknown) => `header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`

  assert.equal(decodeJwtPayload, sharedDecodeJwtPayload)
  assert.equal(tokenExpiresAt, sharedTokenExpiresAt)
  assert.deepEqual(decodeJwtPayload(jwt({ exp: 123.9 })), { exp: 123.9 })
  assert.equal(tokenExpiresAt(jwt({ exp: 123.9 })), 123)
  assert.equal(tokenExpiresAt(jwt({ exp: '456' })), 456)
  assert.equal(tokenExpiresAt(jwt({ exp: '' })), 0)
  assert.equal(tokenExpiresAt(jwt({ exp: 'invalid' })), 1_700_003_600)
  assert.equal(tokenExpiresAt(jwt({})), 1_700_003_600)
  assert.equal(decodeJwtPayload('invalid'), null)
  assert.equal(tokenExpiresAt('header.%%%'), 1_700_003_600)
})


test('shared request serialization preserves JSON, raw arrays and binary bodies', async () => {
  assert.equal(stringifyRequestBody(null), undefined)
  assert.equal(stringifyRequestBody('plain'), 'plain')
  assert.equal(stringifyRequestBody({ name: 'item' }), '{"name":"item"}')
  assert.equal(isRawArrayPayload({ __raw_array__: '[1,2]' }), true)
  assert.equal(stringifyRequestBody({ __raw_array__: '[1,2]' }), '[1,2]')
  assert.equal(stringifyRequestBody({ __raw_array__: [1, 2] }), '[1,2]')
  assert.equal(isRawArrayPayload([1, 2]), false)

  const bytes = new Uint8Array([1, 2, 3, 4])
  const body = stringifyRequestBody(bytes.subarray(1, 3))
  bytes[1] = 9
  assert.ok(body instanceof Blob)
  assert.deepEqual(Array.from(new Uint8Array(await body.arrayBuffer())), [2, 3])
  const buffer = new ArrayBuffer(2)
  assert.equal(stringifyRequestBody(buffer), buffer)
})

test('shared client preserves scoped headers, status and cancellation', async t => {
  const client = new StoreScopedCloudClient({
    supabaseUrl: 'https://example.invalid/',
    supabaseAnonKey: 'key',
    defaultStoreId: 'default-store'
  })
  const controller = new AbortController()
  const requests: { url: string; init?: RequestInit }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(input), init })
    return new Response('denied', { status: 403, headers: { 'x-result': 'denied' } })
  })

  const result = await client.request(client.restUrl('dishes'), {
    method: 'POST',
    body: { name: 'item' },
    authorization: 'Bearer merchant',
    prefer: 'return=representation',
    scopeStoreId: 'store-1',
    scopeClientId: 'client-1',
    extraHeaders: { 'x-ndjc-store-id': 'ignored', 'x-extra': 'value' },
    signal: controller.signal
  })
  const headers = new Headers(requests[0].init?.headers)
  assert.equal(requests[0].url, 'https://example.invalid/rest/v1/dishes')
  assert.equal(requests[0].init?.body, '{"name":"item"}')
  assert.equal(requests[0].init?.signal, controller.signal)
  assert.equal(headers.get('apikey'), 'key')
  assert.equal(headers.get('authorization'), 'Bearer merchant')
  assert.equal(headers.get('content-type'), 'application/json')
  assert.equal(headers.get('prefer'), 'return=representation')
  assert.equal(headers.get('x-ndjc-store-id'), 'store-1')
  assert.equal(headers.get('x-ndjc-client-id'), 'client-1')
  assert.equal(headers.get('x-extra'), 'value')
  assert.equal(result.code, 403)
  assert.equal(result.body, 'denied')
  assert.equal(result.headers.get('x-result'), 'denied')
  assert.equal(isStoreScopedCloudSuccess(result.code), false)
  assert.equal(isStoreScopedCloudSuccess(200), true)
  assert.equal(isStoreScopedCloudSuccess(299), true)
  assert.equal(isStoreScopedCloudSuccess(300), false)
  assert.equal(isStoreScopedCloudSuccess(0), false)

  await client.request(client.authUrl('user'))
  const authHeaders = new Headers(requests[1].init?.headers)
  assert.equal(authHeaders.get('x-ndjc-store-id'), null)
  assert.equal(authHeaders.get('x-ndjc-client-id'), null)
  assert.equal(authHeaders.get('content-type'), null)
  assert.equal(authHeaders.get('authorization'), 'Bearer key')
})


test('shared request errors retain code zero and caller-specific fallback messages', () => {
  const failure = storeScopedCloudErrorResult(new Error('network unavailable'), 'fallback')
  assert.equal(failure.code, 0)
  assert.equal(failure.body, 'network unavailable')
  assert.ok(failure.headers instanceof Headers)
  assert.equal(storeScopedCloudErrorResult(null, 'Network error').body, 'Network error')
  assert.equal(storeScopedCloudErrorResult(null, '').body, '')
  assert.equal(storeScopedCloudErrorResult('offline', '').body, 'offline')
})


test('JSON compatibility exports preserve parsing and field conversions', () => {
  assert.equal(safeParseJsonObject, sharedParseObject)
  assert.deepEqual(safeParseJsonObject('{"id":1}'), { id: 1 })
  assert.equal(safeParseJsonObject('[]'), null)
  assert.equal(safeParseJsonObject('invalid'), null)
  assert.deepEqual(safeParseJsonArray('{"id":1}'), [])
  assert.deepEqual(safeParseJsonArray('[1,2]'), [1, 2])
  assert.equal(jsonNullableString({ value: false }, 'value'), 'false')
  assert.equal(jsonNullableString({ value: '' }, 'value'), null)
  assert.equal(jsonNumber({ value: '12.5' }, 'value'), 12.5)
  assert.equal(jsonNumber({ value: 'bad' }, 'value', 7), 7)
  assert.equal(jsonBoolean({ value: ' 1 ' }, 'value'), true)
  assert.deepEqual(parseStringArray('one, two'), ['one', 'two'])
  assert.deepEqual(parseStringArray('{"value":1}'), [])
})

test('cloud image fields preserve legacy names and schema fallback', () => {
  assert.equal(parseCloudImageVariants, sharedParseVariants)
  assert.deepEqual(parseCloudImageVariants('{"original_url":"original","thumb_url":"thumb"}'), {
    originalUrl: 'original',
    largeUrl: null,
    mediumUrl: null,
    thumbUrl: 'thumb',
    blurDataUrl: null
  })
  assert.equal(parseCloudImageVariants('invalid'), null)
  assert.equal(parseCloudImageVariants([]), null)
  const payload = { name: 'item', image_variants: 'legacy', cover_image_variants: 'cover', logo_image_variants: 'logo' }
  assert.deepEqual(stripCloudImageVariantColumns(payload), { name: 'item' })
  assert.equal(payload.image_variants, 'legacy')
  assert.equal(isCloudImageVariantSchemaError('column image_variants does not exist'), true)
  assert.equal(isCloudImageVariantSchemaError('permission denied'), false)
})

test('time and push compatibility exports preserve existing normalization', () => {
  assert.equal(parseIsoMillis, sharedParseIsoMillis)
  assert.equal(parseIsoMillis('1234'), 1234)
  assert.equal(parseIsoMillis('2024-01-01T00:00:00Z'), Date.parse('2024-01-01T00:00:00Z'))
  assert.equal(parseIsoMillis('invalid'), null)
  assert.equal(formatIsoUtcMillis(0), '1970-01-01T00:00:00.000Z')
  assert.equal(formatIsoUtcMillis(null), null)
  assert.equal(normalizePushAudience, sharedNormalizeAudience)
  assert.equal(normalizePushAudience(' Booking_Merchant '), 'appointment_merchant')
  assert.equal(isSupportedPushAudience('appointment_merchant'), true)
  assert.equal(isSupportedPushAudience('unknown'), false)
  assert.equal(normalizePushActor(' Merchant '), 'merchant')
  assert.equal(normalizePushActor('unknown'), 'public')
  assert.equal(normalizePushNotificationImageUrl(' https://example.test/icon '), 'https://example.test/icon')
  assert.equal(normalizePushNotificationImageUrl('data:image/png;base64,abc'), '')
  assert.equal(pushBadgeUrlForPushType('booking'), '/icons/push/appointment-badge.svg')
})

test('cloud path helpers preserve slash handling and per-segment encoding', () => {
  const cases: Array<[string, string, string, string, string]> = [
    ['', '', '', '', ''],
    ['///', '', '', '', ''],
    ['///a b/中文/%2F///', 'a b/中文/%2F///', '///a b/中文/%2F', 'a b/中文/%2F', 'a%20b/%E4%B8%AD%E6%96%87/%252F'],
    ['a//b', 'a//b', 'a//b', 'a//b', 'a//b'],
    [' x / ', ' x / ', ' x / ', ' x / ', '%20x%20/%20']
  ]

  for (const [input, leading, trailing, both, encoded] of cases) {
    assert.equal(trimLeadingSlashes(input), leading)
    assert.equal(trimTrailingSlashes(input), trailing)
    assert.equal(trimSlashes(input), both)
    assert.equal(normalizePathPart(input), encoded)
  }

  assert.throws(() => normalizePathPart('\uD800'), URIError)
  assert.equal(repositoryTrimSlashes('///a///'), 'a')
  assert.equal(repositoryNormalizePathPart('a/%2F'), 'a/%252F')
})
