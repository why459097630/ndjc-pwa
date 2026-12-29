// Stripe Connect booking deposits. Secrets stay in Supabase Edge Function secrets.
const env = (name: string) => Deno.env.get(name) || ''
const url = () => env('SUPABASE_URL').replace(/\/$/, '')
const serviceKey = () => env('SUPABASE_SERVICE_ROLE_KEY')
const anonKey = () => env('SUPABASE_ANON_KEY')
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-ndjc-store-id, x-ndjc-client-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}
class Failure extends Error {
  constructor(public status: number, public code: string) { super(code) }
}
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
})
function mode(): 'test' | 'live' {
  const key = env('STRIPE_SECRET_KEY')
  if (key.startsWith('sk_test_')) return 'test'
  if (key.startsWith('sk_live_')) return 'live'
  throw new Failure(503, 'stripe_not_configured')
}
function pwaOrigin(): string {
  const raw = env('NDJC_PWA_ORIGIN')
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw new Error()
    return u.origin
  } catch { throw new Failure(503, 'pwa_origin_not_configured') }
}
async function db(path: string, body?: unknown, bearer = serviceKey(), headers: Record<string,string> = {}) {
  const res = await fetch(url() + '/rest/v1/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { apikey: bearer === serviceKey() ? serviceKey() : anonKey(),
      Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
  if (!res.ok) {
    const error = await res.json().catch(() => null)
    if (path === 'rpc/ndjc_deposit_reserve' && error?.message === 'Deposit quote has changed')
      throw new Failure(409, 'deposit_quote_changed')
    throw new Failure(res.status === 401 || res.status === 403 ? 403 : 409, 'database_request_failed')
  }
  const raw = await res.text()
  return raw ? JSON.parse(raw) : null
}
async function requireMerchant(req: Request, store: string, allowRead = false) {
  const auth = req.headers.get('authorization') || ''
  if (!/^Bearer [^ ]+$/.test(auth)) throw new Failure(401, 'sign_in_required')
  const token = auth.slice(7)
  const user = await fetch(url() + '/auth/v1/user', { headers: { apikey: anonKey(), Authorization: auth } })
  if (!user.ok) throw new Failure(401, 'sign_in_required')
  if (await db('rpc/can_manage_store', { target_store_id: store }, token) !== true ||
      (!allowRead && await db('rpc/can_write_store', { target_store_id: store }, token) !== true)) {
    throw new Failure(403, 'store_access_denied')
  }
}
async function stripe(path: string, fields?: URLSearchParams, account?: string, idempotency?: string) {
  mode()
  const headers: Record<string,string> = { Authorization: 'Bearer ' + env('STRIPE_SECRET_KEY') }
  if (account) headers['Stripe-Account'] = account
  if (idempotency) headers['Idempotency-Key'] = idempotency
  if (fields) headers['Content-Type'] = 'application/x-www-form-urlencoded'
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method: fields ? 'POST' : 'GET', headers, ...(fields ? { body: fields } : {})
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const safe = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9_.\[\]-]{1,100}$/.test(value) ? value : undefined
    console.error('stripe_api_error', JSON.stringify({
      operation: path === 'checkout/sessions' ? 'checkout_create' : 'stripe_api',
      status: res.status, type: safe(body?.error?.type), code: safe(body?.error?.code),
      param: safe(body?.error?.param), requestId: safe(res.headers.get('request-id')),
      message: typeof body?.error?.message === 'string' ? body.error.message
        .replace(/https?:\/\/[^\s"'<>]+/gi, '[url]')
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
        .replace(/[a-zA-Z0-9_-]{16,}/g, '[redacted]')
        .replace(/["'][^"'\n]{1,200}["']/g, '[value]').slice(0, 400) : undefined
    }))
    throw new Failure(502, 'stripe_request_failed')
  }
  return await res.json()
}
async function accountRow(store: string) {
  const rows = await db('store_payment_accounts?store_id=eq.' + encodeURIComponent(store) + '&select=*')
  return rows[0] || null
}
// Direct charges with merchant-paid processing fees require a full Stripe Dashboard account.
function supportsDirectCharges(account: any): boolean {
  const controller = account?.controller
  return controller?.stripe_dashboard?.type === 'full' &&
    controller?.fees?.payer === 'account' && controller?.losses?.payments === 'stripe'
}
function accountReady(account: any): boolean {
  return supportsDirectCharges(account) && account.charges_enabled === true &&
    account.payouts_enabled === true && account.details_submitted === true
}
// Stripe can return to the platform while individual requirements are still under review.
// Only expose the resulting state, never identity fields or document contents.
function accountProgress(account: any): 'needs_information' | 'verifying' | 'ready' {
  if (accountReady(account)) return 'ready'
  const requirements = account?.requirements
  const pending: string[] = Array.isArray(requirements?.pending_verification) ? requirements.pending_verification : []
  const due: string[] = Array.isArray(requirements?.currently_due) ? requirements.currently_due : []
  const pastDue: string[] = Array.isArray(requirements?.past_due) ? requirements.past_due : []
  const errors = Array.isArray(requirements?.errors) ? requirements.errors : []
  if (errors.length || [...due, ...pastDue].some(field => !pending.includes(field))) return 'needs_information'
  if (pending.length || requirements?.disabled_reason === 'requirements.pending_verification') return 'verifying'
  return 'needs_information'
}
async function updateAccount(store: string, accountId: string, patch: Record<string,unknown>) {
  const res = await fetch(url() + '/rest/v1/store_payment_accounts?store_id=eq.' + encodeURIComponent(store) +
    '&stripe_account_id=eq.' + encodeURIComponent(accountId), {
    method: 'PATCH', headers: { apikey: serviceKey(), Authorization: 'Bearer ' + serviceKey(),
      'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify(patch)
  })
  if (!res.ok) throw new Failure(409, 'account_update_failed')
  const rows = await res.json()
  if (!Array.isArray(rows) || !rows.length) throw new Failure(409, 'account_changed')
  return rows[0]
}
async function syncAccount(store: string, row: any) {
  if (row.stripe_mode !== mode()) throw new Failure(409, 'stripe_mode_mismatch')
  const a = await stripe('accounts/' + encodeURIComponent(row.stripe_account_id))
  const patch = { charges_enabled: supportsDirectCharges(a) && a.charges_enabled === true, payouts_enabled: a.payouts_enabled === true,
    details_submitted: a.details_submitted === true, updated_at: new Date().toISOString() }
  const updated = await updateAccount(store, row.stripe_account_id, patch)
  return { ...updated, needs_reconnect: !supportsDirectCharges(a), country: a.country, progress: accountProgress(a) }
}
function publicAccount(row: any) {
  return row ? { connected: true, chargesEnabled: !row.needs_reconnect && row.charges_enabled, payoutsEnabled: !row.needs_reconnect && row.payouts_enabled,
    detailsSubmitted: !row.needs_reconnect && row.details_submitted, mode: row.stripe_mode, needsReconnect: row.needs_reconnect === true,
    country: row.country } : { connected: false }
}
// Countries generally available on Stripe. Connect eligibility is also checked by Stripe.
const stripeCountries = 'AU AT BE BR BG CA HR CY CZ DK EE FI FR DE GI GR HK HU IE IT JP LV LI LT LU MY MT MX NL NZ NO PL PT RO SG SK SI ES SE CH GB US'.split(' ')
async function createDirectAccount(country: unknown, requestId: string, m: string) {
  if (typeof country !== 'string' || !stripeCountries.includes(country)) throw new Failure(400, 'invalid_country')
  const a = await stripe('accounts', new URLSearchParams({
    country, 'controller[stripe_dashboard][type]': 'full', 'controller[fees][payer]': 'account',
    'controller[losses][payments]': 'stripe',
    'capabilities[card_payments][requested]': 'true', 'capabilities[transfers][requested]': 'true',
    'metadata[ndjc_account_request]': requestId
  }), undefined, 'ndjc-connect-account-' + m + '-' + requestId)
  if (!a.id || !supportsDirectCharges(a)) throw new Failure(409, 'unsupported_stripe_account')
  return a
}
async function accountRequest(store: string, id: string) {
  if (!validId(id)) throw new Failure(400, 'invalid_request')
  const rows = await db('store_stripe_account_requests?store_id=eq.' + encodeURIComponent(store) + '&id=eq.' + id + '&select=*')
  if (!rows[0] || rows[0].stripe_mode !== mode()) throw new Failure(404, 'account_request_not_found')
  return rows[0]
}
async function ensureRequestedAccount(store: string, r: any) {
  if (r.state === 'cancelled' || r.state === 'retired') throw new Failure(409, 'account_request_closed')
  if (r.stripe_account_id) return r
  const a = await createDirectAccount(r.country, r.id, r.stripe_mode)
  const attached = await db('rpc/ndjc_attach_stripe_account', {
    p_store: store, p_request: r.id, p_account: a.id, p_charges: a.charges_enabled === true,
    p_payouts: a.payouts_enabled === true, p_details: a.details_submitted === true
  })
  if (attached.state === 'cancelled') throw new Failure(409, 'account_request_closed')
  return attached
}
async function onboardingLink(store: string, accountId: string) {
  const base = pwaOrigin() + '/pwa/' + encodeURIComponent(store) + '?ndjc_payments=1'
  const link = await stripe('account_links', new URLSearchParams({
    account: accountId, type: 'account_onboarding', refresh_url: base, return_url: base
  }))
  return { url: link.url }
}
async function beginAccount(store: string, country: unknown, replace: boolean, expected: unknown, expectedRequest?: string) {
  const m = mode()
  pwaOrigin()
  if (typeof country !== 'string' || !stripeCountries.includes(country) ||
    (expected !== null && typeof expected !== 'string')) throw new Failure(400, 'invalid_account_request')
  if (expectedRequest && (!validId(expectedRequest) || replace !== Boolean(expected))) {
    throw new Failure(400, 'invalid_account_request')
  }
  const r = expectedRequest
    ? await db('rpc/ndjc_replace_pending_stripe_request', {
      p_store: store, p_mode: m, p_country: country, p_expected: expected, p_request: expectedRequest
    })
    : await db('rpc/ndjc_begin_stripe_account', {
      p_store: store, p_mode: m, p_country: country, p_replace: replace, p_expected: expected
    })
  return await ensureRequestedAccount(store, r)
}
async function paymentAccountAction(input: any, store: string, current: any) {
  if (input.action === 'payment_accounts_status') {
    const configured = /^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY')) &&
      Boolean(env('STRIPE_CONNECT_WEBHOOK_SECRET')) && Boolean(env('NDJC_PWA_ORIGIN'))
    if (current && configured) current = await syncAccount(store, current)
    const rows = await db('store_stripe_account_requests?store_id=eq.' + encodeURIComponent(store) +
      '&state=in.(creating,pending)&select=*')
    let pending = rows[0] || null
    if (pending && configured && pending.stripe_mode === mode() && pending.stripe_account_id) {
      const a = await stripe('accounts/' + encodeURIComponent(pending.stripe_account_id))
      pending = { ...pending, country: a.country, progress: accountProgress(a), ready: accountReady(a) }
    }
    return { configured, current: current ? { ...publicAccount(current), id: current.stripe_account_id,
      progress: current.progress ?? (current.charges_enabled && current.payouts_enabled && current.details_submitted ? 'ready' : 'needs_information'),
      ready: !current.needs_reconnect && current.charges_enabled && current.payouts_enabled && current.details_submitted } : null,
      pending: pending ? { id: pending.id, country: pending.country, state: pending.state,
        ready: pending.ready === true, progress: pending.progress ?? 'needs_information', mode: pending.stripe_mode } : null, countries: stripeCountries }
  }
  if (input.action === 'create_stripe_account') {
    if (typeof input.replace !== 'boolean' || !Object.hasOwn(input, 'expectedAccountId')) throw new Failure(400, 'invalid_account_request')
    if (Object.hasOwn(input, 'expectedRequestId') &&
      (typeof input.expectedRequestId !== 'string' || !validId(input.expectedRequestId))) {
      throw new Failure(400, 'invalid_account_request')
    }
    const r = await beginAccount(store, input.country, input.replace, input.expectedAccountId, input.expectedRequestId)
    return await onboardingLink(store, r.stripe_account_id)
  }
  if (input.action === 'resume_stripe_account') {
    const r = await accountRequest(store, input.requestId)
    if (!['creating','pending'].includes(r.state)) throw new Failure(409, 'account_request_closed')
    const attached = await ensureRequestedAccount(store, r)
    return await onboardingLink(store, attached.stripe_account_id)
  }
  if (input.action === 'activate_stripe_account' || input.action === 'cancel_stripe_account') {
    const r = await accountRequest(store, input.requestId)
    if (!Object.hasOwn(input, 'expectedAccountId') ||
      !(typeof input.expectedAccountId === 'string' || input.expectedAccountId === null))
      throw new Failure(400, 'invalid_account_request')
    if (input.action === 'cancel_stripe_account') {
      await db('rpc/ndjc_cancel_stripe_account', { p_store: store, p_request: r.id,
        p_expected: input.expectedAccountId, p_mode: mode() })
    } else {
      if (r.state !== 'pending' || !r.stripe_account_id) throw new Failure(409, 'account_not_ready')
      const a = await stripe('accounts/' + encodeURIComponent(r.stripe_account_id))
      if (!accountReady(a)) throw new Failure(409, 'account_not_ready')
      await db('rpc/ndjc_finish_stripe_account', { p_store: store, p_request: r.id,
        p_expected: input.expectedAccountId, p_mode: mode(), p_activate: true })
    }
    return { ok: true }
  }
  throw new Failure(400, 'unknown_action')
}
async function merchantAction(req: Request, input: any, store: string) {
  await requireMerchant(req, store, ['status', 'deposit_status', 'deposit_snapshot', 'deposit_items', 'retry_refund', 'payment_accounts_status'].includes(input.action))
  let account = await accountRow(store)
  if (['payment_accounts_status','create_stripe_account','resume_stripe_account','activate_stripe_account','cancel_stripe_account'].includes(input.action))
    return await paymentAccountAction(input, store, account)
  if (input.action === 'status') {
    const configured = /^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY')) && Boolean(env('STRIPE_CONNECT_WEBHOOK_SECRET')) && Boolean(env('NDJC_PWA_ORIGIN'))
    if (account && configured) account = await syncAccount(store, account)
    const settings = await db('booking_deposit_settings?store_id=eq.' + encodeURIComponent(store) + '&select=*')
    const services = await db('booking_deposit_services?store_id=eq.' + encodeURIComponent(store) + '&select=*')
    const dishes = await db('dishes?store_id=eq.' + encodeURIComponent(store) + '&select=id,name&order=name.asc,id.asc&limit=501')
    return { configured, ...publicAccount(account), settings: settings[0] || null, services,
      settingsVersion: settings[0]?.updated_at ?? null, dishes: dishes.slice(0, 500), tooManyDishes: dishes.length > 500 }
  }
  if (input.action === 'deposit_status' || input.action === 'deposit_snapshot') {
    const configured = /^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY')) && Boolean(env('STRIPE_CONNECT_WEBHOOK_SECRET')) && Boolean(env('NDJC_PWA_ORIGIN'))
    if (input.action === 'deposit_status' && account && configured) account = await syncAccount(store, account)
    const settings = await db('booking_deposit_settings?store_id=eq.' + encodeURIComponent(store) + '&select=*')
    return { configured, ...publicAccount(account), settings: settings[0] || null, settingsVersion: settings[0]?.updated_at ?? null }
  }
  if (input.action === 'deposit_items') {
    const offset = Number(input.offset ?? 0)
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000 || typeof input.search !== 'string' || input.search.length > 100)
      throw new Failure(400, 'invalid_page')
    return { items: await db('rpc/ndjc_deposit_items', { p_store_id: store, p_search: input.search, p_offset: offset, p_limit: 51 }) }
  }
  if (input.action === 'save_deposit_rules') {
    if (input.enabled) {
      pwaOrigin()
      if (!env('STRIPE_CONNECT_WEBHOOK_SECRET') || !account || account.stripe_mode !== mode()) throw new Failure(409, 'account_not_ready')
      account = await syncAccount(store, account)
      if (account.needs_reconnect || !account.charges_enabled || !account.payouts_enabled || !account.details_submitted)
        throw new Failure(409, 'account_not_ready')
    }
    if (!Object.prototype.hasOwnProperty.call(input, 'expectedVersion') ||
      !['fixed','percent'].includes(input.mode) || !Number.isSafeInteger(input.value)) throw new Failure(400, 'invalid_rule')
    await db('rpc/ndjc_save_deposit_rules', { p_store_id: store, p_enabled: input.enabled, p_currency: input.currency,
      p_notice: input.cancelNoticeHours, p_mode: input.mode, p_value: input.value, p_expected_version: input.expectedVersion })
    return { ok: true }
  }
  if (input.action === 'save_deposit_globals') {
    if (input.enabled) {
      pwaOrigin()
      if (!env('STRIPE_CONNECT_WEBHOOK_SECRET') || !account || account.stripe_mode !== mode()) throw new Failure(409, 'account_not_ready')
      account = await syncAccount(store, account)
      if (account.needs_reconnect || !account.charges_enabled || !account.payouts_enabled || !account.details_submitted)
        throw new Failure(409, 'account_not_ready')
    }
    if (!Object.prototype.hasOwnProperty.call(input, 'expectedVersion')) throw new Failure(409, 'settings_version_required')
    await db('rpc/ndjc_save_deposit_globals', { p_store_id: store, p_enabled: input.enabled, p_currency: input.currency,
      p_notice: input.cancelNoticeHours, p_expected_version: input.expectedVersion })
    return { ok: true }
  }
  if (input.action === 'save_deposit_amount') {
    if (!validId(input.dishId) || (input.amountMinor !== null && !Number.isSafeInteger(input.amountMinor)) ||
        !Object.prototype.hasOwnProperty.call(input, 'expectedVersion')) throw new Failure(400, 'invalid_amount')
    await db('rpc/ndjc_save_deposit_amount', { p_store_id: store, p_dish_id: input.dishId,
      p_amount: input.amountMinor, p_expected_version: input.expectedVersion })
    return { ok: true }
  }
  if (input.action === 'connect' || input.action === 'reconnect') {
    const m = mode()
    if (account && account.stripe_mode !== m) throw new Failure(409, 'stripe_mode_mismatch')
    if (!account || input.action === 'reconnect') {
      if (!account && input.action === 'reconnect') throw new Failure(409, 'account_not_connected')
      const r = await beginAccount(store, input.country, Boolean(account), account?.stripe_account_id ?? null)
      return await onboardingLink(store, r.stripe_account_id)
    }
    const current = await stripe('accounts/' + encodeURIComponent(account.stripe_account_id))
    if (!supportsDirectCharges(current)) throw new Failure(409, 'account_reconnect_required')
    return await onboardingLink(store, account.stripe_account_id)
  }
  if (input.action === 'manage') {
    if (!account || account.stripe_mode !== mode()) throw new Failure(409, 'account_not_connected')
    const current = await stripe('accounts/' + encodeURIComponent(account.stripe_account_id))
    if (supportsDirectCharges(current)) return { url: 'https://dashboard.stripe.com/' }
    const link = await stripe('accounts/' + encodeURIComponent(account.stripe_account_id) + '/login_links', new URLSearchParams())
    return { url: link.url }
  }
  if (input.action === 'save_settings') throw new Failure(409, 'update_app_required')
  if (input.action === 'retry_refund') {
    if (!validId(input.bookingId)) throw new Failure(400, 'invalid_booking')
    const ok = await db('rpc/ndjc_retry_deposit_refund', { p_store: store, p_id: input.bookingId })
    if (!ok) throw new Failure(409, 'refund_not_retryable')
    return { ok: true }
  }
  throw new Failure(400, 'unknown_action')
}
function scopedHeaders(store: string, client: string) {
  return { 'x-ndjc-store-id': store, 'x-ndjc-client-id': client }
}
async function requireGuest(req: Request, store: string) {
  const client = (req.headers.get('x-ndjc-client-id') || '').trim()
  const authorization = req.headers.get('authorization') || ''
  if (!client || !/^Bearer [^ ]+$/.test(authorization)) throw new Failure(401, 'guest_session_required')
  const response = await fetch(url() + '/auth/v1/user', {
    headers: { apikey: anonKey(), Authorization: authorization }
  })
  if (!response.ok) throw new Failure(401, 'guest_session_required')
  const user = await response.json()
  if (!user.is_anonymous || user.id !== client ||
      await db('rpc/can_chat_public_store', { p_store_id: store, p_client_id: client },
        authorization.slice(7), scopedHeaders(store, client)) !== true) {
    throw new Failure(403, 'customer_access_denied')
  }
  return client
}
function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
async function patchPayment(id: string, patch: Record<string,unknown>) {
  const res = await fetch(url() + '/rest/v1/booking_deposit_payments?booking_id=eq.' + encodeURIComponent(id), {
    method: 'PATCH', headers: { apikey: serviceKey(), Authorization: 'Bearer ' + serviceKey(),
      'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify(patch)
  })
  if (!res.ok) throw new Failure(409, 'payment_update_failed')
}
// Release a hold only after Stripe confirms the session can no longer be paid.
async function expireUnpaidCheckout(id: string, p: any): Promise<string> {
  if (p.state !== 'awaiting') return p.state
  if (!p.stripe_session_id || p.stripe_mode !== mode()) throw new Failure(409, 'session_not_ready')
  const path = 'checkout/sessions/' + encodeURIComponent(p.stripe_session_id)
  let session = await stripe(path, undefined, p.stripe_account_id)
  if (session.payment_status === 'paid' || session.status === 'complete') return 'awaiting'
  if (session.status === 'open') {
    try {
      session = await stripe(path + '/expire', new URLSearchParams(), p.stripe_account_id, 'ndjc-booking-' + id + '-expire')
    } catch (error) {
      // A payment can complete between the read and the expiration request.
      session = await stripe(path, undefined, p.stripe_account_id)
      if (session.payment_status === 'paid' || session.status === 'complete') return 'awaiting'
      if (session.status !== 'expired') throw error
    }
  }
  if (session.status !== 'expired' || session.payment_status === 'paid') return 'awaiting'
  return await db('rpc/ndjc_deposit_cancel_unpaid', { p_booking_id: id })
}
async function guestAction(req: Request, input: any, store: string) {
  const client = await requireGuest(req, store)
  if (input.action === 'quote') {
    if (!validId(input.dishId)) throw new Failure(400, 'invalid_dish')
    const quote = await db('rpc/ndjc_booking_deposit_quote', { p_store_id: store, p_dish_id: input.dishId },
      anonKey(), scopedHeaders(store, client))
    if (!quote.required || !quote.available || quote.amount_minor == null) return quote
    const row = await accountRow(store)
    if (!row || !env('STRIPE_CONNECT_WEBHOOK_SECRET') || !env('NDJC_PWA_ORIGIN') ||
        !/^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY')) || row.stripe_mode !== mode()) return { ...quote, available: false }
    const assignedMode = await db('rpc/ndjc_stripe_store_mode', { p_store: store })
    if (assignedMode !== mode()) return { ...quote, available: false }
    const current = await stripe('accounts/' + encodeURIComponent(row.stripe_account_id))
    return { ...quote, available: quote.available === true && accountReady(current) }
  }
  if (input.action === 'cancel_checkout' || input.action === 'resume_checkout') {
    if (!validId(input.bookingId)) throw new Failure(400, 'invalid_booking')
    const bookings = await db('appointment_requests?id=eq.' + input.bookingId + '&store_id=eq.' +
      encodeURIComponent(store) + '&client_id=eq.' + encodeURIComponent(client) + '&select=id')
    if (!bookings.length) throw new Failure(404, 'booking_not_found')
    const payments = await db('booking_deposit_payments?booking_id=eq.' + input.bookingId + '&select=*')
    const p = payments[0]
    if (!p) throw new Failure(404, 'payment_not_found')
    if (input.action === 'cancel_checkout') return { state: await expireUnpaidCheckout(input.bookingId, p) }
    if (p.state !== 'awaiting') return { state: p.state }
    if (Date.parse(p.expires_at) <= Date.now()) return { state: await expireUnpaidCheckout(input.bookingId, p) }
    if (!p.stripe_session_id || p.stripe_mode !== mode()) throw new Failure(409, 'session_not_ready')
    const session = await stripe('checkout/sessions/' + encodeURIComponent(p.stripe_session_id), undefined, p.stripe_account_id)
    if (session.status === 'open' && session.payment_status !== 'paid' && session.url) {
      return { state: 'awaiting', url: session.url }
    }
    if (session.status === 'expired') return { state: await expireUnpaidCheckout(input.bookingId, p) }
    return { state: 'awaiting' }
  }
  if (input.action === 'payment_status') {
    if (!validId(input.bookingId)) throw new Failure(400, 'invalid_booking')
    const bookings = await db('appointment_requests?id=eq.' + input.bookingId + '&store_id=eq.' +
      encodeURIComponent(store) + '&client_id=eq.' + encodeURIComponent(client) + '&select=id,status')
    if (!bookings.length) throw new Failure(404, 'booking_not_found')
    const rows = await db('booking_deposit_payments?booking_id=eq.' + input.bookingId + '&store_id=eq.' +
      encodeURIComponent(store) + '&select=state,amount_minor,currency')
    return { bookingStatus: bookings[0].status, payment: rows[0] || null }
  }
  if (input.action !== 'checkout' || !validId(input.requestId) || !validId(input.dishId) ||
      (input.employeeId && !validId(input.employeeId))) throw new Failure(400, 'invalid_booking')
  const m = mode()
  if (!env('STRIPE_CONNECT_WEBHOOK_SECRET') || !Number.isSafeInteger(input.expectedAmountMinor) ||
      !['usd','eur','gbp','jpy','cad','aud'].includes(input.expectedCurrency)) throw new Failure(503, 'payments_not_ready')
  if (!Number.isInteger(input.expectedNoticeHours) || input.expectedNoticeHours < 0 || input.expectedNoticeHours > 168)
    throw new Failure(409, 'deposit_quote_changed')
  const base = pwaOrigin() + '/pwa/' + encodeURIComponent(store)
  const account = await accountRow(store)
  if (!account || account.stripe_mode !== m) throw new Failure(409, 'account_not_ready')
  const current = await stripe('accounts/' + encodeURIComponent(account.stripe_account_id))
  if (!accountReady(current)) throw new Failure(409, 'account_not_ready')
  if (!account.charges_enabled || !account.payouts_enabled || !account.details_submitted) {
    await updateAccount(store, account.stripe_account_id, { charges_enabled: true, payouts_enabled: true,
      details_submitted: true, updated_at: new Date().toISOString() })
  }
  const field = (key: string, max: number) => typeof input[key] === 'string' ? input[key].trim().slice(0,max) : ''
  const dishRows = await db('dishes?id=eq.' + input.dishId + '&store_id=eq.' + encodeURIComponent(store) + '&select=id,name')
  if (!dishRows.length) throw new Failure(404, 'service_not_found')
  const payload = { store_id: store, client_id: client, customer_name: field('customerName',200),
    customer_contact: field('customerContact',300), service_title: dishRows[0].name,
    preferred_date: field('date',10), preferred_time: field('time',5), note: field('note',2000),
    source_dish_id: input.dishId, employee_id: input.employeeId || null,
    deposit_expected_minor: input.expectedAmountMinor, deposit_expected_currency: input.expectedCurrency,
    deposit_expected_notice_hours: input.expectedNoticeHours }
  const p = await db('rpc/ndjc_deposit_reserve', { p_request_id: input.requestId, p_payload: payload, p_mode: m },
    serviceKey(), scopedHeaders(store, client))
  if (p.stripe_account_id !== account.stripe_account_id) throw new Failure(409, 'account_changed')
  if (p.state === 'paid') return { state: 'paid', bookingId: input.requestId }
  if (p.state !== 'awaiting' || Date.parse(p.expires_at) <= Date.now()) throw new Failure(409, 'reservation_expired')
  const fields = new URLSearchParams({
    mode: 'payment', 'payment_method_types[0]': 'card',
    'line_items[0][price_data][currency]': p.currency,
    'line_items[0][price_data][unit_amount]': String(p.amount_minor),
    'line_items[0][price_data][product_data][name]': 'Booking deposit',
    'line_items[0][quantity]': '1',
    'metadata[ndjc_booking_id]': input.requestId,
    'payment_intent_data[metadata][ndjc_booking_id]': input.requestId,
    expires_at: String(Math.floor(Date.parse(p.stripe_expires_at || p.expires_at) / 1000) - (p.stripe_expires_at ? 0 : 60)),
    success_url: base + '?ndjc_checkout=success&booking_id=' + input.requestId,
    cancel_url: base + '?ndjc_checkout=cancel&booking_id=' + input.requestId
  })
  const session = await stripe('checkout/sessions', fields, p.stripe_account_id, 'ndjc-booking-' + input.requestId + '-checkout')
  if (!session.url || !session.id) throw new Failure(502, 'checkout_unavailable')
  await patchPayment(input.requestId, { stripe_session_id: session.id, updated_at: new Date().toISOString() })
  return { state: 'awaiting', bookingId: input.requestId, url: session.url }
}
async function verifyStripeSignature(body: string, signature: string) {
  const secret = env('STRIPE_CONNECT_WEBHOOK_SECRET')
  if (!secret) throw new Failure(503, 'webhook_not_configured')
  const parts = signature.split(',').map(x => x.split('='))
  const t = parts.find(x => x[0] === 't')?.[1] || ''
  if (!/^\d+$/.test(t) || Math.abs(Date.now()/1000 - Number(t)) > 300) throw new Failure(400, 'invalid_signature')
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  const data = new TextEncoder().encode(t + '.' + body)
  for (const [version, hex] of parts) {
    if (version !== 'v1' || !/^[0-9a-f]{64}$/i.test(hex || '')) continue
    const bytes = Uint8Array.from(hex.match(/../g)!, x => parseInt(x,16))
    if (await crypto.subtle.verify('HMAC', key, bytes, data)) return
  }
  throw new Failure(400, 'invalid_signature')
}
async function webhook(req: Request) {
  const body = await req.text()
  await verifyStripeSignature(body, req.headers.get('stripe-signature') || '')
  const event = JSON.parse(body)
  if (event.livemode !== (mode() === 'live')) throw new Failure(400, 'stripe_mode_mismatch')
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data?.object
    const id = session?.metadata?.ndjc_booking_id
    if (!validId(id) || session.payment_status !== 'paid') return reply({ received: true })
    if (!event.account || typeof session.payment_intent !== 'string' || !Number.isInteger(session.amount_total)) {
      throw new Failure(400, 'invalid_payment_event')
    }
    if (!Number.isInteger(event.created)) throw new Failure(400, 'invalid_payment_event')
    await db('rpc/ndjc_deposit_apply_payment_v2', { p_booking_id: id, p_account: event.account,
      p_session: session.id, p_intent: session.payment_intent, p_amount: session.amount_total,
      p_currency: session.currency, p_paid_at: new Date(event.created * 1000).toISOString() })
  }
  if (event.type === 'checkout.session.expired' || event.type === 'payment_intent.payment_failed') {
    const object = event.data?.object
    const id = object?.metadata?.ndjc_booking_id
    if (validId(id) && typeof event.account === 'string') {
      const rows = await db('booking_deposit_payments?booking_id=eq.' + id + '&select=*')
      const p = rows[0]
      if (p && p.state === 'awaiting' && p.stripe_mode === mode() &&
          p.stripe_account_id === event.account && p.stripe_session_id) {
        if (event.type === 'checkout.session.expired' && object.id === p.stripe_session_id &&
            object.status === 'expired' && object.payment_status !== 'paid') {
          await expireUnpaidCheckout(id, p)
        } else if (event.type === 'payment_intent.payment_failed' && typeof object.id === 'string') {
          // Ignore a delayed failure if the customer has already retried successfully.
          const intent = await stripe('payment_intents/' + encodeURIComponent(object.id), undefined, event.account)
          const session = await stripe('checkout/sessions/' + encodeURIComponent(p.stripe_session_id), undefined, event.account)
          if (intent.status === 'requires_payment_method' && session.status === 'open' &&
              session.payment_status !== 'paid' && session.payment_intent === intent.id) {
            await expireUnpaidCheckout(id, p)
          }
        }
      }
    }
  }
  if (event.type === 'charge.refunded') {
    const charge = event.data?.object
    if (event.account && typeof charge?.payment_intent === 'string' && Number.isSafeInteger(charge.amount_refunded)) {
      await db('rpc/ndjc_deposit_sync_refund', { p_account: event.account,
        p_intent: charge.payment_intent, p_amount: charge.amount_refunded })
    }
  }
  if (event.type === 'account.updated') {
    const account = event.data?.object
    if (typeof account?.id === 'string') {
      const rows = await db('store_payment_accounts?stripe_account_id=eq.' + encodeURIComponent(account.id) +
        '&stripe_mode=eq.' + mode() + '&select=*')
      if (rows[0]) {
        await updateAccount(rows[0].store_id, account.id, {
          charges_enabled: supportsDirectCharges(account) && account.charges_enabled === true, payouts_enabled: account.payouts_enabled === true,
          details_submitted: account.details_submitted === true, updated_at: new Date().toISOString()
        })
      }
    }
  }
  return reply({ received: true })
}
async function processRefund(p: any) {
  if (p.stripe_mode !== mode() || !p.stripe_payment_intent_id) return
  try {
    const refund = p.stripe_refund_id
      ? await stripe('refunds/' + encodeURIComponent(p.stripe_refund_id), undefined, p.stripe_account_id)
      : await stripe('refunds', new URLSearchParams({
          payment_intent: p.stripe_payment_intent_id,
          amount: String(p.amount_minor - p.refunded_minor),
          'metadata[ndjc_booking_id]': p.booking_id
        }), p.stripe_account_id, 'ndjc-refund-' + p.booking_id + '-' + p.refund_generation + '-' + p.refunded_minor)
    const result = refund.status === 'succeeded' ? 'succeeded'
      : ['failed','canceled'].includes(refund.status) ? 'failed' : 'pending'
    await db('rpc/ndjc_deposit_refund_result', { p_id: p.booking_id, p_refund: refund.id, p_result: result })
  } catch {
    await db('rpc/ndjc_deposit_refund_result', { p_id: p.booking_id,
      p_refund: p.stripe_refund_id || null, p_result: 'transport_error' })
  }
}
async function sendBookingNotification(p: any) {
  const res = await fetch(url() + '/functions/v1/send_push', {
    method: 'POST', headers: { apikey: serviceKey(), Authorization: 'Bearer ' + serviceKey(),
      'Content-Type': 'application/json', ...scopedHeaders(p.store_id, p.client_id) },
    body: JSON.stringify({ type: 'appointment_created', push_type: 'appointment_created',
      audience: 'appointment_merchant', target_audience: 'appointment_merchant',
      store_id: p.store_id, appointment_id: p.booking_id, open_as: 'merchant',
      target_client_id: p.client_id, scope_client_id: p.client_id, actor: 'public',
      title: 'New booking request', body: 'A booking deposit has been paid.',
      data: { store_id: p.store_id, appointment_id: p.booking_id, open_as: 'merchant' } })
  })
  if (!res.ok) throw new Failure(502, 'notification_failed')
  await db('rpc/ndjc_finish_deposit_notification', { p_id: p.booking_id })
}
async function worker(req: Request) {
  const token = req.headers.get('x-ndjc-worker-token') || ''
  if (!token || await db('rpc/ndjc_verify_deposit_worker', { p_token: token }) !== true) {
    throw new Failure(403, 'worker_access_denied')
  }
  if (!/^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY'))) return reply({ idle: true })
  const expired = await db('rpc/ndjc_claim_expired_deposit_holds', {})
  for (let i = 0; i < expired.length; i += 5) {
    await Promise.allSettled(expired.slice(i, i + 5).map((p: any) => expireUnpaidCheckout(p.booking_id, p)))
  }
  const refunds = await db('rpc/ndjc_claim_deposit_refunds', {})
  const notifications = await db('rpc/ndjc_claim_deposit_notifications', {})
  // Bound concurrency to keep the scheduled invocation within the Edge runtime limits.
  for (const [rows, run] of [[refunds, processRefund], [notifications, sendBookingNotification]] as const) {
    for (let i = 0; i < rows.length; i += 5) {
      await Promise.allSettled(rows.slice(i, i + 5).map(run))
    }
  }
  return reply({ processed: true })
}
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405)
  try {
    if (new URL(req.url).pathname.endsWith('/webhook')) return await webhook(req)
    if (new URL(req.url).pathname.endsWith('/worker')) return await worker(req)
    const input = await req.json()
    const store = typeof input.storeId === 'string' ? input.storeId.trim() : ''
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(store)) throw new Failure(400, 'invalid_store')
    if (['quote','checkout','payment_status','cancel_checkout','resume_checkout'].includes(input.action)) return reply(await guestAction(req, input, store))
    return reply(await merchantAction(req, input, store))
  } catch (e) {
    return reply({ error: e instanceof Failure ? e.code : 'request_failed' }, e instanceof Failure ? e.status : 500)
  }
})
