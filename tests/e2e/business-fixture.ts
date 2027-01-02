import { expect, type BrowserContext, type Route } from '@playwright/test'
import { bookingNotificationKeys } from './notification-fixture.ts'
import { defaultGuestId, guestToken, fixtureOrigin, fixtureStore, installCloudFixture } from './cloud-fixture.ts'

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

function fixtureDepositAmount(dish: Row | undefined, settings: Row | undefined, legacy: Row | undefined): number | null {
  if (!dish || !settings) return null
  if (!dish.booking_deposit_mode && legacy) return Number(legacy.amount_minor)
  const mode = dish.booking_deposit_mode === 'fixed' || dish.booking_deposit_mode === 'percent'
    ? dish.booking_deposit_mode : settings.default_mode
  const value = dish.booking_deposit_mode === 'fixed' || dish.booking_deposit_mode === 'percent'
    ? dish.booking_deposit_value : settings.default_value
  if (!mode || value == null) return null
  const price = Number(dish.discount_price ?? dish.price ?? dish.original_price)
  const minor = Math.round(price * (settings.currency === 'jpy' ? 1 : 100))
  const amount = mode === 'percent' ? Math.round(minor * Number(value) / 100) : Number(value)
  return Number.isSafeInteger(amount) && amount > 0 && amount <= minor ? amount : null
}

function outsideStoreBreak(settings: Row | undefined, time: string, duration = 30): boolean {
  const start = settings?.break_start_time
  const end = settings?.break_end_time
  if (typeof start !== 'string' || typeof end !== 'string') return true
  const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
  const slot = minutes(time)
  return slot + duration <= minutes(start) || slot >= minutes(end)
}

// Use configured store hours for booking-linkage scenarios. Keep the compact
// default fixture for tests that do not configure a time window.
function configuredStoreSlots(settings: Row | undefined, date: string): string[] | null {
  if (typeof settings?.available_start_time !== 'string' || typeof settings.available_end_time !== 'string') return null
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(date + 'T00:00:00Z').getUTCDay()]
  if (Array.isArray(settings.closed_days) && settings.closed_days.includes(weekday)) return []
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
  const start = minutes(settings.available_start_time), end = minutes(settings.available_end_time)
  const step = Number(settings.slot_interval_minutes || 30)
  if (!Number.isFinite(start + end + step) || step <= 0) return []
  const times: string[] = []
  for (let minute = start; minute + 30 <= end; minute += step) {
    const time = String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0')
    if (outsideStoreBreak(settings, time)) times.push(time)
  }
  return times
}

// Match the database's service, schedule and overlapping-booking checks for guest flows.
function fixtureAvailableEmployees(data: Record<string, Row[]>, store: unknown, dish: unknown, date: string, time: string): Row[] | null {
  const settings = data.appointment_settings.find(r => r.store_id === store)
  if (!settings?.employee_booking_enabled) return null
  if (!outsideStoreBreak(settings, time)) return []
  const day = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7
  const start = Date.parse(date + 'T' + time + ':00Z')
  const end = start + 30 * 60000
  return data.store_employees.filter(employee => {
    if (employee.store_id !== store || !employee.active || employee.is_archived ||
        (Array.isArray(employee.service_ids) && !employee.service_ids.includes(dish))) return false
    const exception = Array.isArray(employee.date_exceptions)
      ? employee.date_exceptions.find((e: Row) => e.date === date) : undefined
    const shift = exception || (Array.isArray(employee.weekly_schedule)
      ? employee.weekly_schedule.find((e: Row) => e.weekday === day) : undefined)
    if (!shift || (exception && exception.kind !== 'work') || time < String(shift.start) ||
        new Date(end).toISOString().slice(11, 16) > String(shift.end)) return false
    if (shift.breakStart && time < String(shift.breakEnd) &&
        new Date(end).toISOString().slice(11, 16) > String(shift.breakStart)) return false
    return !data.appointment_requests.some(r => r.store_id === store &&
      ['pending', 'confirmed'].includes(String(r.status)) && (!r.employee_id || r.employee_id === employee.id) &&
      Date.parse(String(r.booking_start_local) + 'Z') < end && Date.parse(String(r.booking_end_local) + 'Z') > start)
  }).sort((a, b) => String(a.id).localeCompare(String(b.id)))
}

export function filterRows(input: Row[], params: URLSearchParams): Row[] {
  let rows = [...input]
  for (const [key, value] of params) {
    if (value.startsWith('eq.')) rows = rows.filter((r) => String(r[key]) === value.slice(3))
    else if (value.startsWith('gte.')) rows = rows.filter(r => String(r[key] ?? '') >= value.slice(4))
    else if (value.startsWith('lt.')) rows = rows.filter(r => String(r[key] ?? '') < value.slice(3))
    else if (value.startsWith('neq.')) rows = rows.filter((r) => String(r[key]) !== value.slice(4))
    else if (value.startsWith('ilike.')) {
      const term = value.slice(6).replace(/[\*%]/g, '').toLowerCase()
      rows = rows.filter((r) => String(r[key] ?? '').toLowerCase().includes(term))
    } else if (value.startsWith('not.in.(')) {
      const values: string[] = JSON.parse('[' + value.slice(8, -1) + ']')
      rows = rows.filter(r => !values.includes(String(r[key])))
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

export async function installBusinessFixture(context: BrowserContext, options: {
  guestId?: string; sharedData?: Record<string, Row[]>; omitCatalogDepositQuotes?: boolean
} = {}) {
  const base = await installCloudFixture(context, { ...options, catalogDepositQuote: (dish, data) => {
    const settings = data.fixture_deposit_settings?.[0]
    const service = data.fixture_deposit_services?.find(r => r.dish_id === dish.id)
    if (!settings?.enabled || !(dish.booking_deposit_required ?? Boolean(service))) return { required: false }
    const amount = fixtureDepositAmount(dish, settings, service)
    return { required: true, available: amount !== null, amount_minor: amount, currency: settings.currency,
      cancel_notice_hours: settings.cancel_notice_hours }
  } })
  const currentGuest = options.guestId || defaultGuestId
  const passwords = new Map(identities.map((a) => [a.id, a.password]))
  const data: Record<string, Row[]> = base.data
  if (!options.sharedData) {
  for (const dish of data.dishes) {
    dish.description = 'Test service description'
    dish.image_url = fixtureOrigin + '/fixture-image.png'
  }
  data.store_memberships = identities.map((a) => ({ store_id: a.store, auth_user_id: a.id, login_name: a.email }))
  data.stores.push({ store_id: otherStore, service_status: 'active', is_write_allowed: true })
  data.store_pwa_profiles.push({ store_id: otherStore, app_name: 'Other Studio', short_name: 'Other Studio' })
  data.store_profiles.push({ store_id: otherStore, title: 'Other Studio', subtitle: '', address: '20 Test Street', hours: '' })
  for (const row of data.store_profiles) row.updated_at ||= '2026-01-01T00:00:00.000Z'
  data.dishes.push({ id: 'dish-other', store_id: otherStore, name: 'Other Service', original_price: 15, hidden: false })
  data.chat_thread_summaries = []
  data.store_employees = []
  }
  data.fixture_store_objects ||= []
  data.fixture_chat_objects ||= []
  data.fixture_announcement_objects ||= []
  const requests: { method: string; path: string; body: unknown; actor: string | null; query: string; media?: { contentType: string; size: number } }[] = []
  const chatImageSignatureResults: { actor: string | null; guest: string | null; requested: string[]; allowed: string[] }[] = []
  let checkoutCount = 0
  const failures = new Map<string, number>()
  const responses = new Map<string, { status: number; body: unknown }[]>()
  let substitutedPasswordIdentity: string | null = null
  let failLogoutAfterPasswordUpdate = false
  let failPasswordResponseAfterWrite = false
  let allowRecoveryUpdate = false
  const catalogPageHolds = new Map<number, Promise<void>>()
  const failuresAfterWrite = new Set<string>()
  const delays = new Map<string, number>()
  let uploadFailureWindow: { skip: number; count: number } | null = null
  let announcementUploadFailure: { skip: number; count: number } | null = null
  const queryFailures: { method: string; path: string; param: string; value: string }[] = []
  const queryHolds: { method: string; path: string; param: string; value: string; promise: Promise<void> }[] = []
  const holds = new Map<string, Promise<void>>()
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range' }
  const reply = (route: Route, body: unknown, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) })
  const bookingSubmitted = (row: Row) => {
    const payment = data.fixture_deposits?.find(d => d.booking_id === row.id)
    return !payment || (payment.state !== 'awaiting' && payment.state !== 'expired' &&
      (payment.state === 'paid' || payment.submitted_at !== null))
  }
  const ownActiveHold = (row: Row, guest: string | null) => {
    const payment = data.fixture_deposits?.find(d => d.booking_id === row.id)
    return Boolean(guest && row.client_id === guest && payment?.state === 'awaiting' &&
      Date.parse(String(payment.expires_at)) > Date.now())
  }
  function applyBookingPatch(row: Row, patch: Row) {
    Object.assign(row, patch, { updated_at: new Date().toISOString() })
    const deposit = data.fixture_deposits?.find(d => d.booking_id === row.id && d.state === 'paid')
    if (!deposit) return
    if (patch.status === 'no_show') {
      deposit.state = 'retained'
      return
    }
    if (patch.status !== 'cancelled') return
    const start = Date.parse(String(row.booking_start_local) + 'Z')
    const notice = Number(deposit.cancel_notice_hours || 0) * 3600000
    deposit.state = patch.cancelled_by !== 'customer' || Date.now() <= start - notice ? 'refund_pending' : 'retained'
  }
  function applyChatInsert(table: string, row: Row) {
    if (table === 'chat_conversations' && !row.customer_seq) {
      const seqs = data.chat_conversations.filter(r => r.store_id === row.store_id).map(r => Number(r.customer_seq) || 0)
      row.customer_seq = Math.max(0, ...seqs) + 1
    }
    if (table !== 'chat_messages') return
    const conversation = data.chat_conversations.find(r => r.store_id === row.store_id && r.conversation_id === row.conversation_id)
    if (!conversation) return
    const time = new Date(Number(row.time_ms) || Date.now()).toISOString()
    const summary = { ...conversation, display_name: 'Customer #' + conversation.customer_seq,
      last_preview: row.plain_text || row.text, last_message_at: time, updated_at: time }
    const existing = data.chat_thread_summaries.find(r => r.store_id === row.store_id && r.conversation_id === row.conversation_id)
    if (existing) Object.assign(existing, summary)
    else data.chat_thread_summaries.push(summary)
  }
  const handleBusinessRequest = async (route: Route) => {
    const req = route.request(), url = new URL(req.url()), method = req.method()
    const path = url.pathname === '/api/booking-payments' ? '/functions/v1/booking_payments' : url.pathname
    if (method === 'OPTIONS') return reply(route, {})
    if (path === '/storage/v1/object/public/chat-images' || path.startsWith('/storage/v1/object/public/chat-images/')) {
      if (method === 'GET') return reply(route, { message: 'Chat images require a signed URL' }, 403)
    }
    if ((path === '/fixture-image.png' || path.startsWith('/storage/v1/object/public/') ||
        path.startsWith('/storage/v1/object/sign/chat-images/') || path.startsWith('/storage/v1/object/sign/announcement-images/') ||
        path.startsWith('/storage/v1/object/sign/dish-images/')) && method === 'GET') return route.fulfill({
      contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
    })
    let body: any = null
    try { body = req.postDataJSON() } catch { body = null }
    const authorization = req.headers()['authorization'] || ''
    const actor = identities.find((a) => authorization === 'Bearer ' + token(a.id)) || null
    const guest = authorization === 'Bearer ' + guestToken(currentGuest) ? currentGuest : null
    const media = path.startsWith('/storage/v1/object/') && ['PUT', 'POST'].includes(method) &&
      !path.includes('/sign/') ? { contentType: req.headers()['content-type'] || '', size: req.postDataBuffer()?.length || 0 } : undefined
    requests.push({ method, path, body, actor: actor?.id ?? null, query: url.search, ...(media ? { media } : {}) })
    if (method === 'POST' && ['/rest/v1/rpc/ndjc_public_catalog_page', '/rest/v1/rpc/ndjc_public_catalog_with_deposits'].includes(path)) {
      const offset = Number(body?.p_offset)
      const hold = catalogPageHolds.get(offset)
      if (hold) { catalogPageHolds.delete(offset); await hold }
    }
    const matchesQuery = (rule: { method: string; path: string; param: string; value: string }) =>
      rule.method === method && rule.path === path && (url.searchParams.get(rule.param) || '').includes(rule.value)
    const queryHoldIndex = queryHolds.findIndex(matchesQuery)
    if (queryHoldIndex >= 0) await queryHolds.splice(queryHoldIndex, 1)[0].promise
    const queryFailureIndex = queryFailures.findIndex(matchesQuery)
    if (queryFailureIndex >= 0) {
      queryFailures.splice(queryFailureIndex, 1)
      return reply(route, { message: 'Injected query failure' }, 503)
    }
    if (announcementUploadFailure && ['PUT', 'POST'].includes(method) && path.startsWith('/storage/v1/object/announcement-images/')) {
      if (announcementUploadFailure.skip > 0) announcementUploadFailure.skip--
      else if (announcementUploadFailure.count-- > 0) {
        if (announcementUploadFailure.count === 0) announcementUploadFailure = null
        return reply(route, { message: 'Injected announcement upload failure' }, 503)
      }
    }
    if (uploadFailureWindow && method === 'POST' && path.startsWith('/storage/v1/object/chat-images/')) {
      if (uploadFailureWindow.skip > 0) uploadFailureWindow.skip--
      else if (uploadFailureWindow.count-- > 0) {
        if (uploadFailureWindow.count === 0) uploadFailureWindow = null
        return reply(route, { message: 'Injected upload failure' }, 503)
      }
    }
    const wildcardKey = method + ' /storage/v1/object/*'
    const failKey = (path.startsWith('/storage/v1/object/') && (failures.get(wildcardKey) || 0) > 0)
      ? wildcardKey : method + ' ' + path
    const hold = holds.get(failKey)
    if (hold) { holds.delete(failKey); await hold }
    const delay = delays.get(failKey) || 0
    if (delay) { delays.delete(failKey); await new Promise((resolve) => setTimeout(resolve, delay)) }
    if ((failures.get(failKey) || 0) > 0) {
      failures.set(failKey, failures.get(failKey)! - 1)
      return reply(route, { message: 'Injected failure' }, 503)
    }
    const responseKey = path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token'
      ? method + ' ' + path + '?refresh_token' : method + ' ' + path
    const response = responses.get(responseKey)?.shift()
    if (response) return reply(route, response.body, response.status)
    if (path === '/storage/v1/object/sign/dish-images' && method === 'POST') {
      const paths: string[] = Array.isArray(body?.paths) ? body.paths : []
      const allowed = paths.filter(p => {
        const store = p.split('/')[0]
        return actor?.store === store || (store === fixtureStore && data.dishes.some(d =>
          d.store_id === store && !d.hidden && JSON.stringify(d).includes('/' + p)))
      })
      return reply(route, paths.map(p => allowed.includes(p)
        ? { path: p, signedURL: '/object/sign/dish-images/' + p + '?token=test' }
        : { path: p, error: 'Access denied' }))
    }
    if (path === '/storage/v1/object/sign/announcement-images' && method === 'POST') {
      const paths: string[] = Array.isArray(body?.paths) ? body.paths : []
      const allowed = paths.filter(p => {
        const store = p.split('/')[0]
        if (actor?.store === store) return true
        return store === fixtureStore && data.announcements.some(row => row.store_id === store &&
          row.status === 'published' && JSON.stringify([row.cover_url, row.cover_image_variants]).includes('/' + p))
      })
      return reply(route, allowed.map(p => ({ path: p, signedURL: '/object/sign/announcement-images/' + p + '?token=test' })))
    }
    if (path === '/storage/v1/object/sign/chat-images' && method === 'POST') {
      const paths: string[] = Array.isArray(body?.paths) ? body.paths : []
      const allowed = paths.filter(p => {
        const [store, client] = p.split('/')
        return actor ? actor.store === store : Boolean(guest && guest === client && store === fixtureStore)
      })
      chatImageSignatureResults.push({ actor: actor?.id ?? null, guest, requested: paths, allowed })
      return reply(route, allowed.map(p => ({ path: p, signedURL: '/object/sign/chat-images/' + p + '?token=test' })))
    }
    if (path === '/storage/v1/object/announcement-images' && method === 'DELETE') {
      const paths: string[] = Array.isArray(body?.prefixes) ? body.prefixes : []
      if (!actor || paths.some(p => !p.startsWith(actor.store + '/'))) return reply(route, { message: 'Forbidden' }, 403)
      const removed: Row[] = []
      for (const name of paths) {
        if (data.announcements.some(row => row.store_id === actor.store &&
          JSON.stringify([row.cover_url, row.cover_image_variants]).includes('/' + name))) continue
        const index = data.fixture_announcement_objects.findIndex(r => r.name === name)
        if (index >= 0) removed.push(...data.fixture_announcement_objects.splice(index, 1))
      }
      return reply(route, removed)
    }
    if (path === '/storage/v1/object/chat-images' && method === 'DELETE') {
      const paths: string[] = Array.isArray(body?.prefixes) ? body.prefixes : []
      const removed: Row[] = []
      for (const name of paths) {
        const [store, client] = name.split('/')
        if (!(actor?.store === store || (guest === client && store === fixtureStore)))
          return reply(route, { message: 'Forbidden' }, 403)
        if (JSON.stringify(data.chat_messages).includes(name)) continue
        const index = data.fixture_chat_objects.findIndex(r => r.name === name)
        if (index >= 0) removed.push(...data.fixture_chat_objects.splice(index, 1))
      }
      return reply(route, removed)
    }
    if (path === '/storage/v1/object/store-images' && method === 'DELETE') {
      const paths: string[] = Array.isArray(body?.prefixes) ? body.prefixes : []
      const removed: Row[] = []
      if (!actor || paths.some(p => !p.startsWith(actor.store + '/'))) return reply(route, { message: 'Forbidden' }, 403)
      for (const name of paths) {
        const profile = data.store_profiles.find(r => r.store_id === actor.store)
        const refs = JSON.stringify([profile?.logo_url, profile?.cover_url,
          profile?.logo_image_variants, profile?.cover_image_variants])
        if (refs.includes(name)) continue
        const index = data.fixture_store_objects.findIndex(r => r.name === name)
        if (index >= 0) removed.push(...data.fixture_store_objects.splice(index, 1))
      }
      return reply(route, removed)
    }
    if (path === '/storage/v1/object/dish-images' && method === 'DELETE') {
      const paths: string[] = Array.isArray(body?.prefixes) ? body.prefixes : []
      return actor && paths.every(p => p.startsWith(actor.store + '/'))
        ? reply(route, paths.map(name => ({ name }))) : reply(route, { message: 'Forbidden' }, 403)
    }
    if (path.startsWith('/storage/v1/object/') && ['PUT', 'POST'].includes(method)) {
      const parts = decodeURIComponent(path).split('/')
      const allowed = actor ? parts[5] === actor.store : guest && parts[5] === fixtureStore && parts[6] === guest
      if (allowed && parts[4] === 'announcement-images') {
        const name = parts.slice(5).join('/')
        if (!data.fixture_announcement_objects.some(r => r.name === name)) data.fixture_announcement_objects.push({ name })
      }
      if (allowed && parts[4] === 'chat-images') {
        const name = parts.slice(5).join('/')
        if (!data.fixture_chat_objects.some(r => r.name === name)) data.fixture_chat_objects.push({ name })
      }
      if (allowed && parts[4] === 'store-images') {
        const name = parts.slice(5).join('/')
        if (!data.fixture_store_objects.some(r => r.name === name)) data.fixture_store_objects.push({ name })
      }
      return allowed ? reply(route, {}) : reply(route, { message: 'Forbidden' }, 403)
    }
    if (path === '/auth/v1/token' && method === 'POST') {
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        const id = String(body?.refresh_token || '').replace('refresh-', '')
        return identities.some((a) => a.id === id) ? reply(route, session(id)) : reply(route, { message: 'Invalid refresh token' }, 400)
      }
      const account = identities.find((a) => a.email === body?.email && passwords.get(a.id) === body?.password)
      const id = substitutedPasswordIdentity
      substitutedPasswordIdentity = null
      return account ? reply(route, session(id || account.id)) : reply(route, { message: 'Invalid login credentials', code: 'invalid_credentials' }, 400)
    }
    if (path === '/auth/v1/recover' && method === 'POST') return reply(route, {})
    if (path === '/auth/v1/user' && method === 'GET') return actor ? reply(route, user(actor.id)) : reply(route, { message: 'Invalid token' }, 401)
    if (path === '/auth/v1/user' && method === 'PUT' && actor) {
      if (typeof body?.password === 'string') {
        if (!allowRecoveryUpdate && body.current_password !== passwords.get(actor.id)) return reply(route, { message: 'Current password is incorrect' }, 422)
        allowRecoveryUpdate = false
        passwords.set(actor.id, body.password)
        if (failPasswordResponseAfterWrite) {
          failPasswordResponseAfterWrite = false
          return reply(route, { message: 'Response lost after update' }, 503)
        }
        if (failLogoutAfterPasswordUpdate) {
          failures.set('POST /auth/v1/logout', 1)
          failLogoutAfterPasswordUpdate = false
        }
      }
      return reply(route, user(actor.id))
    }
    if (path === '/auth/v1/logout' && method === 'POST') return reply(route, {})
    if (path === '/auth/v1/signup') return route.fallback()
    if (path === '/api/merchant-cloud-renewal' && method === 'POST') {
      if (!actor || actor.store !== body?.storeId) return reply(route, { ok: false, error: 'Forbidden' }, 403)
      const store = data.stores.find(r => r.store_id === actor.store)
      if (body.action === 'quote') return reply(route, { ok: true,
        store: { store_id: actor.store, service_end_at: store?.service_end_at || '2027-06-01T00:00:00Z',
          delete_at: store?.delete_at || '2027-07-01T00:00:00Z', service_status: store?.service_status || 'active' },
        periods: data.fixture_renewal_prices?.[0]?.periods || [{ id: '30d', days: 30, amountCents: 3900 }, { id: '90d', days: 90, amountCents: 9900 },
          { id: '180d', days: 180, amountCents: 17900 }], currency: data.fixture_renewal_prices?.[0]?.currency || 'USD', renewal: data.fixture_renewal_view?.[0] })
      if (body.action === 'checkout') {
        checkoutCount++
        if (data.fixture_renewal_status?.[0]?.checkoutState === 'closed_unpaid') data.fixture_renewal_status = []
        return reply(route, { ok: true, orderId: 'test-order-' + checkoutCount, url: 'https://www.sandbox.paypal.com/checkout/test-' + checkoutCount })
      }
      if (body.action === 'cancel') {
        if (data.fixture_renewal_cancel_error?.[0]) return reply(route, { ok: false, error: 'Payment changed. Refresh status.' }, 409)
        data.fixture_renewal_view = []
        data.fixture_renewal_status = [{ status: 'canceled', checkoutState: 'closed_unpaid' }]
        return reply(route, { ok: true, status: 'canceled', checkoutState: 'closed_unpaid' })
      }
      if (body.action === 'status') {
        const status = String(data.fixture_renewal_status?.[0]?.status || 'checkout_created')
        if (status === 'processed' && store) store.service_end_at = '2099-12-31T12:00:00Z'
        return reply(route, { ok: true, ...data.fixture_renewal_status?.[0], status, checkoutState: data.fixture_renewal_status?.[0]?.checkoutState })
      }
      return reply(route, { ok: false }, 400)
    }
    if (path === '/rest/v1/rpc/ndjc_public_catalog_filters' && method === 'POST') {
      if (![fixtureStore, otherStore].includes(body?.p_store_id)) return reply(route, { message: 'Store unavailable' }, 403)
      const grouped = new Map<string | null, Set<string>>()
      for (const row of data.dishes.filter(r => r.store_id === body.p_store_id && !r.hidden)) {
        const id = row.category_id ? String(row.category_id) : null
        if (!grouped.has(id)) grouped.set(id, new Set())
        for (const tag of Array.isArray(row.tags) ? row.tags : []) grouped.get(id)!.add(String(tag))
      }
      return reply(route, Array.from(grouped, ([category_id, tags]) => ({ category_id, tags: [...tags] })))
    }
    if (method === 'POST' && path === '/rest/v1/rpc/ndjc_chat_media_page') {
      if (body.p_merchant ? !actor || actor.store !== body.p_store_id : !guest || guest !== body.p_client_id)
        return reply(route, { message: 'Forbidden' }, 403)
      const excluded = new Set<string>(body.p_excluded_ids || [])
      const rows = data.chat_messages.filter(r => r.store_id === body.p_store_id && r.has_images &&
        (body.p_merchant || r.client_id === body.p_client_id) &&
        (!body.p_conversation_id || r.conversation_id === body.p_conversation_id) && !excluded.has(String(r.id)))
        .sort((a, b) => Number(b.time_ms) - Number(a.time_ms) || String(b.id).localeCompare(String(a.id)))
      const offset = Number(body.p_offset || 0)
      return reply(route, rows.slice(offset, offset + Number(body.p_limit || 40)))
    }
    if (method === 'POST' && path === '/rest/v1/rpc/ndjc_chat_message_search_page') {
      if (body.p_merchant ? !actor || actor.store !== body.p_store_id : !guest || guest !== body.p_client_id)
        return reply(route, { message: 'Forbidden' }, 403)
      const keyword = String(body.p_keyword || '').trim().toLowerCase()
      const excluded = new Set<string>(body.p_excluded_ids || [])
      const rows = data.chat_messages.filter(r => r.store_id === body.p_store_id &&
        (body.p_merchant || r.client_id === body.p_client_id) &&
        (!body.p_conversation_id || r.conversation_id === body.p_conversation_id) &&
        !excluded.has(String(r.id)) && String(r.plain_text || '').toLowerCase().includes(keyword))
        .sort((a, b) => Number(b.time_ms) - Number(a.time_ms) || String(b.id).localeCompare(String(a.id)))
      const offset = Number(body.p_offset || 0)
      return reply(route, rows.slice(offset, offset + Number(body.p_limit || 30)))
    }
    if (method === 'POST' && path === '/rest/v1/rpc/ndjc_chat_thread_search_page') {
      if (!actor || actor.store !== body.p_store_id) return reply(route, { message: 'Forbidden' }, 403)
      const keyword = String(body.p_keyword || '').trim().toLowerCase()
      const rows = data.chat_thread_summaries.filter(r => r.store_id === body.p_store_id && (
        [r.merchant_alias, r.display_name].some(v => String(v || '').toLowerCase().includes(keyword)) ||
        (body.p_customer_seq != null && String(r.customer_seq) === body.p_customer_seq)))
        .sort((a, b) => String(b.last_message_at || '').localeCompare(String(a.last_message_at || '')) ||
          String(b.conversation_id).localeCompare(String(a.conversation_id)))
      const offset = Number(body.p_offset || 0)
      const page = rows.slice(offset, offset + Number(body.p_limit || 20))
      return reply(route, path.endsWith('with_deposits') ? page.map(dish => {
        const settings = data.fixture_deposit_settings?.[0]
        const service = data.fixture_deposit_services?.find(r => r.dish_id === dish.id)
        const amount = fixtureDepositAmount(dish, settings, service)
        const quote = settings?.enabled && (dish.booking_deposit_required ?? Boolean(service))
          ? { required: true, available: amount !== null, amount_minor: amount, currency: settings.currency,
              cancel_notice_hours: settings.cancel_notice_hours } : { required: false }
        return options.omitCatalogDepositQuotes ? dish : { ...dish, deposit_quote: quote }
      }) : page)
    }
    if (method === 'POST' && path === '/rest/v1/rpc/ndjc_notification_receipts') {
      if (!guest || guest !== body.p_client_id || body.p_store_id !== fixtureStore)
        return reply(route, { message: 'Forbidden' }, 403)
      const receipts = data.fixture_notification_receipts ||= []
      const keys = body.p_kind === 'booking'
        ? bookingNotificationKeys(data.appointment_requests, body.p_store_id, guest, bookingSubmitted)
        : data.announcements.filter(r => r.store_id === body.p_store_id && r.status === 'published').map(r => String(r.id))
      const matches = (r: Row) => r.store_id === body.p_store_id && r.client_id === guest && r.kind === body.p_kind
      if (body.p_mark) for (const key of keys) {
        if (!receipts.some(r => matches(r) && r.key === key))
          receipts.push({ store_id: body.p_store_id, client_id: guest, kind: body.p_kind, key })
      }
      const seen = keys.filter(key => receipts.some(r => matches(r) && r.key === key) || (body.p_local_keys || []).includes(key))
      return reply(route, { count: keys.length - seen.length, keys: seen })
    }
    if (method === 'POST' && path === '/rest/v1/rpc/ndjc_booking_badge') {
      if (body.p_merchant ? !actor || actor.store !== body.p_store_id : !guest || guest !== body.p_client_id)
        return reply(route, { message: 'Forbidden' }, 403)
      const rows = data.appointment_requests.filter(r => bookingSubmitted(r) && r.store_id === body.p_store_id &&
        (body.p_merchant || r.client_id === body.p_client_id))
      if (body.p_merchant) return reply(route, {
        count: rows.filter(r => r.status === 'pending' && String(r.preferred_date) >= body.p_today).length, keys: []
      })
      const keys = rows.filter(r => ['confirmed', 'cancelled', 'canceled'].includes(String(r.status)))
        .map(r => String(r.id) + ':' + (r.status === 'confirmed' ? 'Confirmed' : 'Cancelled')).sort()
      return reply(route, { count: keys.filter(key => !(body.p_seen_keys || []).includes(key)).length,
        keys: body.p_include_keys ? keys : [] })
    }
    if (method === 'POST' && ['/rest/v1/rpc/ndjc_appointment_calendar_dates', '/rest/v1/rpc/ndjc_appointment_calendar_dates_v2'].includes(path)) {
      if (body.p_merchant ? !actor || actor.store !== body.p_store_id : !guest || guest !== body.p_client_id)
        return reply(route, { message: 'Forbidden' }, 403)
      let rows = data.appointment_requests.filter(r => (bookingSubmitted(r) || (!body.p_merchant && ownActiveHold(r, guest))) &&
        r.store_id === body.p_store_id && (body.p_merchant || r.client_id === body.p_client_id))
      if (body.p_status) rows = rows.filter(r => r.status === body.p_status)
      if (body.p_calendar_only) rows = rows.filter(r => ['pending', 'confirmed', 'completed'].includes(String(r.status)))
      if (body.p_cancelled_by) rows = rows.filter(r => r.cancelled_by === body.p_cancelled_by)
      if (body.p_cancelled_by_not) rows = rows.filter(r => r.cancelled_by !== body.p_cancelled_by_not)
      if (body.p_service) rows = rows.filter(r => r.service_title === body.p_service)
      if (body.p_employee) rows = rows.filter(r => body.p_employee === 'unassigned' ? !r.employee_id : r.employee_id === body.p_employee)
      return reply(route, { dates: [...new Set(rows.map(r => String(r.preferred_date)))].sort() })
    }

    if (method === 'POST' && ['/rest/v1/rpc/ndjc_appointment_list_page', '/rest/v1/rpc/ndjc_merchant_appointment_list_page', '/rest/v1/rpc/ndjc_merchant_appointment_employee_page', '/rest/v1/rpc/ndjc_appointment_filter_options'].includes(path)) {
      const merchant = body.p_merchant || path.endsWith('/ndjc_merchant_appointment_list_page') || path.endsWith('/ndjc_merchant_appointment_employee_page')
      if (merchant ? !actor || actor.store !== body.p_store_id : !guest || guest !== body.p_client_id)
        return reply(route, { message: 'Forbidden' }, 403)
      let rows = data.appointment_requests.filter(r => (bookingSubmitted(r) || (!merchant && ownActiveHold(r, guest))) && r.store_id === body.p_store_id &&
        (merchant || r.client_id === body.p_client_id))
      if (path.endsWith('filter_options')) {
        const distinct = new Map<string, Row>()
        for (const r of rows) {
          const row = { preferred_date: r.preferred_date, service_title: r.service_title,
            status: r.status, cancelled_by: r.cancelled_by || null }
          distinct.set(JSON.stringify(row), row)
        }
        rows = [...distinct.values()].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
      } else {
        if (body.p_status) rows = rows.filter(r => r.status === body.p_status)
        if (body.p_cancelled_by) rows = rows.filter(r => r.cancelled_by === body.p_cancelled_by)
        if (body.p_cancelled_by_not) rows = rows.filter(r => r.cancelled_by !== body.p_cancelled_by_not)
        if (body.p_date) rows = rows.filter(r => r.preferred_date === body.p_date)
        if (body.p_date_gte) rows = rows.filter(r => String(r.preferred_date) >= body.p_date_gte)
        if (body.p_date_lt) rows = rows.filter(r => String(r.preferred_date) < body.p_date_lt)
        if (body.p_service) rows = rows.filter(r => r.service_title === body.p_service)
        if (body.p_employee) rows = rows.filter(r => body.p_employee === 'unassigned' ? !r.employee_id : r.employee_id === body.p_employee)
        rows.sort((a, b) => {
          if (!body.p_history_order && (a.status === 'pending') !== (b.status === 'pending')) return a.status === 'pending' ? -1 : 1
          const date = String(a.preferred_date).localeCompare(String(b.preferred_date)) ||
            String(a.preferred_time).localeCompare(String(b.preferred_time))
          return (body.p_history_order ? -date : date) ||
            String(b.created_at).localeCompare(String(a.created_at)) || String(a.id).localeCompare(String(b.id))
        })
      }
      const offset = Number(body.p_offset || 0)
      const page = rows.slice(offset, offset + Number(body.p_limit || 20))
      if (path.endsWith('/ndjc_merchant_appointment_list_page') || path.endsWith('/ndjc_merchant_appointment_employee_page')) return reply(route, page.map(row => ({
        ...row, employee_name: data.store_employees.find(e => e.id === row.employee_id && e.store_id === row.store_id)?.name || null
      })))
      return reply(route, path.endsWith('with_deposits') ? page.map(dish => {
        const settings = data.fixture_deposit_settings?.[0]
        const service = data.fixture_deposit_services?.find(r => r.dish_id === dish.id)
        const amount = fixtureDepositAmount(dish, settings, service)
        const quote = settings?.enabled && (dish.booking_deposit_required ?? Boolean(service))
          ? { required: true, available: amount !== null, amount_minor: amount, currency: settings.currency,
              cancel_notice_hours: settings.cancel_notice_hours } : { required: false }
        return options.omitCatalogDepositQuotes ? dish : { ...dish, deposit_quote: quote }
      }) : page)
    }
    if (['/rest/v1/rpc/ndjc_public_catalog_page', '/rest/v1/rpc/ndjc_public_catalog_with_deposits'].includes(path) && method === 'POST') {
      if (![fixtureStore, otherStore].includes(body?.p_store_id)) return reply(route, { message: 'Store unavailable' }, 403)
      let rows = data.dishes.filter(r => r.store_id === body.p_store_id && !r.hidden)
      const category = String(body.p_category || '').trim().toLowerCase()
      const search = String(body.p_search || '').trim().toLowerCase()
      const displayName = (r: Row) => {
        const names = (r.name_i18n || {}) as Record<string, string>
        return String(names[body.p_language] || names.default || names.en || names.zh || r.name || '')
      }
      const amount = (r: Row) => {
        const price = Number(r.price ?? r.original_price ?? 0), discount = Number(r.discount_price || 0)
        return discount > 0 && discount < price ? discount : price
      }
      if (category) rows = rows.filter(r => data.categories.some(c => c.id === r.category_id && c.store_id === body.p_store_id &&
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
      return reply(route, path.endsWith('with_deposits') ? page.map(dish => {
        const settings = data.fixture_deposit_settings?.[0]
        const service = data.fixture_deposit_services?.find(r => r.dish_id === dish.id)
        const amount = fixtureDepositAmount(dish, settings, service)
        const quote = settings?.enabled && (dish.booking_deposit_required ?? Boolean(service))
          ? { required: true, available: amount !== null, amount_minor: amount, currency: settings.currency,
              cancel_notice_hours: settings.cancel_notice_hours } : { required: false }
        return options.omitCatalogDepositQuotes ? dish : { ...dish, deposit_quote: quote }
      }) : page)
    }
    if (['/rest/v1/rpc/ndjc_admin_catalog_page', '/rest/v1/rpc/ndjc_admin_deposit_catalog_page'].includes(path) && method === 'POST') {
      if (!actor || actor.store !== body?.p_store_id) return reply(route, { message: 'Forbidden' }, 403)
      let rows = data.dishes.filter(r => r.store_id === actor.store)
      if (path.endsWith('ndjc_admin_deposit_catalog_page')) rows = rows.filter(r => r.booking_deposit_required === true)
      const category = String(body.p_category_name || '').trim().toLowerCase()
      const search = String(body.p_search || '').trim().toLowerCase()
      const displayName = (r: Row) => {
        const names = (r.name_i18n || {}) as Record<string, string>
        return String(names[body.p_language] || names.default || names.en || names.zh || r.name || '')
      }
      const amount = (r: Row) => {
        const price = Number(r.price ?? r.original_price ?? 0)
        const discount = Number(r.discount_price || 0)
        return discount > 0 && discount < price ? discount : price
      }
      if (category) rows = rows.filter(r => data.categories.some(c => c.id === r.category_id && c.store_id === actor.store && String(c.name).trim().toLowerCase() === category))
      if (search) rows = rows.filter(r => (displayName(r) + ' ' + String(r.name || '')).toLowerCase().includes(search))
      if (body.p_recommended) rows = rows.filter(r => r.recommended)
      if (body.p_hidden) rows = rows.filter(r => r.hidden)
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
      return reply(route, path.endsWith('with_deposits') ? page.map(dish => {
        const settings = data.fixture_deposit_settings?.[0]
        const service = data.fixture_deposit_services?.find(r => r.dish_id === dish.id)
        const amount = fixtureDepositAmount(dish, settings, service)
        const quote = settings?.enabled && (dish.booking_deposit_required ?? Boolean(service))
          ? { required: true, available: amount !== null, amount_minor: amount, currency: settings.currency,
              cancel_notice_hours: settings.cancel_notice_hours } : { required: false }
        return options.omitCatalogDepositQuotes ? dish : { ...dish, deposit_quote: quote }
      }) : page)
    }
    if (['/rest/v1/rpc/ndjc_save_catalog_item', '/rest/v1/rpc/ndjc_save_catalog_item_with_deposit'].includes(path) && method === 'POST') {
      if (!actor || actor.store !== body?.p_store_id) return reply(route, { message: 'Forbidden' }, 403)
      const dish = body.p_dish as Row
      const images = body.p_image_urls as string[]
      const name = String(body.p_category_name || '').trim()
      if (!dish?.id || !name || !Array.isArray(images) || !images.length) return reply(route, { message: 'Invalid item' }, 400)
      const category = data.categories.find(r => r.store_id === actor.store && r.id === dish.category_id &&
        (String(r.name).toLowerCase() === name.toLowerCase() || Object.values(r.name_i18n || {}).some(v => String(v).toLowerCase() === name.toLowerCase())))
      const existing = data.dishes.find(r => r.id === dish.id && r.store_id === actor.store)
      if (!category || (existing && Number(existing.updated_at || 0) !== body.p_dish.expected_updated_at) ||
          (!existing && body.p_dish.expected_updated_at != null)) return reply(route, { code: '40001', message: 'Item or category changed' }, 409)
      const row = { ...dish, store_id: actor.store, category_id: category.id, image_url: images[0],
        booking_deposit_amount_set: Boolean(dish.booking_deposit_required) }
      if (existing) Object.assign(existing, row)
      else data.dishes.push(row)
      data.dish_images = data.dish_images.filter(r => r.store_id !== actor.store || r.dish_id !== dish.id)
      images.forEach((url, index) => data.dish_images.push({ id: crypto.randomUUID(), store_id: actor.store,
        dish_id: dish.id, image_url: url, sort_order: index + 1 }))
      if (failuresAfterWrite.delete(method + ' ' + path)) return reply(route, { message: 'Response lost after write' }, 503)
      return reply(route, true)
    }
    if (path === '/rest/v1/rpc/ndjc_delete_catalog_item' && method === 'POST') {
      if (!actor || actor.store !== body?.p_store_id) return reply(route, { message: 'Forbidden' }, 403)
      const index = data.dishes.findIndex(r => r.id === body.p_id && r.store_id === actor.store &&
        Number(r.updated_at || 0) === body.p_expected_updated_at)
      if (index < 0) return reply(route, { code: '40001', message: 'Item changed or removed' }, 409)
      data.dishes.splice(index, 1)
      data.dish_images = data.dish_images.filter(r => r.dish_id !== body.p_id || r.store_id !== actor.store)
      return reply(route, true)
    }
    if (path === '/rest/v1/rpc/ndjc_mutate_category' && method === 'POST') {
      if (!actor || actor.store !== body?.p_store_id) return reply(route, { code: '42501', message: 'Store access denied' }, 403)
      const action = String(body?.p_action || '')
      const name = String(body?.p_name || '').trim()
      if (!['create', 'rename', 'delete'].includes(action) || (action !== 'delete' && !name))
        return reply(route, { code: '22023', message: 'Invalid category' }, 400)
      const rows = data.categories.filter(r => r.store_id === actor.store)
      const current = rows.find(r => r.id === body.p_category_id)
      if (action !== 'create' && !current) return reply(route, { code: 'P0002', message: 'Category no longer exists' }, 404)
      if (current && current.name !== String(body.p_expected_name || '').trim())
        return reply(route, { code: '40001', message: 'Category changed' }, 409)
      if (action !== 'delete' && rows.some(r => r !== current && String(r.name).trim().toLowerCase() === name.toLowerCase()))
        return reply(route, { code: '23505', message: 'Duplicate category' }, 409)
      let result: Row
      if (action === 'create') {
        result = { id: crypto.randomUUID(), store_id: actor.store, name, name_i18n: { default: name },
          sort_order: Math.max(0, ...rows.map(r => Number(r.sort_order || 0))) + 1 }
        data.categories.push(result)
      } else if (action === 'rename') {
        result = current!
        Object.assign(result, { name, name_i18n: { default: name } })
      } else {
        if (data.dishes.some(r => r.store_id === actor.store && r.category_id === current!.id))
          return reply(route, { code: '23503', message: 'Category is in use' }, 409)
        result = current!
        data.categories = data.categories.filter(r => r !== current)
      }
      if (failuresAfterWrite.delete(method + ' ' + path)) return reply(route, { message: 'Response lost after write' }, 503)
      return reply(route, result)
    }
    if (path === '/rest/v1/rpc/ndjc_reorder_categories' && method === 'POST') {
      if (!actor || actor.store !== body?.p_store_id) return reply(route, { message: 'Forbidden' }, 403)
      const rows = filterRows(data.categories.filter(r => r.store_id === actor.store),
        new URLSearchParams('order=sort_order.asc.nullslast,created_at.asc.nullslast,id.asc'))
      const ids = rows.map(r => r.id)
      if (JSON.stringify(ids) !== JSON.stringify(body.p_expected_ids))
        return reply(route, { code: '40001', message: 'Category order changed. Refresh and try again.' }, 409)
      const ordered: string[] = body.p_ordered_ids
      if (!Array.isArray(ordered) || ordered.length !== ids.length || new Set(ordered).size !== ids.length ||
          ordered.some(id => !ids.includes(id))) return reply(route, { message: 'Invalid category order' }, 400)
      for (const row of rows) row.sort_order = ordered.indexOf(String(row.id)) + 1
      return reply(route, true)
    }
    if (path === '/rest/v1/rpc/ndjc_save_announcement_draft' && method === 'POST' ||
        path === '/rest/v1/rpc/ndjc_publish_announcement_checked' && method === 'POST') {
      if (!actor || actor.store !== body?.p_store || !body?.p_id || !body?.p_cover)
        return reply(route, { code: '42501', message: 'Forbidden' }, 403)
      const publishing = path.endsWith('_checked')
      const old = data.announcements.find(r => r.id === body.p_id)
      if (old && old.store_id !== actor.store) return reply(route, { code: '42501', message: 'Forbidden' }, 403)
      const same = old && old.cover_url === body.p_cover && JSON.stringify(old.cover_image_variants || null) === JSON.stringify(body.p_variants || null) &&
        String(old.body || '') === String(body.p_body || '').trim()
      if (old?.status === 'published') {
        if (!publishing || !same) return reply(route, { code: '40001', message: 'Already published with different content' }, 409)
        return reply(route, { announcement: old, total: 0 })
      }
      if (old && !same && (body.p_expected == null || (old.revision || 1) !== body.p_expected) ||
          publishing && old && (old.revision || 1) !== body.p_expected ||
          !old && body.p_expected != null)
        return reply(route, { code: '40001', message: 'Draft changed on another device' }, 409)
      const row: Row = { id: body.p_id, store_id: actor.store, cover_url: body.p_cover,
        cover_image_variants: body.p_variants || null, body: body.p_body || '',
        body_i18n: { default: body.p_body || '' }, status: publishing ? 'published' : 'draft',
        revision: old ? Number(old.revision || 1) + (same && !publishing ? 0 : 1) : 1,
        updated_at: new Date().toISOString() }
      if (old) Object.assign(old, row)
      else data.announcements.push(row)
      if (failuresAfterWrite.delete(method + ' ' + path)) return reply(route, { message: 'Response lost after write' }, 503)
      return reply(route, publishing ? { announcement: row, total: 0 } : row)
    }
    if (path === '/rest/v1/rpc/ndjc_delete_announcement_drafts' && method === 'POST') {
      if (!actor || actor.store !== body?.p_store || !Array.isArray(body.p_items))
        return reply(route, { code: '42501', message: 'Forbidden' }, 403)
      const items: Array<{ id: string; revision: number }> = body.p_items
      if (items.some(i => !data.announcements.some(r => r.id === i.id && r.store_id === actor.store &&
          r.status === 'draft' && (r.revision || 1) === i.revision)))
        return reply(route, { code: '40001', message: 'Draft changed or was removed' }, 409)
      data.announcements = data.announcements.filter(r => !items.some(i => i.id === r.id && r.store_id === actor.store))
      return reply(route, true)
    }
    if (path === '/rest/v1/rpc/ndjc_merchant_chat_thread_action' && method === 'POST') {
      if (!actor || actor.store !== body?.p_store_id || !data.chat_conversations.some(c =>
        c.store_id === actor.store && c.conversation_id === body.p_conversation_id)) return reply(route, { message: 'Forbidden' }, 403)
      let row = data.chat_thread_meta.find(r => r.store_id === actor.store && r.conversation_id === body.p_conversation_id)
      if (!row) {
        row = { store_id: actor.store, conversation_id: body.p_conversation_id, merchant_alias: null,
          merchant_archived: false, merchant_archived_at_ms: 0 }
        data.chat_thread_meta.push(row)
      }
      if (body.p_action === 'rename' && String(body.p_alias || '').trim()) row.merchant_alias = String(body.p_alias).trim()
      else if (body.p_action === 'archive') { row.merchant_archived = true; row.merchant_archived_at_ms = Date.now() }
      else return reply(route, { message: 'Invalid action' }, 400)
      return reply(route, row)
    }
    if (path === '/rest/v1/rpc/ndjc_refresh_archived_chat_threads' && method === 'POST') {
      if (!actor || actor.store !== body?.p_store_id) return reply(route, 0)
      let count = 0
      for (const row of data.chat_thread_meta) {
        if (row.store_id !== actor.store || !row.merchant_archived) continue
        if (data.chat_messages.some(m => m.store_id === row.store_id && m.conversation_id === row.conversation_id &&
          m.role === 'client' && Number(m.created_at ? Date.parse(String(m.created_at)) : m.time_ms) > Number(row.merchant_archived_at_ms))) {
          row.merchant_archived = false
          count++
        }
      }
      return reply(route, count)
    }
    if (path === '/rest/v1/rpc/ndjc_merchant_chat_badge' && method === 'POST') {
      if (!actor || actor.store !== body.p_store_id) return reply(route, {}, 403)
      const archived = new Set(data.chat_thread_meta.filter(r => r.store_id === body.p_store_id && r.merchant_archived === true).map(r => r.conversation_id))
      const ids = new Set(data.chat_messages.filter(r => r.store_id === body.p_store_id &&
        r.role === 'client' && r.is_read === false && !archived.has(r.conversation_id)).map(r => r.conversation_id))
      return reply(route, ids.size)
    }
    if (path === '/rest/v1/rpc/ndjc_chat_unread_counts' && method === 'POST') {
      if (!actor || actor.store !== body.p_store_id) return reply(route, {}, 403)
      return reply(route, (body.p_conversation_ids || []).map((id: string) => ({
        conversation_id: id, unread_count: data.chat_messages.filter(m => m.store_id === actor.store &&
          m.conversation_id === id && m.role === 'client' && m.is_read === false).length
      })))
    }
    if (path === '/rest/v1/rpc/ndjc_mark_conversation_read' && method === 'POST') {
      const conversation = data.chat_conversations.find(c => c.store_id === body.p_store_id &&
        c.conversation_id === body.p_conversation_id && c.client_id === body.p_client_id)
      if (!conversation || (body.p_as_merchant ? !actor || actor.store !== body.p_store_id :
        !guest || guest !== body.p_client_id || body.p_store_id !== fixtureStore))
        return reply(route, { message: 'Forbidden' }, 403)
      let count = 0
      for (const row of data.chat_messages) {
        if (row.store_id !== body.p_store_id || row.conversation_id !== body.p_conversation_id ||
          row.client_id !== body.p_client_id || row.role !== (body.p_as_merchant ? 'client' : 'merchant') ||
          row.is_read === true) continue
        row.is_read = true
        row.read_at = new Date().toISOString()
        count++
      }
      return reply(route, count)
    }
    if (path === '/rest/v1/rpc/ndjc_mark_visible_chat_messages_read' && method === 'POST') {
      const ids = new Set(Array.isArray(body?.p_message_ids) ? body.p_message_ids.map(String) : [])
      const expectedRole = body?.p_as_merchant ? 'client' : 'merchant'
      let count = 0
      for (const row of data.chat_messages) {
        if (row.store_id !== body?.p_store_id || row.conversation_id !== body?.p_conversation_id ||
          row.client_id !== body?.p_client_id || row.role !== expectedRole || !ids.has(String(row.id)) ||
          (row.is_read === true && row.read_at != null)) continue
        row.is_read = true
        row.read_at = new Date().toISOString()
        count++
      }
      return reply(route, count)
    }
    if (path === '/functions/v1/send_push' && method === 'POST' && body?.type === 'appointment_status') {
      const booking = data.appointment_requests.find(r => r.id === body.appointment_id && r.store_id === body.store_id)
      if (!actor || actor.store !== body.store_id || !booking) return reply(route, { message: 'Forbidden' }, 403)
      return reply(route, { ok: true })
    }
    if (path === '/functions/v1/send_push' && method === 'POST' && body?.type === 'appointment_cancelled') {
      if (!guest || body.store_id !== fixtureStore) return reply(route, { message: 'Forbidden' }, 403)
      return reply(route, { ok: true })
    }
    if (path === '/functions/v1/booking_payments' && method === 'POST') {
      if (['quote', 'checkout', 'payment_status', 'cancel_checkout', 'resume_checkout'].includes(body?.action)) {
        if (!guest || body.storeId !== fixtureStore) return reply(route, { message: 'Forbidden' }, 403)
        if (body.action === 'quote') {
          const settings = data.fixture_deposit_settings?.[0]
          const service = data.fixture_deposit_services?.find(r => r.dish_id === body.dishId)
          const dish = data.dishes.find(d => d.id === body.dishId && d.store_id === fixtureStore)
          const required = dish?.booking_deposit_required ?? Boolean(service)
          const amount = fixtureDepositAmount(dish, settings, service)
          return reply(route, settings?.enabled && required
            ? { required: true, available: amount !== null, amount_minor: amount, currency: settings.currency,
                cancel_notice_hours: settings.cancel_notice_hours } : { required: false })
        }
        if (body.action === 'checkout') {
          const settings = data.fixture_deposit_settings?.[0]
          const service = data.fixture_deposit_services?.find(r => r.dish_id === body.dishId)
          const dish = data.dishes.find(d => d.id === body.dishId)
          const amount = fixtureDepositAmount(dish, settings, service)
          if (!settings?.enabled || !amount || !(dish?.booking_deposit_required ?? Boolean(service)) ||
              amount !== body.expectedAmountMinor || settings.currency !== body.expectedCurrency ||
              settings.cancel_notice_hours !== body.expectedNoticeHours)
            return reply(route, { error: 'deposit_quote_changed' }, 409)
          const id = String(body.requestId)
          if (!data.appointment_requests.some(r => r.id === id)) {
            const employees = fixtureAvailableEmployees(data, fixtureStore, body.dishId, String(body.date), String(body.time))
            if (employees && !employees.length) return reply(route, { error: 'Booking time is no longer available' }, 409)
            data.appointment_requests.push({ id, store_id: fixtureStore, client_id: guest,
              ...(employees ? { employee_id: employees[0].id, booking_end_local: body.date + 'T10:30:00' } : {}),
              source_dish_id: body.dishId, service_title: 'Test Haircut', customer_name: body.customerName,
              customer_contact: body.customerContact, preferred_date: body.date, preferred_time: body.time,
              booking_start_local: body.date + 'T' + body.time + ':00', booking_time_zone: 'UTC',
              status: 'pending', created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
            data.fixture_deposits ||= []
            data.fixture_deposits.push({ booking_id: id, state: 'awaiting', submitted_at: null, amount_minor: amount,
              currency: settings.currency, cancel_notice_hours: settings.cancel_notice_hours,
              expires_at: new Date(Date.now() + 600000).toISOString() })
          }
          return reply(route, { bookingId: id, state: 'awaiting', url: 'https://www.sandbox.paypal.com/test/' + id })
        }
        const booking = data.appointment_requests.find(r => r.id === body.bookingId && r.client_id === guest)
        const deposit = data.fixture_deposits?.find(r => r.booking_id === body.bookingId)
        if (!booking || !deposit) return reply(route, { message: 'Not found' }, 404)
        if (body.action === 'resume_checkout') {
          if (deposit.state !== 'awaiting' || Date.parse(String(deposit.expires_at)) <= Date.now())
            return reply(route, { state: deposit.state === 'awaiting' ? 'expired' : deposit.state })
          return reply(route, { state: 'awaiting', url: 'https://www.sandbox.paypal.com/test/' + body.bookingId })
        }
        if (body.action === 'cancel_checkout') {
          if (deposit.state === 'awaiting') {
            deposit.state = 'expired'
            booking.status = 'cancelled'
            booking.cancelled_by = 'system'
          }
          return reply(route, { state: deposit.state })
        }
        return reply(route, { bookingStatus: booking.status, payment: deposit })
      }
      if (!actor || actor.store !== body?.storeId) return reply(route, { message: 'Forbidden' }, 403)
      if (body.action === 'paypal_account_status') {
        const status = data.fixture_payment_status?.[0]
        return reply(route, { configured: status?.configured !== false, testStore: true,
          connected: status?.connected !== false, pending: Boolean(data.fixture_paypal_pending?.length), mode: 'sandbox' })
      }
      if (body.action === 'paypal_account_start') {
        if (body.consent !== true) return reply(route, {}, 400)
        data.fixture_paypal_pending = [{ pending: true }]
        return reply(route, { url: 'https://www.sandbox.paypal.com/test/onboarding' })
      }
      if (body.action === 'paypal_account_refresh') {
        if (body.merchantId) {
          data.fixture_payment_status = [{ connected: true, chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true }]
          data.fixture_paypal_pending = []
        }
        return reply(route, { connected: Boolean(body.merchantId) })
      }
      if (body.action === 'payment_accounts_status') {
        const s = { configured: true, connected: true, chargesEnabled: true, payoutsEnabled: true,
          detailsSubmitted: true, mode: 'test', country: 'US', ...(data.fixture_payment_status?.[0] || {}) } as Record<string, unknown>
        return reply(route, { configured: s.configured, countries: ['US','JP','GB','CA','BE'],
          current: s.connected ? { id: 'acct_current', country: s.country, mode: s.mode,
            detailsSubmitted: s.detailsSubmitted, needsReconnect: s.needsReconnect,
            ready: Boolean(s.chargesEnabled && s.payoutsEnabled && s.detailsSubmitted && !s.needsReconnect) } : null,
          pending: data.fixture_stripe_pending?.[0] || null })
      }
      if (body.action === 'create_stripe_account') {
        const previous = data.fixture_stripe_pending?.[0]
        if (!['US','JP','GB','CA','BE'].includes(body.country) ||
          (previous ? previous.id !== body.expectedRequestId : Boolean(body.expectedRequestId))) return reply(route, {}, 409)
        data.fixture_stripe_pending = [{ id: 'request-' + crypto.randomUUID(),
          country: body.country, state: 'pending', ready: false, progress: 'needs_information', mode: 'test' }]
        return reply(route, { url: 'https://connect.stripe.com/test/create' })
      }
      if (body.action === 'resume_stripe_account') return reply(route, { url: 'https://connect.stripe.com/test/resume' })
      if (body.action === 'activate_stripe_account') {
        const pending = data.fixture_stripe_pending?.[0]
        if (!pending?.ready || pending.id !== body.requestId) return reply(route, {}, 409)
        data.fixture_payment_status = [{ connected: true, country: pending.country, mode: 'test',
          chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true }]
        data.fixture_stripe_pending = []
        return reply(route, { ok: true })
      }
      if (body.action === 'cancel_stripe_account') {
        data.fixture_stripe_pending = []
        return reply(route, { ok: true })
      }
      if (body.action === 'retry_refund') {
        const deposit = data.fixture_deposits?.find(r => r.booking_id === body.bookingId && r.state === 'refund_failed')
        if (!deposit || !data.appointment_requests.some(r => r.id === body.bookingId && r.store_id === actor.store))
          return reply(route, { message: 'Not retryable' }, 409)
        deposit.state = 'refund_pending'
        return reply(route, { ok: true })
      }
      if (body.action === 'deposit_status' || body.action === 'deposit_snapshot') return reply(route, { configured: true, connected: true,
        chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true, mode: 'test',
        settingsVersion: data.fixture_deposit_settings?.[0]?.updated_at ?? null,
        settings: data.fixture_deposit_settings?.[0] || null, ...(data.fixture_payment_status?.[0] || {}) })
      if (body.action === 'deposit_items') {
        const search = String(body.search || '').toLowerCase()
        const rows = data.dishes.filter(d => d.store_id === actor.store &&
          (d.booking_deposit_required || data.fixture_deposit_services?.some(v => v.dish_id === d.id)) &&
          String(d.name).toLowerCase().includes(search)).sort((a,b) => String(a.name).localeCompare(String(b.name)))
          .map(d => ({ id: d.id, name: d.name, required: Boolean(d.booking_deposit_required),
            amount_minor: data.fixture_deposit_services?.find(v => v.dish_id === d.id)?.amount_minor ?? null }))
        return reply(route, { items: rows.slice(Number(body.offset || 0), Number(body.offset || 0) + 51) })
      }
      if (['save_deposit_globals','save_deposit_rules','save_deposit_amount'].includes(body.action)) {
        if (body.expectedVersion !== (data.fixture_deposit_settings?.[0]?.updated_at ?? null))
          return reply(route, { error: 'settings_changed' }, 409)
        const old = data.fixture_deposit_settings?.[0]
        const version = new Date(Math.max(Date.now(), Date.parse(String(old?.updated_at || '1970-01-01')) + 1)).toISOString()
        if (body.action === 'save_deposit_globals' || body.action === 'save_deposit_rules') {
          if (body.enabled && data.fixture_payment_status?.[0]?.chargesEnabled === false)
            return reply(route, { error: 'account_not_ready' }, 409)
          if (old && old.currency !== body.currency && data.fixture_deposit_services?.length)
            return reply(route, { error: 'currency_in_use' }, 409)
          data.fixture_deposit_settings = [{ enabled: body.enabled, currency: body.currency,
            cancel_notice_hours: body.cancelNoticeHours, default_mode: body.mode ?? 'fixed',
            default_value: body.value ?? 2000, updated_at: version }]
        } else {
          const dish = data.dishes.find(d => d.id === body.dishId && d.store_id === actor.store)
          if (!old || !dish || (body.amountMinor != null && !dish.booking_deposit_required))
            return reply(route, { error: 'invalid_item' }, 409)
          data.fixture_deposit_services ||= []
          data.fixture_deposit_services = data.fixture_deposit_services.filter(v => v.dish_id !== dish.id)
          if (body.amountMinor != null) data.fixture_deposit_services.push({ dish_id: dish.id, amount_minor: body.amountMinor })
          dish.booking_deposit_amount_set = body.amountMinor != null
          old.updated_at = version
        }
        return reply(route, { ok: true })
      }
      if (body.action === 'status') return reply(route, { configured: true, connected: true,
        chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true, mode: 'test',
        settingsVersion: data.fixture_deposit_settings?.[0]?.updated_at ?? null,
        settings: data.fixture_deposit_settings?.[0] || { enabled: false, currency: 'usd', cancel_notice_hours: 24 },
        services: data.fixture_deposit_services || [{ dish_id: 'dish-hair', amount_minor: 1000 }],
        dishes: [{ id: 'dish-hair', name: 'Test Haircut' }], ...(data.fixture_payment_status?.[0] || {}) })
      if (['connect', 'reconnect', 'manage'].includes(body.action))
        return reply(route, { url: 'https://connect.stripe.com/test/' + body.action })
      if (body.action === 'save_settings' && body.expectedVersion !== (data.fixture_deposit_settings?.[0]?.updated_at ?? null))
        return reply(route, { error: 'settings_changed' }, 409)
      if (body.action === 'save_settings' && Number.isInteger(body.cancelNoticeHours) &&
          body.cancelNoticeHours >= 0 && body.cancelNoticeHours <= 168) {
        if (data.fixture_payment_status?.[0]?.chargesEnabled === false && body.enabled)
          return reply(route, { message: 'Account not ready' }, 400)
        data.fixture_deposit_settings = [{ enabled: body.enabled, currency: body.currency, cancel_notice_hours: body.cancelNoticeHours,
          updated_at: new Date().toISOString() }]
        data.fixture_deposit_services = Array.isArray(body.services) ? body.services : []
        return reply(route, { ok: true })
      }
      return reply(route, { message: 'Invalid settings' }, 400)
    }
    if (['/rest/v1/rpc/ndjc_booking_deposit_summary', '/rest/v1/rpc/ndjc_booking_deposit_summary_v2', '/rest/v1/rpc/ndjc_booking_deposit_summary_v3'].includes(path) && method === 'POST') {
      const rows = (data.fixture_deposits || []).filter(r => Array.isArray(body?.p_ids) && body.p_ids.includes(r.booking_id) &&
        ((actor?.store === body.p_store_id && bookingSubmitted(data.appointment_requests.find(b => b.id === r.booking_id)!)) || (guest && data.appointment_requests.some(b =>
          b.id === r.booking_id && b.client_id === guest && b.store_id === body.p_store_id))))
      return reply(route, rows)
    }
    if (method === 'POST' && ['/rest/v1/rpc/ndjc_employee_removal_plan', '/rest/v1/rpc/ndjc_remove_employee'].includes(path)) {
      if (!actor || actor.store !== body?.p_store_id) return reply(route, { message: 'Employee access denied' }, 403)
      const store = data.stores.find(s => s.store_id === actor.store)
      if (store?.is_write_allowed === false || store?.service_status === 'read_only') return reply(route, { message: 'Employee access denied' }, 403)
      const employee = data.store_employees.find(e => e.store_id === actor.store && e.id === body.p_employee_id && !e.is_archived)
      if (!employee || employee.updated_at !== body.p_expected_updated_at) return reply(route, { message: 'Employee has changed' }, 409)
      const bookings = data.appointment_requests.filter(b => b.store_id === actor.store && b.employee_id === employee.id)
      const blocked = bookings.some(b => ['pending', 'confirmed'].includes(String(b.status)) &&
        (b.booking_end_local ? Date.parse(String(b.booking_end_local) + 'Z') > Date.now()
          : !b.preferred_date || String(b.preferred_date) >= new Date().toISOString().slice(0, 10)))
      const action = blocked ? 'blocked' : bookings.length ? 'archive' : 'delete'
      if (path.endsWith('/ndjc_employee_removal_plan')) return reply(route, action)
      if (blocked) return reply(route, { message: 'Employee has upcoming appointments' }, 400)
      if (action === 'archive') Object.assign(employee, { active: false, is_archived: true, updated_at: new Date().toISOString() })
      else data.store_employees.splice(data.store_employees.indexOf(employee), 1)
      return reply(route, action)
    }
    if (path === '/rest/v1/rpc/ndjc_booking_employees' && method === 'POST') {
      const rows = (data.store_employees || []).filter(r => r.store_id === body?.p_store_id && r.active && !r.is_archived &&
        (r.service_ids == null || (Array.isArray(r.service_ids) && r.service_ids.includes(body?.p_dish_id))))
      return reply(route, rows.map(r => ({ id: r.id, name: r.name })))
    }
    if (path === '/rest/v1/rpc/ndjc_booking_deposit_quote' && method === 'POST') {
      const settings = data.fixture_deposit_settings?.[0]
      const service = (data.fixture_deposit_services || []).find(r => r.dish_id === body?.p_dish_id)
      const dish = data.dishes.find(d => d.id === body?.p_dish_id)
      const amount = fixtureDepositAmount(dish, settings, service)
      return reply(route, settings?.enabled && (dish?.booking_deposit_required ?? Boolean(service))
        ? { required: true, available: amount !== null, amount_minor: amount, currency: settings.currency, cancel_notice_hours: settings.cancel_notice_hours }
        : { required: false })
    }
    if (path === '/rest/v1/rpc/ndjc_employee_booking_slots' && method === 'POST') {
      if (body?.p_store_id !== fixtureStore) return reply(route, { message: 'Forbidden' }, 403)
      const employee = data.store_employees.find(r => r.id === body.p_employee_id && r.store_id === body.p_store_id)
      const day = new Date().toISOString().slice(0, 10)
      const settings = data.appointment_settings.find(r => r.store_id === body.p_store_id)
      const off = Boolean(employee && Array.isArray(employee.date_exceptions) &&
        employee.date_exceptions.some((e: Row) => e.date === day && e.kind === 'off'))
      return reply(route, { time_zone: 'UTC', duration_minutes: 30, days: [{
        date: day, available: !off, reason: off ? 'Employee is off' : '', times: [
          { time: '10:00', available: !off && outsideStoreBreak(settings, '10:00') }, { time: '10:30', available: false }
        ]
      }] })
    }
    if (path === '/rest/v1/rpc/ndjc_booking_slots' && method === 'POST') {
      if (body?.p_store_id !== fixtureStore) return reply(route, { message: 'Forbidden' }, 403)
      const day = new Date().toISOString().slice(0, 10)
      const settings = data.appointment_settings.find(r => r.store_id === body.p_store_id)
      const employeeMode = settings?.employee_booking_enabled === true
      const configured = configuredStoreSlots(settings, day)
      const times = (configured ?? ['10:00', '10:30']).map(time => {
        const employees = fixtureAvailableEmployees(data, body.p_store_id, body.p_dish_id, day, time)
        return { time, available: (configured !== null || employeeMode || time === '10:00') && outsideStoreBreak(settings, time) &&
          (employees === null || employees.length > 0) }
      })
      const available = times.some(slot => slot.available)
      return reply(route, { time_zone: settings?.store_time_zone || 'UTC', duration_minutes: 30, days: [{
        date: day, available, reason: available ? '' : 'No available times', times
      }] })
    }
    const bookingSlotConflict = (row: Row, date: string, time: string, employeeId: unknown) => {
      const start = Date.parse(date + 'T' + time + ':00Z')
      const end = start + Number(row.booking_duration_minutes || 30) * 60000
      return data.appointment_requests.some(other => other !== row && other.store_id === row.store_id &&
        ['pending', 'confirmed'].includes(String(other.status)) &&
        (!employeeId || !other.employee_id || other.employee_id === employeeId) &&
        Date.parse(String(other.booking_start_local) + 'Z') < end &&
        Date.parse(String(other.booking_end_local) + 'Z') > start)
    }
    if (path === '/rest/v1/rpc/ndjc_reschedule_slots' && method === 'POST') {
      const row = data.appointment_requests.find(r => r.id === body?.p_booking_id && r.store_id === body?.p_store_id)
      if (!row || actor?.store !== row.store_id) return reply(route, { code: '42501' }, 403)
      const employeeId = body?.p_employee_id || row.employee_id
      if (!['pending', 'confirmed'].includes(String(row.status))) return reply(route, { code: '22023' }, 400)
      if (body?.p_employee_id) {
        const employee = data.store_employees.find(r => r.id === employeeId && r.store_id === row.store_id && r.active)
        const services = employee?.service_ids as string[] | null | undefined
        if (!employee || (services && !services.includes(String(row.source_dish_id))))
          return reply(route, { code: '22023' }, 400)
      }
      const settings = data.appointment_settings.find(r => r.store_id === body.p_store_id)
      const dates = [String(row.preferred_date), new Date(Date.parse(String(row.preferred_date) + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)]
      const days = dates.map(date => {
        const times = (configuredStoreSlots(settings, date) ?? ['10:00', '11:00']).map(time => ({
          time, available: outsideStoreBreak(settings, time) && !bookingSlotConflict(row, date, time, employeeId)
        }))
        return { date, available: times.some(t => t.available), reason: '', times }
      })
      return reply(route, { time_zone: 'UTC', duration_minutes: 30, days })
    }
    if (path === '/rest/v1/rpc/ndjc_save_booking_changes' && method === 'POST') {
      const row = data.appointment_requests.find(r => r.id === body?.p_booking_id && r.store_id === body?.p_store_id)
      if (!actor || actor.store !== body?.p_store_id || !row) return reply(route, { code: '42501' }, 403)
      if (row.updated_at !== body?.p_expected_updated_at) return reply(route, { code: '40001' }, 409)
      const status = String(body?.p_status)
      const employeeId = body?.p_employee_id
      const date = String(body?.p_preferred_date || row.preferred_date)
      const time = String(body?.p_preferred_time || row.preferred_time)
      const moved = date !== row.preferred_date || time !== row.preferred_time
      const reassigned = Boolean(employeeId && employeeId !== row.employee_id)
      if (!['pending', 'confirmed', 'cancelled', 'completed', 'no_show'].includes(status) ||
          (row.status === 'cancelled' && row.cancelled_by === 'customer') ||
          ((moved || reassigned) && !['pending', 'confirmed'].includes(String(row.status))) ||
          (reassigned && !['pending', 'confirmed'].includes(status))) return reply(route, { code: '22023' }, 400)
      if (reassigned) {
        const employee = data.store_employees.find(r => r.id === employeeId && r.store_id === row.store_id)
        const services = employee?.service_ids as string[] | null | undefined
        if (!employee?.active || (services && !services.includes(String(row.source_dish_id))))
          return reply(route, { code: '22023' }, 400)
      }
      if ((moved || reassigned) && bookingSlotConflict(row, date, time, employeeId || row.employee_id))
        return reply(route, { code: '23P01' }, 409)
      const patch: Row = {}
      if (employeeId) patch.employee_id = employeeId
      if (moved) {
        const start = Date.parse(date + 'T' + time + ':00Z')
        const end = new Date(start + Number(row.booking_duration_minutes || 30) * 60000).toISOString().slice(0, 19)
        Object.assign(patch, { preferred_date: date, preferred_time: time,
          booking_start_local: date + 'T' + time + ':00', booking_end_local: end })
      }
      if (row.status !== status) {
        patch.status = status
        patch.cancelled_by = status === 'cancelled' ? 'merchant' : null
        patch.cancelled_at = status === 'cancelled' ? new Date().toISOString() : null
      }
      applyBookingPatch(row, patch)
      return reply(route, [row])
    }
    if (path === '/rest/v1/rpc/ndjc_assign_booking_employee' && method === 'POST') {
      const row = data.appointment_requests.find(r => r.id === body?.p_booking_id && r.store_id === body?.p_store_id)
      const employee = data.store_employees.find(r => r.id === body?.p_employee_id && r.store_id === body?.p_store_id)
      if (!actor || actor.store !== body?.p_store_id || !row || !employee || !employee.active ||
          !(employee.service_ids as string[]).includes(String(row.source_dish_id)) ||
          row.updated_at !== body?.p_expected_updated_at) return reply(route, { message: 'Invalid assignment' }, 409)
      row.employee_id = employee.id
      row.updated_at = new Date().toISOString()
      return reply(route, [row])
    }
    if (path === '/rest/v1/rpc/ndjc_reschedule_booking' && method === 'POST') {
      const row = data.appointment_requests.find(r => r.id === body?.p_booking_id && r.store_id === body?.p_store_id)
      if (!row || actor?.store !== row.store_id) return reply(route, { message: 'Forbidden' }, 403)
      if (row.updated_at !== body.p_expected_updated_at) return reply(route, { code: '40001' }, 409)
      const conflict = data.appointment_requests.some(r => r !== row && r.store_id === row.store_id &&
        r.preferred_date === body.p_date && r.preferred_time === body.p_time && ['pending', 'confirmed'].includes(String(r.status)))
      if (conflict) return reply(route, { code: '23P01' }, 409)
      Object.assign(row, { preferred_date: body.p_date, preferred_time: body.p_time,
        booking_start_local: body.p_date + 'T' + body.p_time + ':00',
        booking_end_local: body.p_date + 'T' + (body.p_time === '11:00' ? '11:30' : '10:30') + ':00',
        updated_at: new Date().toISOString() })
      return reply(route, [row])
    }
    if (path === '/rest/v1/rpc/ndjc_submit_booking' && method === 'POST') {
      const payload = body?.p_payload
      if (payload?.store_id !== fixtureStore || !payload?.client_id || !payload?.customer_name ||
          !payload?.customer_contact || payload?.preferred_time !== '10:00' || !body?.p_request_id)
        return reply(route, { message: 'Invalid booking' }, 400)
      const old = data.appointment_requests.find((r) => r.id === body.p_request_id)
      if (old) return old.client_id === payload.client_id ? reply(route, [old]) : reply(route, { message: 'Forbidden' }, 403)
      const employees = fixtureAvailableEmployees(data, payload.store_id, payload.source_dish_id,
        String(payload.preferred_date), String(payload.preferred_time))
      if (employees && !employees.length) return reply(route, { message: 'Booking time is no longer available' }, 409)
      const row = { ...payload, employee_id: employees?.[0]?.id ?? null,
        ...(employees ? { booking_start_local: payload.preferred_date + 'T10:00:00',
          booking_end_local: payload.preferred_date + 'T10:30:00', booking_duration_minutes: 30 } : {}),
        id: body.p_request_id, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
      data.appointment_requests.push(row)
      return reply(route, [row])
    }
    if (['/rest/v1/rpc/ndjc_disable_guest_device_push', '/rest/v1/rpc/ndjc_disable_guest_announcement_push'].includes(path) && method === 'POST') {
      if (!guest || body?.p_store_id !== fixtureStore || !body?.p_device_install_id) return reply(route, { message: 'Forbidden' }, 403)
      return reply(route, 0)
    }
    if (path.startsWith('/rest/v1/rpc/')) return route.fallback()
    if (!path.startsWith('/rest/v1/')) return route.fallback()
    const table = path.slice('/rest/v1/'.length)
    if (!(table in data)) return route.fallback()
    if (table === 'store_employees') {
      for (const row of data[table]) row.is_archived ??= false
    }
    if (method === 'GET') {
      let rows = data[table]
      if (['store_employees', 'appointment_settings'].includes(table)) {
        for (const row of rows) if (!row.updated_at) row.updated_at = '2026-01-01T00:00:00.000Z'
      }
      if (table === 'store_memberships') rows = actor ? rows.filter((r) => r.auth_user_id === actor.id) : []
      if (table.startsWith('chat_')) rows = actor ? rows.filter((r) => r.store_id === actor.store)
        : guest ? rows.filter((r) => r.client_id === guest) : []
      if (table === 'appointment_requests') {
        rows = rows.filter(r => bookingSubmitted(r) || ownActiveHold(r, guest))
        if (!actor) rows = guest ? rows.filter(r => r.client_id === guest) : []
      }
      if ((req.headers()['prefer'] || '').includes('count=exact')) {
        const allParams = new URLSearchParams(url.searchParams)
        allParams.delete('limit')
        allParams.delete('offset')
        const total = filterRows(rows, allParams).length
        return route.fulfill({ status: 200, contentType: 'application/json',
          headers: { ...headers, 'content-range': '*/' + total },
          body: JSON.stringify(filterRows(rows, url.searchParams)) })
      }
      return reply(route, filterRows(rows, url.searchParams))
    }
    if (['POST', 'PATCH', 'DELETE'].includes(method)) {
      const store = req.headers()['x-ndjc-store-id'] || body?.store_id || url.searchParams.get('store_id')?.slice(3)
      if (!actor || actor.store !== store) {
        if (!guest || !['chat_conversations', 'chat_messages', 'chat_thread_meta', 'appointment_requests'].includes(table))
          return reply(route, { message: 'Forbidden' }, 403)
        const scopedClient = req.headers()['x-ndjc-client-id']
        if (scopedClient !== guest) return reply(route, { message: 'Forbidden' }, 403)
        if (method === 'PATCH') {
          const matched = filterRows(data[table].filter(r => r.store_id === store && r.client_id === guest), url.searchParams)
          for (const row of matched) {
          if (table === 'appointment_requests') applyBookingPatch(row, body)
          else {
            const oldVersion = String(row.updated_at || '')
            const oldText = { ...row }
            Object.assign(row, body)
            if (['store_employees', 'appointment_settings'].includes(table))
              row.updated_at = new Date(Math.max(Date.now(), Date.parse(oldVersion) + 1 || 0)).toISOString()
            if (table === 'store_profiles') {
              row.updated_at = new Date(Math.max(Date.now(), Date.parse(oldVersion) + 1 || 0)).toISOString()
              for (const field of ['title', 'subtitle', 'description', 'address', 'hours', 'business_status']) {
                if (row[field] !== oldText[field]) row[field + '_i18n'] = {
                  ...(oldText[field + '_i18n'] as Row || {}), default: row[field] || ''
                }
              }
            }
          }
        }
          return reply(route, matched)
        }
        if (method === 'POST') {
          const values: Row[] = Array.isArray(body) ? body : [body]
          if (values.some(v => !v || v.store_id !== store || v.client_id !== guest)) return reply(route, { message: 'Forbidden' }, 403)
          const inserted = values.map(v => {
            const existing = data[table].find(r => r.client_id === guest && r.store_id === store &&
              (v.id ? r.id === v.id : r.conversation_id === v.conversation_id))
            if (existing) return Object.assign(existing, v)
            const row = { ...v }
            applyChatInsert(table, row)
            data[table].push(row)
            return row
          })
          return reply(route, inserted)
        }
        return reply(route, { message: 'Forbidden' }, 403)
      }
      if (table === 'store_profiles' && data.stores.some(r => r.store_id === store &&
          (r.is_write_allowed === false || r.service_status === 'read_only' || r.service_status === 'deleted')))
        return reply(route, { message: 'Store is read-only' }, 403)
      if (method === 'POST') {
        const values: Row[] = Array.isArray(body) ? body : [body]
        if (['store_profiles', 'appointment_settings'].includes(table) && data[table].some(r => r.store_id === store))
          return reply(route, { code: '23505', message: 'Duplicate profile' }, 409)
        if (values.some((v) => !v || v.store_id !== actor.store)) return reply(route, { message: 'Invalid store' }, 403)
        const inserted = values.map((v) => {
          const existing = req.headers()['prefer']?.includes('resolution=merge-duplicates')
            ? data[table].find((r) => r.id === v.id && r.store_id === actor.store) : undefined
          if (existing) { Object.assign(existing, v); applyChatInsert(table, existing); return existing }
          const row = { ...v, id: v.id || crypto.randomUUID(), ...(['store_profiles', 'store_employees', 'appointment_settings'].includes(table) ? { updated_at: new Date().toISOString() } : {}) }
          applyChatInsert(table, row)
          data[table].push(row)
          return row
        })
        if (failuresAfterWrite.delete(method + ' ' + path)) return reply(route, { message: 'Response lost after write' }, 503)
        return reply(route, inserted)
      }
      const matched = filterRows(data[table].filter((r) => r.store_id === actor.store), url.searchParams)
      if (method === 'PATCH') {
        if (body?.store_id && body.store_id !== actor.store) return reply(route, { message: 'Invalid store' }, 403)
        for (const row of matched) {
          if (table === 'appointment_requests') applyBookingPatch(row, body)
          else {
            const oldVersion = String(row.updated_at || '')
            const old = { ...row }
            Object.assign(row, body)
            if (['store_employees', 'appointment_settings'].includes(table))
              row.updated_at = new Date(Math.max(Date.now(), Date.parse(oldVersion) + 1 || 0)).toISOString()
            if (table === 'store_profiles') {
              for (const field of ['title', 'subtitle', 'description', 'address', 'hours', 'business_status']) {
                const key = field + '_i18n'
                const translations = { ...(old[key] as object || {}), ...(row[key] as object || {}) }
                if (row[field] !== old[field]) Object.assign(translations, { default: row[field] ?? '' })
                if (old[key] || row[key] || row[field] !== old[field]) row[key] = translations
              }
              row.updated_at = new Date(Math.max(Date.now(), Date.parse(oldVersion) + 1 || 0)).toISOString()
            }
          }
        }
      } else data[table] = data[table].filter((r) => !matched.includes(r))
      return reply(route, matched)
    }
    return route.fallback()
  }
  await context.route(fixtureOrigin + '/**', handleBusinessRequest)
  await context.route('**/api/booking-payments', handleBusinessRequest)
  return { data, requests, chatImageSignatureResults, unexpected: base.unexpected,
    failAnnouncementUploadsAfter(skip: number, count: number) { announcementUploadFailure = { skip, count } },
    failChatUploadsAfter(skip: number, count: number) { uploadFailureWindow = { skip, count } },
    failQueryNext(method: string, path: string, param: string, value: string) {
      queryFailures.push({ method, path, param, value })
    },
    holdQueryNext(method: string, path: string, param: string, value: string) {
      let release!: () => void
      const promise = new Promise<void>(resolve => { release = resolve })
      queryHolds.push({ method, path, param, value, promise })
      return release
    },
    failAfterWriteNext(method: string, path: string) { failuresAfterWrite.add(method + ' ' + path) },
    clearFailure(method: string, path: string) { failures.delete(method + ' ' + path) },
    failAlways(method: string, path: string) { failures.set(method + ' ' + path, Infinity) },
    delayNext(method: string, path: string, ms: number) { delays.set(method + ' ' + path, ms) },
    holdNext(method: string, path: string) {
      let release!: () => void
      const promise = new Promise<void>(resolve => { release = resolve })
      holds.set(method + ' ' + path, promise)
      return release
    },
    holdCatalogPage(offset: number) {
      let release!: () => void
      const promise = new Promise<void>(resolve => { release = resolve })
      catalogPageHolds.set(offset, promise)
      return release
    },
    respondNext(method: string, path: string, status: number, body: unknown = { message: 'Injected failure' }) {
      const key = method + ' ' + path
      responses.set(key, [...(responses.get(key) || []), { status, body }])
    },
    substituteNextPasswordIdentity() { substitutedPasswordIdentity = otherId },
    failLogoutAfterPasswordUpdate() { failLogoutAfterPasswordUpdate = true },
    failPasswordResponseAfterWrite() { failPasswordResponseAfterWrite = true },
    failNext(method: string, path: string) { failures.set(method + ' ' + path, (failures.get(method + ' ' + path) || 0) + 1) },
    allowNextRecoveryUpdate() { allowRecoveryUpdate = true },
    resetPassword() { for (const a of identities) passwords.set(a.id, merchantPassword) }
  }
}

export async function signIn(page: import('@playwright/test').Page, email = merchantEmail, password = merchantPassword) {
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await page.getByPlaceholder('Enter email').fill(email)
  await page.getByPlaceholder('Enter password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible()
}
