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
function origin(): string {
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
  if (!res.ok) throw new Failure(res.status === 401 || res.status === 403 ? 403 : 409, 'database_request_failed')
  const raw = await res.text()
  return raw ? JSON.parse(raw) : null
}
async function requireMerchant(req: Request, store: string) {
  const auth = req.headers.get('authorization') || ''
  if (!/^Bearer [^ ]+$/.test(auth)) throw new Failure(401, 'sign_in_required')
  const token = auth.slice(7)
  const user = await fetch(url() + '/auth/v1/user', { headers: { apikey: anonKey(), Authorization: auth } })
  if (!user.ok) throw new Failure(401, 'sign_in_required')
  if (await db('rpc/can_manage_store', { target_store_id: store }, token) !== true ||
      await db('rpc/can_write_store', { target_store_id: store }, token) !== true) {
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
  if (!res.ok) throw new Failure(502, 'stripe_request_failed')
  return await res.json()
}
async function accountRow(store: string) {
  const rows = await db('store_payment_accounts?store_id=eq.' + encodeURIComponent(store) + '&select=*')
  return rows[0] || null
}
async function syncAccount(store: string, row: any) {
  if (row.stripe_mode !== mode()) throw new Failure(409, 'stripe_mode_mismatch')
  const a = await stripe('accounts/' + encodeURIComponent(row.stripe_account_id))
  const patch = { charges_enabled: a.charges_enabled === true, payouts_enabled: a.payouts_enabled === true,
    details_submitted: a.details_submitted === true, updated_at: new Date().toISOString() }
  await db('store_payment_accounts?on_conflict=store_id', { ...row, ...patch }, serviceKey(),
    { Prefer: 'resolution=merge-duplicates,return=representation' })
  return { ...row, ...patch }
}
function publicAccount(row: any) {
  return row ? { connected: true, chargesEnabled: row.charges_enabled, payoutsEnabled: row.payouts_enabled,
    detailsSubmitted: row.details_submitted, mode: row.stripe_mode } : { connected: false }
}
async function merchantAction(req: Request, input: any, store: string) {
  await requireMerchant(req, store)
  let account = await accountRow(store)
  if (input.action === 'status') {
    const configured = /^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY'))
    if (account && configured) account = await syncAccount(store, account)
    const settings = await db('booking_deposit_settings?store_id=eq.' + encodeURIComponent(store) + '&select=*')
    const services = await db('booking_deposit_services?store_id=eq.' + encodeURIComponent(store) + '&select=dish_id,amount_minor')
    const dishes = await db('dishes?store_id=eq.' + encodeURIComponent(store) + '&select=id,name&order=name.asc,id.asc&limit=501')
    return { configured, ...publicAccount(account), settings: settings[0] || null, services,
      dishes: dishes.slice(0, 500), tooManyDishes: dishes.length > 500 }
  }
  if (input.action === 'connect') {
    const m = mode()
    const base = origin() + '/pwa/' + encodeURIComponent(store) + '?ndjc_payments=1'
    if (!account) {
      if (typeof input.country !== 'string' || !/^[A-Z]{2}$/.test(input.country)) throw new Failure(400, 'invalid_country')
      const a = await stripe('accounts', new URLSearchParams({ type: 'express', country: input.country,
        'capabilities[card_payments][requested]': 'true', 'capabilities[transfers][requested]': 'true' }),
        undefined, 'ndjc-connect-' + m + '-' + store)
      const row = { store_id: store, stripe_account_id: a.id, stripe_mode: m,
        charges_enabled: a.charges_enabled === true, payouts_enabled: a.payouts_enabled === true,
        details_submitted: a.details_submitted === true }
      await db('store_payment_accounts?on_conflict=store_id', row, serviceKey(), { Prefer: 'resolution=ignore-duplicates' })
      account = await accountRow(store)
    }
    if (!account || account.stripe_mode !== m) throw new Failure(409, 'stripe_mode_mismatch')
    const link = await stripe('account_links', new URLSearchParams({ account: account.stripe_account_id,
      type: 'account_onboarding', refresh_url: base, return_url: base }))
    return { url: link.url }
  }
  if (input.action === 'manage') {
    if (!account || account.stripe_mode !== mode()) throw new Failure(409, 'account_not_connected')
    const link = await stripe('accounts/' + encodeURIComponent(account.stripe_account_id) + '/login_links', new URLSearchParams())
    return { url: link.url }
  }
  if (input.action === 'save_settings') {
    if (input.enabled && (!account || account.stripe_mode !== mode())) throw new Failure(409, 'account_not_ready')
    if (input.enabled && account) await syncAccount(store, account)
    await db('rpc/ndjc_save_deposit_settings', { p_store_id: store, p_enabled: input.enabled,
      p_currency: input.currency, p_notice: input.cancelNoticeHours, p_services: input.services })
    return { ok: true }
  }
  throw new Failure(400, 'unknown_action')
}
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405)
  try {
    const input = await req.json()
    const store = typeof input.storeId === 'string' ? input.storeId.trim() : ''
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(store)) throw new Failure(400, 'invalid_store')
    return reply(await merchantAction(req, input, store))
  } catch (e) {
    return reply({ error: e instanceof Failure ? e.code : 'request_failed' }, e instanceof Failure ? e.status : 500)
  }
})
