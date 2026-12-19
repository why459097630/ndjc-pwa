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
