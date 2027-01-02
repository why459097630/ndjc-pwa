import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { anonKey, db, Failure, pwaOrigin, serviceKey, supabaseHeaders, url } from '../booking-payments/runtime'

export const opaque = () => randomBytes(32).toString('base64url')
export const hash = (value: string) => createHash('sha256').update(value).digest('base64url')
export function equal(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
export function origin() {
  try {
    const u = new URL(process.env.NDJC_MCP_ORIGIN || '')
    const local = process.env.NODE_ENV !== 'production' && u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname)
    if ((!local && u.protocol !== 'https:') || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw new Error()
    return u.origin
  } catch { throw new Failure(503, 'mcp_not_configured') }
}
export const resource = () => origin() + '/api/mcp'
export const metadata = () => origin() + '/.well-known/oauth-protected-resource/api/mcp'
export function secretKey() {
  const key = Buffer.from(process.env.NDJC_MCP_ENCRYPTION_KEY || '', 'base64')
  if (key.length !== 32) throw new Failure(503, 'mcp_not_configured')
  return key
}
export function seal(value: unknown) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', secretKey(), iv)
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url')
}
export function openSealed(value: string): unknown {
  const bytes = Buffer.from(value, 'base64url')
  const cipher = createDecipheriv('aes-256-gcm', secretKey(), bytes.subarray(0, 12))
  cipher.setAuthTag(bytes.subarray(12, 28))
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString())
}
export function unseal(value: string) {
  return openSealed(value) as { access_token: string; refresh_token: string }
}
export async function table(name: 'clients' | 'grants' | 'actions', query: string, method = 'GET', body?: unknown) {
  const res = await fetch(url() + '/rest/v1/ndjc_mcp_' + name + (query ? '?' + query : ''), {
    method, headers: { ...supabaseHeaders(serviceKey()), Prefer: 'return=representation' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), cache: 'no-store'
  })
  if (!res.ok) throw new Failure(503, 'mcp_storage_unavailable')
  return res.json() as Promise<Record<string, any>[]>
}
export async function userFor(token: string): Promise<string> {
  const res = await fetch(url() + '/auth/v1/user', { headers: { apikey: anonKey(), Authorization: 'Bearer ' + token }, cache: 'no-store' })
  if (!res.ok) throw new Failure(401, 'invalid_session')
  const user = await res.json()
  if (typeof user.id !== 'string') throw new Failure(401, 'invalid_session')
  return user.id
}
export async function refreshSession(refresh_token: string) {
  const res = await fetch(url() + '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST', headers: { apikey: anonKey(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token }), cache: 'no-store'
  })
  if (!res.ok) throw new Failure(401, 'reauthorization_required')
  return await res.json() as { access_token: string; refresh_token: string; expires_at: number; user: { id: string } }
}
export function redirectAllowed(value: string) {
  try {
    const u = new URL(value)
    return !u.username && !u.password && !u.hash &&
      (u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)))
  } catch { return false }
}
export function checkOrigin(req: Request) {
  if (req.headers.get('origin') !== origin()) throw new Failure(403, 'invalid_origin')
}
export async function merchantToken(req: Request) {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization') || '')
  if (!match) throw new Failure(401, 'invalid_token')
  const rows = await table('grants', 'access_hash=eq.' + hash(match[1]) + '&select=*')
  const g = rows[0]
  if (!g || g.revoked_at || Date.parse(g.access_expires_at) <= Date.now()) throw new Failure(401, 'invalid_token')
  const session = unseal(g.session_cipher)
  const user = await userFor(session.access_token)
  if (user !== g.user_id) throw new Failure(401, 'invalid_token')
  return { user, token: session.access_token, grant: g.id as string }
}
export async function storesFor(token: string) {
  const user = await userFor(token)
  const res = await fetch(url() + '/rest/v1/store_memberships?select=store_id&is_active=eq.true&auth_user_id=eq.' + encodeURIComponent(user), {
    headers: { ...supabaseHeaders(token) }, cache: 'no-store'
  })
  if (!res.ok) throw new Failure(403, 'store_access_denied')
  return await res.json() as { store_id: string }[]
}
export async function authorizeStore(token: string, store: string, write: boolean) {
  if (!/^store_[0-9]{1,20}$/.test(store)) throw new Failure(400, 'invalid_store')
  if (await db('rpc/can_manage_store', { target_store_id: store }, token) !== true ||
    (write && await db('rpc/can_write_store', { target_store_id: store }, token) !== true))
    throw new Failure(403, 'store_access_denied')
}
export async function userRequest(token: string, path: string, method = 'GET', body?: unknown) {
  const res = await fetch(url() + '/rest/v1/' + path, {
    method, headers: { ...supabaseHeaders(token), Prefer: 'return=representation', Origin: method === 'GET' ? origin() : pwaOrigin() },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), cache: 'no-store'
  })
  if (!res.ok) {
    const error = await res.json().catch(() => ({}))
    throw new Failure(res.status === 401 || res.status === 403 ? 403 : 409,
      typeof error.code === 'string' ? 'database_' + error.code.replace(/[^a-zA-Z0-9]/g, '') : 'database_request_failed')
  }
  const bodyText = await res.text()
  return bodyText ? JSON.parse(bodyText) : null
}
