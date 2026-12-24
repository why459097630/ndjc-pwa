import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import type { Session } from '@supabase/supabase-js'
import { loadPublishedAnnouncementsFromStorage, savePublishedAnnouncementsToStorage } from '../../../src/features/feature-showcase-web/showcaseModels'
import { queueAnnouncementImageCleanup, flushAnnouncementImageCleanup } from '../../../src/features/feature-showcase-web/view-model/showcaseAnnouncementImageCleanup'
import { getShowcaseSupabaseClient } from '../../../src/features/feature-showcase-web/auth/showcaseAuthSessionManager'
import {
  createShowcaseCloudRepository,
  showcaseCloudRepository
} from '../../../src/features/feature-showcase-web/showcaseCloudRepository'

process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.invalid'
process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY = 'test-anon-key'

function createRepository() {
  return createShowcaseCloudRepository({
    supabaseUrl: 'https://example.invalid',
    supabaseAnonKey: 'test-anon-key',
    defaultStoreId: 'store-1'
  })
}

function mockMerchantSession(t: TestContext) {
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

test('public announcement reads retain scope, pagination and legacy image fallback', async t => {
  const requests: { url: URL; headers: Headers; method: string | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: new URL(String(input)), headers: new Headers(init?.headers), method: init?.method })
    if (requests.length === 1) return new Response('column cover_image_variants does not exist', { status: 400 })
    return Response.json([{ id: 'a1', store_id: 'store-1', body: 'Hello', status: 'published', view_count: 3 }])
  })
  const repository = createRepository()
  assert.ok(showcaseCloudRepository)
  const rows = await repository.fetchAnnouncements({ storeId: 'store-1', limit: 4, offset: 2 })
  assert.equal(rows[0].body, 'Hello')
  assert.equal(rows[0].viewCount, 3)
  assert.equal(requests.length, 2)
  for (const r of requests) {
    assert.equal(r.method, 'GET')
    assert.equal(r.url.pathname, '/rest/v1/announcements')
    assert.equal(r.url.searchParams.get('store_id'), 'eq.store-1')
    assert.equal(r.url.searchParams.get('status'), 'eq.published')
    assert.equal(r.url.searchParams.get('limit'), '4')
    assert.equal(r.url.searchParams.get('offset'), '2')
    assert.equal(r.headers.get('x-ndjc-store-id'), 'store-1')
  }
  assert.match(requests[0].url.searchParams.get('select') || '', /cover_image_variants/)
  assert.doesNotMatch(requests[1].url.searchParams.get('select') || '', /cover_image_variants/)
})

test('announcement saves keep authenticated legacy fallback and facade diagnostics', async t => {
  mockMerchantSession(t)
  const requests: { url: URL; headers: Headers; method: string | undefined; body: BodyInit | null | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: new URL(String(input)), headers: new Headers(init?.headers), method: init?.method, body: init?.body })
    if (requests.length === 1) return new Response('column cover_image_variants does not exist', { status: 400 })
    return Response.json([{ id: 'a1', store_id: 'store-1', body: 'Hello', status: 'published' }])
  })
  const repository = createRepository()
  const saved = await repository.upsertAnnouncement({ id: 'a1', storeId: 'store-1', body: ' Hello ', status: 'published' })
  assert.equal(saved?.id, 'a1')
  assert.equal(saved?.body, 'Hello')
  assert.equal(repository.lastAnnouncementUpsertCode, 200)
  assert.ok(repository.lastAnnouncementUpsertBody)
  assert.equal(requests.length, 2)
  for (const r of requests) {
    assert.equal(r.method, 'POST')
    assert.equal(r.url.searchParams.get('on_conflict'), 'store_id,id')
    assert.equal(r.headers.get('authorization'), 'Bearer test-token')
  }
  assert.match(String(requests[0].body), /cover_image_variants/)
  assert.doesNotMatch(String(requests[1].body), /cover_image_variants/)
})

test('draft deletion and view counts retain their separate request and diagnostic paths @EDITNEWS-06', async t => {
  mockMerchantSession(t)
  const requests: { url: URL; method: string | undefined; body: BodyInit | null | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: new URL(String(input)), method: init?.method, body: init?.body })
    return init?.method === 'DELETE' ? Response.json([{ id: 'a1' }]) : new Response('recorded', { status: 200 })
  })
  const repository = createRepository()
  assert.equal(await repository.deleteAnnouncement('store-1', ' a1 '), true)
  assert.equal(repository.lastDeleteCode, 200)
  assert.equal(repository.lastDeleteBody, '[{"id":"a1"}]')
  assert.equal(requests[0].url.searchParams.get('status'), 'eq.draft')
  assert.equal(requests[0].url.searchParams.get('id'), 'eq.a1')
  assert.equal(await repository.deleteAnnouncements('store-1', []), true)
  assert.equal(await repository.incrementAnnouncementViewCount({ storeId: 'store-1', announcementId: 'a1' }), true)
  assert.equal(repository.lastAnnouncementUpsertCode, 200)
  assert.equal(repository.lastAnnouncementUpsertBody, 'recorded')
  assert.equal(requests.length, 2)
  assert.equal(requests[1].url.pathname, '/rest/v1/rpc/ndjc_inc_announcement_view_count')
  assert.equal(requests[1].method, 'POST')
  assert.deepEqual(JSON.parse(String(requests[1].body)), { p_store_id: 'store-1', p_announcement_id: 'a1' })
})

test('announcement image uploads retain the storage path and shared diagnostics', async t => {
  mockMerchantSession(t)
  const requests: { url: URL; method: string | undefined; headers: Headers }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: new URL(String(input)), method: init?.method, headers: new Headers(init?.headers) })
    return new Response('uploaded', { status: 200 })
  })
  const repository = createRepository()
  const url = await repository.uploadAnnouncementImageBytes({
    storeId: 'store-1', pathPrefix: 'cover', fileName: 'cover.png',
    contentType: 'image/png', bytes: new Uint8Array([1])
  })
  assert.equal(url, 'https://example.invalid/storage/v1/object/public/announcement-images/store-1/cover.png')
  assert.equal(requests[0].url.pathname, '/storage/v1/object/announcement-images/store-1/cover.png')
  assert.equal(requests[0].method, 'PUT')
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-token')
  assert.equal(repository.lastAnnouncementUpsertCode, 200)
  assert.equal(repository.lastAnnouncementUpsertBody, 'uploaded')
})
test('transactional publication uses the merchant RPC and returns queued recipient count', async t => {
  mockMerchantSession(t)
  const requests: { url: URL; headers: Headers; body: unknown }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: new URL(String(input)), headers: new Headers(init?.headers), body: init?.body })
    return Response.json({
      announcement: { id: 'a1', store_id: 'store-1', body: 'Hello', status: 'published' },
      event_id: 'event-1', total: 2
    })
  })
  const repo = createRepository()
  const result = await repo.publishAnnouncement({
    storeId: 'store-1', id: 'a1', coverUrl: 'https://example.com/cover',
    coverImageVariants: null, body: 'Hello'
  })
  assert.equal(result?.announcement.id, 'a1')
  assert.equal(result?.total, 2)
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/ndjc_publish_announcement_checked')
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-token')
  assert.equal(JSON.parse(String(requests[0].body)).p_id, 'a1')
})

test('failed transactional publication preserves diagnostics and does not fall back to direct writes', async t => {
  mockMerchantSession(t)
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    return Response.json({ message: 'denied' }, { status: 403 })
  })
  const repo = createRepository()
  assert.equal(await repo.publishAnnouncement({
    storeId: 'store-1', id: 'a1', coverUrl: 'https://example.com/cover',
    coverImageVariants: null, body: 'Hello'
  }), null)
  assert.equal(calls, 1)
  assert.equal(repo.lastAnnouncementUpsertCode, 403)
})

test('notification deep links request only the published activity in the current store @NEWS-05', async t => {
  let requested: URL | null = null
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    requested = new URL(String(input))
    return Response.json([{ id: 'a1', store_id: 'store-1', body: 'Hello', status: 'published' }])
  })
  const item = await createRepository().fetchPublishedAnnouncementById('store-1', 'a1')
  assert.equal(item?.id, 'a1')
  const url = requested as URL | null
  assert.equal(url?.searchParams.get('store_id'), 'eq.store-1')
  assert.equal(url?.searchParams.get('id'), 'eq.a1')
  assert.equal(url?.searchParams.get('status'), 'eq.published')
})

test('announcement pages distinguish empty results from read failures and use stable ordering @NEWS-03', async t => {
  const urls: URL[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    urls.push(new URL(String(input)))
    return urls.length === 1 ? Response.json([]) : new Response('unavailable', { status: 503 })
  })
  const repository = createRepository()
  assert.deepEqual(await repository.fetchAnnouncements({ storeId: 'store-1', throwOnError: true }), [])
  await assert.rejects(repository.fetchAnnouncements({ storeId: 'store-1', throwOnError: true }), /Failed to load announcements/)
  assert.equal(urls[0].searchParams.get('order'), 'updated_at.desc,id.desc')
})

test('draft deletion requires every requested row and cleanup rejects foreign objects', async t => {
  mockMerchantSession(t)
  const requests: { url: URL; headers: Headers }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: new URL(String(input)), headers: new Headers(init?.headers) })
    return new URL(String(input)).pathname.includes('/storage/')
      ? Response.json([{ name: 'store-1/image_abcd-large.jpg' }])
      : Response.json([{ id: 'a1' }])
  })
  const repository = createRepository()
  assert.equal(await repository.deleteAnnouncements('store-1', ['a1', 'a2']), false)
  assert.equal(requests[0].headers.get('prefer'), 'return=representation')
  assert.equal(await repository.deleteUnpublishedAnnouncementUpload('store-1', 'https://evil.invalid/image_abcd-large.jpg'), false)
  assert.equal(await repository.deleteUnpublishedAnnouncementUpload('store-1', 'https://example.invalid/storage/v1/object/public/announcement-images/other/image_abcd-large.jpg'), false)
  assert.equal(requests.length, 1)
  assert.equal(await repository.deleteUnpublishedAnnouncementUpload('store-1', 'https://example.invalid/storage/v1/object/public/announcement-images/store-1/image_abcd-large.jpg'), true)
  assert.equal(requests[1].url.pathname, '/storage/v1/object/announcement-images')
})

test('notification lookup distinguishes a server error from an absent announcement', async t => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => ++calls === 1
    ? new Response('unavailable', { status: 503 }) : Response.json([]))
  const repo = createRepository()
  await assert.rejects(repo.fetchPublishedAnnouncementById('store-1', 'a1'), /Failed to load announcement/)
  assert.equal(await repo.fetchPublishedAnnouncementById('store-1', 'a1'), null)
})

test('image-only announcements survive caching and failed image cleanup is retried', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map<string, string>()
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) }
  } } })
  try {
    const url = 'https://example.invalid/storage/v1/object/public/announcement-images/store-1/image_11111111-1111-4111-8111-111111111111-large.jpg'
    savePublishedAnnouncementsToStorage('store-1', [{ id: 'a1', coverUrl: url, body: '', updatedAt: Date.now(), viewCount: 0 }])
    assert.equal(loadPublishedAnnouncementsFromStorage('store-1')[0]?.coverUrl, url)
    assert.deepEqual(loadPublishedAnnouncementsFromStorage('store-2'), [])
    savePublishedAnnouncementsToStorage('store-1', [])
    assert.deepEqual(loadPublishedAnnouncementsFromStorage('store-1'), [])
    mockMerchantSession(t)
    const requests: RequestInit[] = []
    t.mock.method(globalThis, 'fetch', async (_input: string | URL | Request, init?: RequestInit) => {
      requests.push(init || {})
      return requests.length === 1 ? new Response('unavailable', { status: 503 })
        : requests.length === 2 ? Response.json([])
        : Response.json([{ name: 'store-1/image_11111111-1111-4111-8111-111111111111-large.jpg' }])
    })
    const repo = createRepository()
    queueAnnouncementImageCleanup('store-1', [url, url, 'https://other.invalid/unrelated.jpg'])
    await flushAnnouncementImageCleanup('store-1', repo)
    await flushAnnouncementImageCleanup('store-1', repo)
    await flushAnnouncementImageCleanup('store-1', repo)
    await flushAnnouncementImageCleanup('store-1', repo)
    assert.equal(requests.length, 3)
    assert.equal(requests[1].method, 'DELETE')
    assert.deepEqual(JSON.parse(String(requests[1].body)), { prefixes: ['store-1/image_11111111-1111-4111-8111-111111111111-large.jpg'] })
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})
