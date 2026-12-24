import type { BrowserContext, Route } from '@playwright/test'

export const fixtureStore = 'store_test_000001'
export const fixtureOrigin = 'https://ndjc-test.invalid'
export const defaultGuestId = '00000000-0000-4000-8000-000000000001'
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
const expires = Math.floor(Date.now() / 1000) + 3600
export const guestToken = (id: string) => [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: id, role: 'authenticated', is_anonymous: true, exp: expires }), 'test'].join('.')

export function createCloudFixture() {
  return {
    stores: [{ store_id: fixtureStore, service_status: 'active', is_write_allowed: true }],
    store_pwa_profiles: [{ store_id: fixtureStore, app_name: 'Test Studio', short_name: 'Test Studio' }],
    store_profiles: [{ store_id: fixtureStore, title: 'Test Studio', subtitle: 'Test services', address: '10 Test Street', hours: '9–5' }],
    categories: [
      { id: 'cat-hair', store_id: fixtureStore, name: 'Hair', sort_order: 1 },
      { id: 'cat-care', store_id: fixtureStore, name: 'Care', sort_order: 2 }
    ],
    dishes: [
      { id: 'dish-hair', store_id: fixtureStore, name: 'Test Haircut', original_price: 25, category_id: 'cat-hair', hidden: false, created_at: '2026-01-01T00:00:00Z' },
      { id: 'dish-care', store_id: fixtureStore, name: 'Test Facial', original_price: 40, category_id: 'cat-care', hidden: false, created_at: '2026-01-02T00:00:00Z' },
      { id: 'dish-hidden', store_id: fixtureStore, name: 'Hidden Service', original_price: 10, hidden: true }
    ],
    announcements: [{ id: 'ann-test', store_id: fixtureStore, title: 'Test Studio Update', body: 'Test announcement body', status: 'published', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }],
    dish_images: [], appointment_settings: [], appointment_requests: [],
    chat_conversations: [], chat_messages: [], chat_thread_meta: [], push_devices: []
  }
}

export async function installCloudFixture(context: BrowserContext, options: {
  guestId?: string; sharedData?: Record<string, Record<string, unknown>[]>
  catalogDepositQuote?: (row: Record<string, any>, data: Record<string, Record<string, any>[]>) => unknown
} = {}) {
  const userId = options.guestId || defaultGuestId
  const token = guestToken(userId)
  const user = { id: userId, aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
  // The Next development indicator can cover the mobile navigation bar.
  await context.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style')
      style.textContent = 'nextjs-portal { display: none !important; }'
      document.documentElement.appendChild(style)
    })
  })
  const data: Record<string, Record<string, unknown>[]> = options.sharedData || createCloudFixture()
  const unexpected: string[] = []
  const headers = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'access-control-expose-headers': 'content-range'
  }
  const respond = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) })
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === 'http://127.0.0.1:3100') return route.continue()
    if (url.origin !== fixtureOrigin) {
      unexpected.push(`external ${request.method()} ${url.origin}`)
      return route.abort()
    }
    if (request.method() === 'OPTIONS') return respond(route, {})
    if (url.pathname === '/auth/v1/signup' && request.method() === 'POST') {
      return respond(route, { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: expires, refresh_token: 'test-refresh', user })
    }
    if (['/rest/v1/rpc/ndjc_inc_dish_click_count', '/rest/v1/rpc/ndjc_inc_announcement_view_count'].includes(url.pathname) && request.method() === 'POST') return respond(route, null)
    const body: any = request.method() === 'POST' ? request.postDataJSON() : null
    if (request.method() === 'POST' && ['/rest/v1/rpc/ndjc_public_catalog_page',
      '/rest/v1/rpc/ndjc_public_catalog_with_deposits'].includes(url.pathname)) {
      if (body?.p_store_id !== fixtureStore) return respond(route, { message: 'Store unavailable' }, 403)
      let rows = (data.dishes as Record<string, any>[]).filter(r => r.store_id === body.p_store_id && !r.hidden)
      const category = String(body.p_category || '').trim().toLowerCase()
      const search = String(body.p_search || '').trim().toLowerCase()
      const displayName = (r: Record<string, any>) => {
        const names = (r.name_i18n || {}) as Record<string, string>
        return String(names[body.p_language] || names.default || names.en || names.zh || r.name || '')
      }
      const amount = (r: Record<string, any>) => {
        const price = Number(r.price ?? r.original_price ?? 0), discount = Number(r.discount_price || 0)
        return discount > 0 && discount < price ? discount : price
      }
      if (category) rows = rows.filter(r => (data.categories as Record<string, any>[]).some(c => c.id === r.category_id && c.store_id === body.p_store_id &&
        [c.name, ...Object.values(c.name_i18n || {})].some(n => String(n).trim().toLowerCase() === category)))
      if (search) rows = rows.filter(r => (displayName(r) + ' ' + String(r.name || '')).toLowerCase().includes(search))
      if (body.p_tags?.length) rows = rows.filter(r => body.p_tags.every((tag: string) => Array.isArray(r.tags) && r.tags.includes(tag)))
      if (body.p_recommended) rows = rows.filter(r => r.recommended)
      if (body.p_on_sale) rows = rows.filter(r => Number(r.discount_price || 0) > 0 && Number(r.discount_price) < Number(r.price ?? r.original_price ?? 0))
      if (body.p_min_price != null) rows = rows.filter(r => amount(r) >= Number(body.p_min_price))
      if (body.p_max_price != null) rows = rows.filter(r => amount(r) <= Number(body.p_max_price))
      rows.sort((a, b) => {
        const mode = String(body.p_sort || 'Default')
        const diff = mode === 'PriceAsc' ? amount(a) - amount(b) : mode === 'PriceDesc' ? amount(b) - amount(a)
          : mode === 'NameAsc' ? displayName(a).localeCompare(displayName(b)) : mode === 'NameDesc' ? displayName(b).localeCompare(displayName(a)) : 0
        return diff || String(a.created_at || '').localeCompare(String(b.created_at || '')) || String(a.id).localeCompare(String(b.id))
      })
      const offset = Number(body.p_offset || 0)
      const page = rows.slice(offset, offset + Number(body.p_limit || 20))
      return respond(route, url.pathname.endsWith('with_deposits')
        ? page.map(row => ({ ...row, deposit_quote: options.catalogDepositQuote?.(row, data) ?? { required: false } }))
        : page)
    }
    if (request.method() === 'POST' && url.pathname === '/rest/v1/rpc/ndjc_public_catalog_filters') {
      if (body?.p_store_id !== fixtureStore) return respond(route, { message: 'Store unavailable' }, 403)
      const grouped = new Map<string | null, Set<string>>()
      for (const row of (data.dishes as Record<string, any>[]).filter(r => r.store_id === body.p_store_id && !r.hidden)) {
        const id = row.category_id ? String(row.category_id) : null
        if (!grouped.has(id)) grouped.set(id, new Set())
        for (const tag of Array.isArray(row.tags) ? row.tags : []) grouped.get(id)!.add(String(tag))
      }
      return respond(route, Array.from(grouped, ([category_id, tags]) => ({ category_id, tags: [...tags] })))
    }
    if (url.pathname === '/rest/v1/rpc/ndjc_booking_slots' && request.method() === 'POST') {
      if (body?.p_store_id !== fixtureStore) return respond(route, { message: 'Forbidden' }, 403)
      return respond(route, { time_zone: 'UTC', duration_minutes: 30, days: [{
        date: new Date().toISOString().slice(0, 10), available: true, reason: '',
        times: [{ time: '10:00', available: true }, { time: '10:30', available: false }]
      }] })
    }
    if (url.pathname === '/functions/v1/booking_payments' && request.method() === 'POST' && body?.action === 'quote') {
      if (body.storeId !== fixtureStore) return respond(route, { message: 'Forbidden' }, 403)
      return respond(route, { required: false })
    }
    if (url.pathname === '/rest/v1/rpc/ndjc_notification_receipts' && request.method() === 'POST') {
      if (body.p_client_id !== userId || body.p_store_id !== fixtureStore)
        return respond(route, { message: 'Forbidden' }, 403)
      const receipts = data.fixture_notification_receipts ||= []
      const keys = body.p_kind === 'booking'
        ? data.appointment_requests.filter(r => r.store_id === fixtureStore && r.client_id === userId &&
            ['confirmed', 'cancelled', 'canceled'].includes(String(r.status)))
          .map(r => String(r.id) + ':' + (r.status === 'confirmed' ? 'Confirmed' : 'Cancelled'))
        : data.announcements.filter(r => r.store_id === fixtureStore && r.status === 'published').map(r => String(r.id))
      const matches = (r: Record<string, unknown>) =>
        r.store_id === fixtureStore && r.client_id === userId && r.kind === body.p_kind
      if (body.p_mark) for (const key of keys) {
        if (!receipts.some(r => matches(r) && r.key === key))
          receipts.push({ store_id: fixtureStore, client_id: userId, kind: body.p_kind, key })
      }
      const seen = keys.filter(key => receipts.some(r => matches(r) && r.key === key) || (body.p_local_keys || []).includes(key))
      return respond(route, { count: keys.length - seen.length, keys: seen })
    }
    if (url.pathname === '/rest/v1/rpc/ndjc_booking_badge' && request.method() === 'POST') {
      if (body.p_store_id !== fixtureStore || body.p_merchant || body.p_client_id !== userId)
        return respond(route, { message: 'Forbidden' }, 403)
      const keys = (data.appointment_requests as Record<string, any>[])
        .filter(r => r.store_id === fixtureStore && r.client_id === userId && ['confirmed', 'cancelled', 'canceled'].includes(r.status))
        .map(r => String(r.id) + ':' + (r.status === 'confirmed' ? 'Confirmed' : 'Cancelled')).sort()
      return respond(route, { count: keys.filter(k => !(body.p_seen_keys || []).includes(k)).length, keys: body.p_include_keys ? keys : [] })
    }
    if (url.pathname.startsWith('/rest/v1/') && request.method() === 'GET') {
      const table = url.pathname.slice('/rest/v1/'.length)
      if (!(table in data)) {
        unexpected.push(`unknown table ${table}`)
        return respond(route, { message: 'Unknown fixture table' }, 404)
      }
      let rows = [...data[table]]
      for (const [key, value] of url.searchParams) {
        if (value.startsWith('eq.')) rows = rows.filter((row) => String(row[key]) === value.slice(3))
        if (key === 'or') {
          const match = value.match(/name\.ilike\.\*([^*]*)\*/i)
          if (match) rows = rows.filter((row) => String(row.name ?? '').toLowerCase().includes(match[1].toLowerCase()))
        }
        if (value.startsWith('ilike.')) {
          const term = value.slice(6).replace(/\*/g, '').replace(/%/g, '').toLowerCase()
          rows = rows.filter((row) => String(row[key] ?? '').toLowerCase().includes(term))
        }
      }
      const offset = Number(url.searchParams.get('offset') || 0)
      const limit = Number(url.searchParams.get('limit') || rows.length)
      return respond(route, rows.slice(offset, offset + limit))
    }
    unexpected.push(`${request.method()} ${url.pathname}`)
    return respond(route, { message: 'Unexpected fixture request' }, 501)
  })
  return { data, unexpected }
}
