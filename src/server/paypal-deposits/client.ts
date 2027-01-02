import { createHash } from 'node:crypto'
import { env, Failure } from '../booking-payments/runtime'

// This adapter intentionally has no live endpoint.
const base = 'https://api-m.sandbox.paypal.com'
let cached: { token: string; expires: number; credentials: string } | undefined
export function configured() {
  return env('PAYPAL_DEPOSIT_MODE') === 'sandbox' && Boolean(env('PAYPAL_DEPOSIT_CLIENT_ID') &&
    env('PAYPAL_DEPOSIT_CLIENT_SECRET') && env('PAYPAL_DEPOSIT_PARTNER_ID') &&
    env('PAYPAL_DEPOSIT_BN_CODE') && env('PAYPAL_DEPOSIT_WEBHOOK_ID'))
}
export function requestId(value: string) {
  const h = createHash('sha256').update('ndjc-paypal-deposit:' + value).digest('hex').slice(0, 32).split('')
  h[12] = '5'; h[16] = '8'
  return [h.slice(0,8), h.slice(8,12), h.slice(12,16), h.slice(16,20), h.slice(20)].map(x => x.join('')).join('-')
}
async function accessToken() {
  if (!configured()) throw new Failure(503, 'paypal_sandbox_not_configured')
  const credentials = env('PAYPAL_DEPOSIT_CLIENT_ID') + ':' + env('PAYPAL_DEPOSIT_CLIENT_SECRET')
  if (cached?.credentials === credentials && cached.expires > Date.now() + 60000) return cached.token
  const response = await fetch(base + '/v1/oauth2/token', { method: 'POST', cache: 'no-store',
    headers: { Authorization: 'Basic ' + Buffer.from(credentials).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded', 'PayPal-Request-Id': requestId('oauth-' + Date.now()) },
    body: 'grant_type=client_credentials', signal: AbortSignal.timeout(15000) })
  const data = await response.json()
  if (!response.ok || typeof data.access_token !== 'string' || !Number.isFinite(data.expires_in))
    throw new Failure(502, 'paypal_auth_failed')
  cached = { token: data.access_token, expires: Date.now() + data.expires_in * 1000, credentials }
  return cached.token
}
export async function paypal(path: string, body?: unknown, id?: string, merchant?: string): Promise<any> {
  if (!/^\/(v1|v2)\/[a-zA-Z0-9_/?=.%&-]+$/.test(path) || path.includes('..'))
    throw new Failure(400, 'invalid_paypal_path')
  if (merchant && !/^[A-Z0-9]{8,32}$/.test(merchant)) throw new Failure(400, 'invalid_paypal_merchant')
  const headers: Record<string,string> = { Authorization: 'Bearer ' + await accessToken(),
    'Content-Type': 'application/json', Prefer: 'return=representation', 'PayPal-Partner-Attribution-Id': env('PAYPAL_DEPOSIT_BN_CODE') }
  if (body !== undefined && path !== '/v1/notifications/verify-webhook-signature') {
    if (!id) throw new Failure(400, 'paypal_idempotency_required')
    headers['PayPal-Request-Id'] = requestId(id)
  }
  if (merchant) headers['PayPal-Auth-Assertion'] = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url') +
    '.' + Buffer.from(JSON.stringify({ iss: env('PAYPAL_DEPOSIT_CLIENT_ID'), payer_id: merchant })).toString('base64url') + '.'
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), cache: 'no-store', signal: AbortSignal.timeout(20000) })
    if (response.status === 429 && attempt < 2) {
      const seconds = Number(response.headers.get('retry-after'))
      await new Promise(resolve => setTimeout(resolve, Math.min(4000, Math.max(500 * 2 ** attempt, Number.isFinite(seconds) ? seconds * 1000 : 0))))
      continue
    }
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      // PayPal's debug ID is safe for support. Never log request bodies or credentials.
      const debug = typeof data.debug_id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(data.debug_id) ? data.debug_id : undefined
      console.error('paypal_deposit_error', { status: response.status, debug })
      const declined = data.details?.some((d: any) => d.issue === 'INSTRUMENT_DECLINED')
      throw new Failure(declined ? 409 : 502, declined ? 'paypal_instrument_declined' : 'paypal_request_failed')
    }
    return data
  }
}
export function money(minor: number, currency: string) {
  if (!Number.isSafeInteger(minor) || minor < 1 || !['usd','eur','gbp','jpy','cad','aud'].includes(currency))
    throw new Failure(400, 'invalid_paypal_amount')
  return currency === 'jpy' ? String(minor) : (minor / 100).toFixed(2)
}
export function approvalUrl(links: any[]) {
  const href = links?.find(l => ['approve','payer-action','action_url'].includes(l.rel))?.href
  try {
    const u = new URL(href)
    if (u.protocol !== 'https:' || u.hostname !== 'www.sandbox.paypal.com' || u.username || u.password) throw new Error()
    return u.toString()
  } catch { throw new Failure(502, 'invalid_paypal_link') }
}
export async function verifyWebhook(req: Request, event: unknown) {
  const fields = { auth_algo: 'paypal-auth-algo', cert_url: 'paypal-cert-url',
    transmission_id: 'paypal-transmission-id', transmission_sig: 'paypal-transmission-sig',
    transmission_time: 'paypal-transmission-time' }
  const headers = Object.fromEntries(Object.entries(fields).map(([key, header]) => [key, req.headers.get(header)]))
  if (Object.values(headers).some(v => !v)) throw new Failure(400, 'invalid_paypal_signature')
  const result = await paypal('/v1/notifications/verify-webhook-signature',
    { ...headers, webhook_id: env('PAYPAL_DEPOSIT_WEBHOOK_ID'), webhook_event: event })
  if (result.verification_status !== 'SUCCESS') throw new Failure(400, 'invalid_paypal_signature')
}
