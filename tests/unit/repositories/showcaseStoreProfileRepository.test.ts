import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Session } from '@supabase/supabase-js'
import { getShowcaseSupabaseClient } from '../../../src/features/feature-showcase-web/auth/showcaseAuthSessionManager'
import {
  createShowcaseCloudRepository,
  showcaseCloudRepository,
  type CloudStoreProfile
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

const profile: CloudStoreProfile = {
  storeId: 'store-1',
  title: 'Tea shop',
  subtitle: 'Tea',
  description: '',
  address: '',
  hours: '',
  mapUrl: '',
  extraContactsJson: '[]',
  servicesJson: '[]',
  coverUrl: '',
  logoUrl: '',
  businessStatus: '',
  updatedAt: null
}

test('store profile and PWA reads preserve scoped requests and field mapping', async t => {
  const requests: { url: URL; headers: Headers; method: string | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    requests.push({ url, headers: new Headers(init?.headers), method: init?.method })
    if (url.pathname.endsWith('/store_profiles')) {
      return Response.json([{ store_id: 'store-1', display_name: 'Tea shop', services: ['Tea'] }])
    }
    if (url.pathname.endsWith('/store_pwa_profiles')) {
      return Response.json([{ store_id: 'store-1', app_name: 'Tea app' }])
    }
    throw new Error('Unexpected request: ' + url.pathname)
  })
  const repository = createRepository()
  assert.ok(showcaseCloudRepository)
  const result = await repository.fetchStoreProfile('store-1')
  assert.equal(result?.title, 'Tea shop')
  assert.equal(result?.servicesJson, '["Tea"]')
  const pwa = await repository.fetchStorePwaProfile('store-1')
  assert.equal(pwa?.shortName, 'Tea app')
  assert.deepEqual(requests.map(r => r.url.pathname), ['/rest/v1/store_profiles', '/rest/v1/store_pwa_profiles'])
  for (const r of requests) {
    assert.equal(r.method, 'GET')
    assert.equal(r.url.searchParams.get('store_id'), 'eq.store-1')
    assert.equal(r.headers.get('x-ndjc-store-id'), 'store-1')
    assert.equal(r.headers.get('apikey'), 'test-anon-key')
  }
})

test('service status retains write restrictions and missing-row behavior', async t => {
  let row: Record<string, unknown> | null = { store_id: 'store-1', service_status: 'read_only', is_write_allowed: true }
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    assert.equal(new URL(String(input)).pathname, '/rest/v1/stores')
    return Response.json(row ? [row] : [])
  })
  const repository = createRepository()
  assert.equal(await repository.isStoreWriteAllowed('store-1'), false)
  row = { store_id: 'store-1', service_status: 'active', is_write_allowed: false }
  assert.equal(await repository.isStoreWriteAllowed('store-1'), false)
  row = null
  assert.equal(await repository.fetchStoreServiceStatus('store-1'), null)
  assert.equal(await repository.isStoreWriteAllowed('store-1'), true)
})

test('unauthenticated writes do not send requests and retain facade diagnostics', async t => {
  let requests = 0
  t.mock.method(globalThis, 'fetch', async () => {
    requests++
    throw new Error('Unexpected request')
  })
  const repository = createRepository()
  assert.equal(await repository.upsertStoreProfile(profile), false)
  assert.equal(repository.lastUpsertCode, 0)
  assert.ok(repository.lastUpsertBody)
  assert.equal(await repository.uploadStoreImageBytes({
    storeId: 'store-1', pathPrefix: 'cover', fileName: 'cover.png',
    contentType: 'image/png', bytes: new Uint8Array([1])
  }), null)
  assert.equal(repository.lastStoreImageUploadCode, 0)
  assert.ok(repository.lastStoreImageUploadBody)
  assert.equal(await repository.updateStoreServiceStatus({ storeId: 'store-1', isWriteAllowed: false }), false)
  assert.equal(repository.lastUpsertCode, 0)
  assert.equal(requests, 0)
})

test('profile writes require a returned scoped version and preserve legacy fallback', async t => {
  const client = getShowcaseSupabaseClient()
  const session: Session = {
    access_token: 'test-token', refresh_token: 'test-refresh', token_type: 'bearer',
    expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'user-1', aud: 'authenticated', role: 'authenticated',
      app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
  }
  t.mock.method(client.auth, 'getSession', async () => ({ data: { session }, error: null }))
  const requests: { url: URL; method: string | undefined; body: BodyInit | null | undefined }[] = []
  let mode: 'fallback' | 'empty' | 'wrong' | 'create' = 'fallback'
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: new URL(String(input)), method: init?.method, body: init?.body })
    if (mode === 'fallback' && requests.length === 1)
      return new Response('column cover_image_variants does not exist', { status: 400 })
    if (mode === 'empty') return Response.json([])
    if (mode === 'wrong') return Response.json([{ store_id: 'other', updated_at: '2026-01-02T00:00:00Z' }])
    return Response.json([{ store_id: 'store-1', updated_at: '2026-01-02T00:00:00Z' }])
  })
  const repository = createRepository()
  const version = '2026-01-01T00:00:00.123456+00:00'
  assert.equal(await repository.upsertStoreProfile({ ...profile, version }), true)
  assert.deepEqual(requests.map(r => r.method), ['PATCH', 'PATCH'])
  for (const r of requests) {
    assert.equal(r.url.searchParams.get('store_id'), 'eq.store-1')
    assert.equal(r.url.searchParams.get('updated_at'), 'eq.' + version)
    assert.deepEqual(JSON.parse(String(r.body)).services_json, [])
    assert.equal('title_i18n' in JSON.parse(String(r.body)), false)
  }
  assert.match(String(requests[0].body), /cover_image_variants/)
  assert.doesNotMatch(String(requests[1].body), /cover_image_variants/)
  mode = 'empty'
  assert.equal(await repository.upsertStoreProfile({ ...profile, version }), false)
  assert.equal(repository.lastUpsertCode, 409)
  mode = 'wrong'
  assert.equal(await repository.upsertStoreProfile({ ...profile, version }), false)
  mode = 'create'
  assert.equal(await repository.upsertStoreProfile(profile), true)
  assert.equal(requests[requests.length - 1]?.method, 'POST')
})

test('PWA profile distinguishes an absent store from a failed read', async t => {
  let response = Response.json([])
  t.mock.method(globalThis, 'fetch', async () => response.clone())
  const repository = createRepository()
  assert.equal(await repository.fetchStorePwaProfile('store-1'), null)
  response = Response.json({ message: 'Unavailable' }, { status: 503 })
  await assert.rejects(repository.fetchStorePwaProfile('store-1'), /Unable to load store information/)
})
