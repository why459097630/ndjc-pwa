// Server-only payment runtime. Never import this module from a client component.

export const env = (name: string): string => {
  const aliases: Record<string, string[]> = {
    SUPABASE_URL: ['APP_CLOUD_SUPABASE_URL', 'NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL'],
    SUPABASE_SERVICE_ROLE_KEY: ['APP_CLOUD_SUPABASE_SERVICE_ROLE_KEY'],
    SUPABASE_ANON_KEY: ['NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY']
  }
  return (aliases[name] || [name]).map(key => process.env[key]?.trim() || '').find(Boolean) || ''
}
export const url = () => {
  const value = env('SUPABASE_URL').replace(/\/$/, '')
  if (!value) throw new Failure(503, 'supabase_not_configured')
  return value
}
export const serviceKey = () => {
  const value = env('SUPABASE_SERVICE_ROLE_KEY')
  if (!value) throw new Failure(503, 'supabase_not_configured')
  return value
}
export const anonKey = () => {
  const value = env('SUPABASE_ANON_KEY')
  if (!value) throw new Failure(503, 'supabase_not_configured')
  return value
}
export class Failure extends Error {
  constructor(public status: number, public code: string) { super(code) }
}
export const reply = (data: unknown, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store' }
})
export function mode(): 'test' | 'live' {
  const key = env('STRIPE_SECRET_KEY')
  if (key.startsWith('sk_test_')) return 'test'
  if (key.startsWith('sk_live_')) return 'live'
  throw new Failure(503, 'stripe_not_configured')
}
export function pwaOrigin(): string {
  try {
    const u = new URL(env('NDJC_PWA_ORIGIN'))
    const local = process.env.NODE_ENV !== 'production' && u.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(u.hostname)
    if ((!local && u.protocol !== 'https:') || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw new Error()
    return u.origin
  } catch { throw new Failure(503, 'pwa_origin_not_configured') }
}
export function supabaseHeaders(bearer: string): Record<string, string> {
  const service = serviceKey()
  const anon = anonKey()
  const key = bearer === service ? service : anon
  // New Supabase API keys are not JWTs. User access tokens remain in Authorization.
  return { apikey: key, 'Content-Type': 'application/json',
    ...(bearer.split('.').length === 3 ? { Authorization: 'Bearer ' + bearer } : {}) }
}
export async function db(path: string, body?: unknown, bearer = serviceKey(), headers: Record<string,string> = {}) {
  const res = await fetch(url() + '/rest/v1/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...supabaseHeaders(bearer), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), cache: 'no-store'
  })
  if (!res.ok) {
    const error = await res.json().catch(() => null)
    if (['rpc/ndjc_deposit_reserve','rpc/ndjc_paypal_sandbox_reserve'].includes(path) && error?.message === 'Deposit quote has changed')
      throw new Failure(409, 'deposit_quote_changed')
    throw new Failure(res.status === 401 || res.status === 403 ? 403 : 409, 'database_request_failed')
  }
  const raw = await res.text()
  return raw ? JSON.parse(raw) : null
}
export function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
export function scopedHeaders(store: string, client: string) {
  return { 'x-ndjc-store-id': store, 'x-ndjc-client-id': client }
}
export async function requireMerchant(req: Request, store: string, allowRead = false) {
  const auth = req.headers.get('authorization') || ''
  if (!/^Bearer [^ ]+$/.test(auth)) throw new Failure(401, 'sign_in_required')
  const token = auth.slice(7)
  const user = await fetch(url() + '/auth/v1/user', { headers: { apikey: anonKey(), Authorization: auth }, cache: 'no-store' })
  if (!user.ok) throw new Failure(401, 'sign_in_required')
  if (await db('rpc/can_manage_store', { target_store_id: store }, token) !== true ||
      (!allowRead && await db('rpc/can_write_store', { target_store_id: store }, token) !== true)) {
    throw new Failure(403, 'store_access_denied')
  }
}
export async function stripe(path: string, fields?: URLSearchParams, account?: string, idempotency?: string) {
  mode()
  const headers: Record<string,string> = { Authorization: 'Bearer ' + env('STRIPE_SECRET_KEY') }
  if (account) headers['Stripe-Account'] = account
  if (idempotency) headers['Idempotency-Key'] = idempotency
  if (fields) headers['Content-Type'] = 'application/x-www-form-urlencoded'
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method: fields ? 'POST' : 'GET', headers, cache: 'no-store', ...(fields ? { body: fields } : {})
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

export async function assertStoreMode(store: string) {
  const expected = mode()
  const assigned = await db('rpc/ndjc_stripe_store_mode', { p_store: store })
  if (assigned !== expected) throw new Failure(409, 'stripe_mode_mismatch')
}
