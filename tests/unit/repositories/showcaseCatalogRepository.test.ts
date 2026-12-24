import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getShowcaseSupabaseClient } from '../../../src/features/feature-showcase-web/auth/showcaseAuthSessionManager'
import { createDefaultDemoDish } from '../../../src/features/feature-showcase-web/showcaseModels'
import { createShowcaseCloudRepository } from '../../../src/features/feature-showcase-web/showcaseCloudRepository'

function createRepository() {
  return createShowcaseCloudRepository({
    supabaseUrl: 'https://example.invalid',
    supabaseAnonKey: 'test-anon-key',
    defaultStoreId: 'store-1'
  })
}

test('catalog facade loads categories, dishes and images with the existing store scope', async t => {
  const requests: { url: URL; headers: Headers; method: string | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    requests.push({ url, headers: new Headers(init?.headers), method: init?.method })

    if (url.pathname.endsWith('/categories')) {
      return Response.json(url.searchParams.get('offset') === '0' ? [{ id: 'cat-1', name: 'Tea', sort_order: 1 }] : [])
    }
    if (url.pathname.endsWith('/dishes')) {
      return Response.json([{ id: 'dish-1', name: 'Tea cup', price: 12, category_id: 'cat-1' }])
    }
    if (url.pathname.endsWith('/dish_images')) {
      return Response.json([{ dish_id: 'dish-1', image_url: 'https://images.invalid/tea.png' }])
    }
    throw new Error('Unexpected request: ' + url.pathname)
  })

  const repository = createRepository()
  const dishes = await repository.fetchDishesPaged({ storeId: 'store-1', limit: 8, offset: 2 })

  assert.equal(dishes.length, 1)
  assert.equal(dishes[0].id, 'dish-1')
  assert.equal(dishes[0].category, 'Tea')
  assert.equal(dishes[0].originalPrice, 12)
  assert.deepEqual(dishes[0].imageUrls, ['https://images.invalid/tea.png'])
  assert.deepEqual(requests.map(item => item.url.pathname), [
    '/rest/v1/categories',
    '/rest/v1/categories',
    '/rest/v1/dishes',
    '/rest/v1/dish_images'
  ])
  for (const request of requests) {
    assert.equal(request.method, 'GET')
    assert.equal(request.headers.get('x-ndjc-store-id'), 'store-1')
    assert.equal(request.headers.get('apikey'), 'test-anon-key')
    assert.equal(request.url.searchParams.get('store_id'), 'eq.store-1')
  }
  assert.equal(requests[2].url.searchParams.get('limit'), '8')
  assert.equal(requests[2].url.searchParams.get('offset'), '2')
})

test('catalog write results remain on the facade and rejected storage paths stay local', async t => {
  const requests: { url: string; method: string | undefined; body: BodyInit | null | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(input), method: init?.method, body: init?.body })
    return new Response('recorded', { status: 200 })
  })

  const repository = createRepository()
  assert.equal(await repository.incrementDishClickCount('store-1', 'dish-1'), true)
  assert.equal(repository.lastUpsertCode, 200)
  assert.equal(repository.lastUpsertBody, 'recorded')
  assert.equal(requests.length, 1)
  assert.match(requests[0].url, /\/rest\/v1\/rpc\/ndjc_inc_dish_click_count$/)
  assert.equal(requests[0].method, 'POST')
  assert.equal(requests[0].body, JSON.stringify({ p_store_id: 'store-1', p_dish_id: 'dish-1' }))

  assert.equal(await repository.deleteDishImageByUrl(
    'store-1',
    'https://example.invalid/storage/v1/object/public/dish-images/other-store/photo.png'
  ), false)
  assert.equal(repository.lastDeleteCode, 403)
  assert.equal(repository.lastDeleteBody, 'Storage object does not belong to current store.')
  assert.equal(requests.length, 1)
})

test('category validation and failed catalog reads preserve their fallbacks', async t => {
  let requests = 0
  t.mock.method(globalThis, 'fetch', async () => {
    requests++
    throw new Error('offline')
  })
  const repository = createRepository()
  assert.deepEqual(await repository.ensureCategoryExists('store-1', ' '), {
    ok: false,
    errorMessage: 'Add category failed. Category name is blank.',
    errorCode: 0,
    errorBody: null
  })
  assert.equal(requests, 0)
  await assert.rejects(repository.fetchCategories('store-1'), /Unable to load item categories/)
  assert.equal(requests, 1)
  assert.equal(repository.lastReadFailureLabel, 'request')
  assert.equal(repository.lastReadFailureMessage, 'offline')
})
test('catalog reads service duration and keeps legacy items on the store default', async t => {
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    const path = new URL(String(input)).pathname
    if (path.endsWith('/categories') || path.endsWith('/dish_images')) return Response.json([])
    if (path.endsWith('/dishes')) return Response.json([
      { id: 'haircut', name: 'Haircut', price: 20, booking_duration_minutes: 30 },
      { id: 'color', name: 'Color', price: 60, booking_duration_minutes: 90 },
      { id: 'legacy', name: 'Legacy', price: 10 }
    ])
    throw new Error('Unexpected request: ' + path)
  })
  const dishes = await createRepository().fetchDishesPaged({ storeId: 'store-1', limit: 8, offset: 0 })
  assert.deepEqual(dishes.map(dish => dish.bookingDurationMinutes), [30, 90, null])
})


test('catalog writes the service duration and clears it for the store default', async t => {
  process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.invalid'
  process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY = 'test-anon-key'
  const session = {
    access_token: 'test-token',
    refresh_token: 'test-refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: 'user-1', aud: 'authenticated', role: 'authenticated',
      email: 'merchant@example.com', app_metadata: {}, user_metadata: {},
      created_at: '2026-01-01T00:00:00Z'
    }
  }
  t.mock.method(getShowcaseSupabaseClient().auth, 'getSession', async () => ({ data: { session }, error: null }))
  const payloads: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    if (new URL(String(input)).pathname.endsWith('/rpc/ndjc_save_catalog_item_with_deposit') && init?.method === 'POST') {
      payloads.push(JSON.parse(String(init.body)).p_dish)
      return new Response('true', { status: 200 })
    }
    return new Response('[]', { status: 200 })
  })
  const repository = createRepository()
  for (const duration of [90, null]) {
    const dish = createDefaultDemoDish({ id: 'dish-1', name: 'Color', bookingDurationMinutes: duration })
    assert.equal(await repository.upsertDishFromDemo('store-1', dish, {
      expectedUpdatedAt: null, categoryId: 'cat-1', nameChanged: true, descriptionChanged: true
    }), true)
  }
  assert.equal(payloads.length, 2)
  assert.deepEqual(payloads.map(payload => typeof payload === 'object' && payload !== null && 'booking_duration_minutes' in payload
    ? payload.booking_duration_minutes : undefined), [90, null])
})


test('favorite lookups batch all IDs and reject incomplete availability checks', async t => {
  const ids = Array.from({ length: 301 }, (_, i) => 'dish-' + i)
  const batches: number[] = []
  let fail = false
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith('/categories') || url.pathname.endsWith('/dish_images')) return Response.json([])
    if (url.pathname.endsWith('/dishes')) {
      const batch = (url.searchParams.get('id') || '').slice(4, -1).split(',').map(id => id.replace(/^"|"$/g, ''))
      batches.push(batch.length)
      if (fail && batches.length === 2) return Response.json({ message: 'Unavailable' }, { status: 503 })
      return Response.json(batch.map(id => ({ id, name: id })))
    }
    throw new Error('Unexpected request: ' + url.pathname)
  })
  const repository = createRepository()
  assert.equal((await repository.fetchDishesByIds('store-1', ids, true)).length, 301)
  assert.deepEqual(batches, [100, 100, 100, 1])
  batches.length = 0
  fail = true
  await assert.rejects(repository.fetchDishesByIds('store-1', ids, true), /availability/)
})

test('deposit filter uses the merchant-only paginated RPC without changing public queries', async t => {
  const session = {
    access_token: 'test-token', refresh_token: 'test-refresh', token_type: 'bearer',
    expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'user-1', aud: 'authenticated', role: 'authenticated', email: 'merchant@example.com',
      app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
  }
  t.mock.method(getShowcaseSupabaseClient().auth, 'getSession', async () => ({ data: { session }, error: null }))
  const calls: { path: string; body: Record<string, unknown> }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(input)).pathname
    if (path.includes('/rpc/')) calls.push({ path, body: JSON.parse(String(init?.body)) })
    return Response.json([])
  })
  const repository = createRepository()
  await repository.fetchDishesFilteredPage({ storeId: 'store-1', includeHidden: true, depositOnly: true,
    recommendedOnly: true, searchQuery: 'Hair', limit: 10, offset: 20 })
  await repository.fetchDishesFilteredPage({ storeId: 'store-1', includeHidden: true, depositOnly: false })
  await repository.fetchDishesFilteredPage({ storeId: 'store-1', includeHidden: false, depositOnly: true })
  assert.deepEqual(calls.map(x => x.path), [
    '/rest/v1/rpc/ndjc_admin_deposit_catalog_page',
    '/rest/v1/rpc/ndjc_admin_catalog_page',
    '/rest/v1/rpc/ndjc_public_catalog_with_deposits'
  ])
  assert.equal(calls[0].body.p_offset, 20)
  assert.equal(calls[0].body.p_limit, 10)
  assert.equal(calls[0].body.p_recommended, true)
  assert.equal(calls[0].body.p_search, 'Hair')
})
