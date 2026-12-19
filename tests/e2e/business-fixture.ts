import type { BrowserContext, Route } from '@playwright/test'
import { fixtureOrigin, fixtureStore, installCloudFixture } from './cloud-fixture.ts'

export const otherStore = 'store_test_000002'
export const merchantEmail = 'merchant-a@example.test'
export const otherEmail = 'merchant-b@example.test'
export const merchantPassword = 'test-password-123'
const merchantId = '00000000-0000-4000-8000-000000000011'
const otherId = '00000000-0000-4000-8000-000000000012'
const guestId = '00000000-0000-4000-8000-000000000001'
const expiry = Math.floor(Date.now() / 1000) + 3600
const exp = () => expiry
const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url')
const token = (id: string, anonymous = false) => [
  encode({ alg: 'HS256', typ: 'JWT' }),
  encode({ sub: id, role: 'authenticated', is_anonymous: anonymous, exp: exp() }), 'fixture'
].join('.')
const identities = [
  { id: merchantId, email: merchantEmail, password: merchantPassword, store: fixtureStore },
  { id: otherId, email: otherEmail, password: merchantPassword, store: otherStore }
]
const user = (id: string) => {
  const account = identities.find((a) => a.id === id)
  return { id, email: account?.email ?? '', aud: 'authenticated', role: 'authenticated',
    is_anonymous: !account, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
}
const session = (id: string) => ({ access_token: token(id), refresh_token: 'refresh-' + id,
  token_type: 'bearer', expires_in: 3600, expires_at: exp(), user: user(id) })

export type Row = Record<string, unknown>
export function filterRows(input: Row[], params: URLSearchParams): Row[] {
  let rows = [...input]
  for (const [key, value] of params) {
    if (value.startsWith('eq.')) rows = rows.filter((r) => String(r[key]) === value.slice(3))
    else if (value.startsWith('neq.')) rows = rows.filter((r) => String(r[key]) !== value.slice(4))
    else if (value.startsWith('ilike.')) {
      const term = value.slice(6).replace(/[\*%]/g, '').toLowerCase()
      rows = rows.filter((r) => String(r[key] ?? '').toLowerCase().includes(term))
    } else if (value.startsWith('in.(')) {
      const values = value.slice(4, -1).split(',').map((v) => v.replace(/^"|"$/g, ''))
      rows = rows.filter((r) => values.includes(String(r[key])))
    } else if (key === 'or') {
      const matches = [...value.matchAll(/([\w]+)\.ilike\.\*([^*]*)\*/gi)]
      if (matches.length) rows = rows.filter((r) => matches.some((m) => String(r[m[1]] ?? '').toLowerCase().includes(m[2].toLowerCase())))
    }
  }
  const orders = (params.get('order') || '').split(',').filter(Boolean)
  if (orders.length) rows.sort((a, b) => {
    for (const order of orders) {
      const [key, direction] = order.split('.')
      const av = a[key], bv = b[key]
      if (av == null && bv == null) continue
      if (av == null) return 1
      if (bv == null) return -1
      const n = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv))
      if (n) return direction === 'desc' ? -n : n
    }
    return 0
  })
  const offset = Math.max(0, Number(params.get('offset') || 0))
  const limit = params.has('limit') ? Math.max(0, Number(params.get('limit'))) : rows.length
  return rows.slice(offset, offset + limit)
}

export async function installBusinessFixture(context: BrowserContext) {
  const base = await installCloudFixture(context)
  const passwords = new Map(identities.map((a) => [a.id, a.password]))
  const data: Record<string, Row[]> = base.data
  for (const dish of data.dishes) {
    dish.description = 'Test service description'
    dish.image_url = fixtureOrigin + '/fixture-image.png'
  }
  data.store_memberships = identities.map((a) => ({ store_id: a.store, auth_user_id: a.id, login_name: a.email }))
  data.stores.push({ store_id: otherStore, service_status: 'active', is_write_allowed: true })
  data.store_pwa_profiles.push({ store_id: otherStore, app_name: 'Other Studio', short_name: 'Other Studio' })
  data.store_profiles.push({ store_id: otherStore, title: 'Other Studio', subtitle: '', address: '20 Test Street', hours: '' })
  data.dishes.push({ id: 'dish-other', store_id: otherStore, name: 'Other Service', original_price: 15, hidden: false })
  data.chat_thread_summaries = []
  data.store_employees = []
  const requests: { method: string; path: string; body: unknown; actor: string | null; query: string }[] = []
  const failures = new Map<string, number>()
  const delays = new Map<string, number>()
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range' }
  const reply = (route: Route, body: unknown, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) })
  await context.route(fixtureOrigin + '/**', async (route) => {
    const req = route.request(), url = new URL(req.url()), method = req.method(), path = url.pathname
    if (method === 'OPTIONS') return reply(route, {})
    if ((path === '/fixture-image.png' || path.startsWith('/storage/v1/object/public/')) && method === 'GET') return route.fulfill({
      contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
    })
    let body: any = null
    try { body = req.postDataJSON() } catch { body = null }
    const authorization = req.headers()['authorization'] || ''
    const actor = identities.find((a) => authorization === 'Bearer ' + token(a.id)) || null
    requests.push({ method, path, body, actor: actor?.id ?? null, query: url.search })
    const wildcardKey = method + ' /storage/v1/object/*'
    const failKey = (path.startsWith('/storage/v1/object/') && (failures.get(wildcardKey) || 0) > 0)
      ? wildcardKey : method + ' ' + path
    const delay = delays.get(failKey) || 0
    if (delay) { delays.delete(failKey); await new Promise((resolve) => setTimeout(resolve, delay)) }
    if ((failures.get(failKey) || 0) > 0) {
      failures.set(failKey, failures.get(failKey)! - 1)
      return reply(route, { message: 'Injected failure' }, 503)
    }
    if (path.startsWith('/storage/v1/object/') && method === 'PUT') {
      return actor ? reply(route, {}) : reply(route, { message: 'Forbidden' }, 403)
    }
    if (path === '/auth/v1/token' && method === 'POST') {
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        const id = String(body?.refresh_token || '').replace('refresh-', '')
        return identities.some((a) => a.id === id) ? reply(route, session(id)) : reply(route, { message: 'Invalid refresh token' }, 400)
      }
      const account = identities.find((a) => a.email === body?.email && passwords.get(a.id) === body?.password)
      return account ? reply(route, session(account.id)) : reply(route, { message: 'Invalid login credentials' }, 400)
    }
    if (path === '/auth/v1/user' && method === 'GET') return actor ? reply(route, user(actor.id)) : reply(route, { message: 'Invalid token' }, 401)
    if (path === '/auth/v1/user' && method === 'PUT' && actor) {
      if (typeof body?.password === 'string') passwords.set(actor.id, body.password)
      return reply(route, user(actor.id))
    }
    if (path === '/auth/v1/logout' && method === 'POST') return reply(route, {})
    if (path === '/auth/v1/signup') return route.fallback()
    if (path === '/api/merchant-cloud-renewal' && method === 'POST') {
      if (!actor || actor.store !== body?.storeId) return reply(route, { ok: false, error: 'Forbidden' }, 403)
      if (body.action === 'quote') return reply(route, { ok: true,
        store: { store_id: actor.store, service_end_at: '2027-06-01T00:00:00Z',
          delete_at: '2027-07-01T00:00:00Z', service_status: 'active' },
        periods: [{ id: '30d', days: 30, amountCents: 3900 }, { id: '90d', days: 90, amountCents: 9900 },
          { id: '180d', days: 180, amountCents: 17900 }], currency: 'USD' })
      if (body.action === 'checkout') return reply(route, { ok: true, orderId: 'test-order', url: 'https://www.sandbox.paypal.com/checkout/test' })
      if (body.action === 'status') return reply(route, { ok: true, status: 'checkout_created' })
      return reply(route, { ok: false }, 400)
    }
    if (path === '/rest/v1/rpc/ndjc_publish_announcement' && method === 'POST') {
      if (!actor || actor.store !== body?.p_store_id || !body?.p_id || !body?.p_cover_url)
        return reply(route, { message: 'Forbidden' }, 403)
      const old = data.announcements.find((r) => r.id === body.p_id && r.store_id === actor.store)
      const row = { id: body.p_id, store_id: actor.store, cover_url: body.p_cover_url,
        body: body.p_body || '', status: 'published', updated_at: new Date().toISOString() }
      if (old) Object.assign(old, row)
      else data.announcements.push(row)
      return reply(route, { announcement: row, total: 0 })
    }
    if (path === '/rest/v1/rpc/ndjc_refresh_archived_chat_threads' && method === 'POST') return reply(route, 0)
    if (path === '/rest/v1/rpc/ndjc_chat_unread_counts' && method === 'POST') return actor ? reply(route, []) : reply(route, {}, 403)
    if (path === '/rest/v1/rpc/ndjc_mark_visible_chat_messages_read' && method === 'POST') return reply(route, 0)
    if (path === '/rest/v1/rpc/ndjc_booking_deposit_quote' && method === 'POST') return reply(route, { required: false })
    if (path === '/rest/v1/rpc/ndjc_booking_slots' && method === 'POST') {
      if (body?.p_store_id !== fixtureStore) return reply(route, { message: 'Forbidden' }, 403)
      const day = new Date().toISOString().slice(0, 10)
      return reply(route, { time_zone: 'UTC', duration_minutes: 30, days: [{
        date: day, available: true, reason: '', times: [
          { time: '10:00', available: true }, { time: '10:30', available: false }
        ]
      }] })
    }
    if (path === '/rest/v1/rpc/ndjc_submit_booking' && method === 'POST') {
      const payload = body?.p_payload
      if (payload?.store_id !== fixtureStore || !payload?.client_id || !payload?.customer_name ||
          !payload?.customer_contact || payload?.preferred_time !== '10:00' || !body?.p_request_id)
        return reply(route, { message: 'Invalid booking' }, 400)
      const old = data.appointment_requests.find((r) => r.id === body.p_request_id)
      if (old) return old.client_id === payload.client_id ? reply(route, [old]) : reply(route, { message: 'Forbidden' }, 403)
      const row = { ...payload, id: body.p_request_id, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
      data.appointment_requests.push(row)
      return reply(route, [row])
    }
    if (path.startsWith('/rest/v1/rpc/')) return route.fallback()
    if (!path.startsWith('/rest/v1/')) return route.fallback()
    const table = path.slice('/rest/v1/'.length)
    if (!(table in data)) return route.fallback()
    if (method === 'GET') {
      let rows = data[table]
      if (table === 'store_memberships') rows = actor ? rows.filter((r) => r.auth_user_id === actor.id) : []
      if (table.startsWith('chat_')) rows = actor ? rows.filter((r) => r.store_id === actor.store) : []
      return reply(route, filterRows(rows, url.searchParams))
    }
    if (['POST', 'PATCH', 'DELETE'].includes(method)) {
      const store = req.headers()['x-ndjc-store-id'] || body?.store_id || url.searchParams.get('store_id')?.slice(3)
      if (!actor || actor.store !== store) return reply(route, { message: 'Forbidden' }, 403)
      if (method === 'POST') {
        const values: Row[] = Array.isArray(body) ? body : [body]
        if (values.some((v) => !v || v.store_id !== actor.store)) return reply(route, { message: 'Invalid store' }, 403)
        const inserted = values.map((v) => {
          const existing = req.headers()['prefer']?.includes('resolution=merge-duplicates')
            ? data[table].find((r) => r.id === v.id && r.store_id === actor.store) : undefined
          if (existing) return Object.assign(existing, v)
          const row = { ...v, id: v.id || crypto.randomUUID() }
          data[table].push(row)
          return row
        })
        return reply(route, inserted)
      }
      const matched = filterRows(data[table].filter((r) => r.store_id === actor.store), url.searchParams)
      if (method === 'PATCH') {
        if (body?.store_id && body.store_id !== actor.store) return reply(route, { message: 'Invalid store' }, 403)
        for (const row of matched) Object.assign(row, body)
      } else data[table] = data[table].filter((r) => !matched.includes(r))
      return reply(route, matched)
    }
    return route.fallback()
  })
  return { data, requests, unexpected: base.unexpected,
    clearFailure(method: string, path: string) { failures.delete(method + ' ' + path) },
    failAlways(method: string, path: string) { failures.set(method + ' ' + path, Infinity) },
    delayNext(method: string, path: string, ms: number) { delays.set(method + ' ' + path, ms) },
    failNext(method: string, path: string) { failures.set(method + ' ' + path, (failures.get(method + ' ' + path) || 0) + 1) },
    resetPassword() { for (const a of identities) passwords.set(a.id, merchantPassword) }
  }
}

export async function signIn(page: import('@playwright/test').Page, email = merchantEmail, password = merchantPassword) {
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await page.getByPlaceholder('Enter email').fill(email)
  await page.getByPlaceholder('Enter password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}
