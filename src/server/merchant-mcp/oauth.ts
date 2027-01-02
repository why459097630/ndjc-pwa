import { db, Failure } from '../booking-payments/runtime'
import { checkOrigin, equal, hash, metadata, opaque, origin, redirectAllowed, refreshSession, resource,
  seal, secretKey, storesFor, table, unseal, userFor } from './security'

const iso = (ms: number) => new Date(ms).toISOString()
const enc = encodeURIComponent
const error = (code: string, status = 400) => Response.json({ error: code }, {
  status, headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' }
})
export const json = (value: unknown, status = 200) => Response.json(value, {
  status, headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' }
})
export function handleFailure(e: unknown) {
  return error(e instanceof Failure ? e.code : 'server_error', e instanceof Failure ? e.status : 500)
}
async function readJson(req: Request) {
  const raw = await req.text()
  if (raw.length > 20000) throw new Failure(413, 'request_too_large')
  try { return JSON.parse(raw) } catch { throw new Failure(400, 'invalid_request') }
}
export function authorizationMetadata() {
  const base = origin()
  return json({ issuer: base, authorization_endpoint: base + '/mcp/authorize',
    token_endpoint: base + '/api/mcp/oauth/token', registration_endpoint: base + '/api/mcp/oauth/register',
    revocation_endpoint: base + '/api/mcp/oauth/revoke', response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_basic', 'client_secret_post'],
    scopes_supported: ['merchant'] })
}
export function resourceMetadata() {
  return json({ resource: resource(), authorization_servers: [origin()], scopes_supported: ['merchant'],
    bearer_methods_supported: ['header'] })
}
export function challenge() {
  return 'Bearer resource_metadata="' + metadata() + '", scope="merchant"'
}
export async function register(req: Request) {
  secretKey(); origin()
  const body = await readJson(req)
  const uris = body.redirect_uris
  const method = body.token_endpoint_auth_method || 'none'
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 ||
    uris.some((u: unknown) => typeof u !== 'string' || u.length > 2048 || !redirectAllowed(u)) ||
    !['none', 'client_secret_basic', 'client_secret_post'].includes(method)) return error('invalid_client_metadata')
  const id = opaque(), secret = method === 'none' ? null : opaque()
  const name = typeof body.client_name === 'string' ? body.client_name.slice(0, 100) : 'AI client'
  await table('clients', '', 'POST', { id, name, redirect_uris: [...new Set(uris)],
    secret_hash: secret ? hash(secret) : null })
  return json({ client_id: id, client_name: name, redirect_uris: uris,
    token_endpoint_auth_method: method, ...(secret ? { client_secret: secret } : {}),
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }, 201)
}
async function clientFor(id: unknown) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(id)) throw new Failure(400, 'invalid_client')
  const rows = await table('clients', 'id=eq.' + id + '&select=*')
  if (!rows[0]) throw new Failure(400, 'invalid_client')
  return rows[0]
}
function validateRequest(q: URLSearchParams, client: Record<string, any>) {
  const redirect = q.get('redirect_uri') || ''
  const challenge = q.get('code_challenge') || ''
  if (q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256' ||
    !/^[A-Za-z0-9_-]{43}$/.test(challenge) || !client.redirect_uris.includes(redirect) ||
    (q.has('resource') && q.get('resource') !== resource()) ||
    (q.has('scope') && q.get('scope') !== 'merchant')) throw new Failure(400, 'invalid_request')
  return { redirect, challenge, state: q.get('state') }
}
export async function inspectAuthorization(req: Request) {
  const q = new URL(req.url).searchParams
  const client = await clientFor(q.get('client_id'))
  const v = validateRequest(q, client)
  return json({ client_name: client.name, redirect_host: new URL(v.redirect).host })
}
export async function authorize(req: Request) {
  checkOrigin(req); secretKey()
  const b = await readJson(req)
  const q = new URLSearchParams()
  for (const k of ['client_id','redirect_uri','code_challenge','code_challenge_method','response_type','state','resource','scope'])
    if (typeof b[k] === 'string') q.set(k, b[k])
  const client = await clientFor(q.get('client_id'))
  const v = validateRequest(q, client)
  if (b.approve !== true) {
    const target = new URL(v.redirect)
    target.searchParams.set('error', 'access_denied')
    if (v.state !== null) target.searchParams.set('state', v.state)
    return json({ redirect: target.toString() })
  }
  if (typeof b.access_token !== 'string' || typeof b.refresh_token !== 'string' || !Number.isSafeInteger(b.expires_at))
    return error('invalid_session', 401)
  const user = await userFor(b.access_token)
  if (!(await storesFor(b.access_token)).length) return error('merchant_required', 403)
  // The verified access token supplies the expiry. Never trust an expiry sent by the browser.
  let exp = 0
  try { exp = JSON.parse(Buffer.from(b.access_token.split('.')[1], 'base64url').toString()).exp } catch {}
  if (!Number.isSafeInteger(exp) || exp * 1000 < Date.now() + 60000) return error('invalid_session', 401)
  const code = opaque()
  await table('grants', '', 'POST', { client_id: client.id, user_id: user, redirect_uri: v.redirect,
    challenge: v.challenge, code_hash: hash(code), code_expires_at: iso(Date.now() + 300000),
    session_cipher: seal({ access_token: b.access_token, refresh_token: b.refresh_token }),
    session_expires_at: iso(exp * 1000) })
  const target = new URL(v.redirect)
  target.searchParams.set('code', code)
  if (v.state !== null) target.searchParams.set('state', v.state)
  return json({ redirect: target.toString() })
}
async function authenticateClient(req: Request, form: URLSearchParams) {
  let id = form.get('client_id') || '', secret = form.get('client_secret') || ''
  const basic = req.headers.get('authorization')
  if (basic) {
    if (!basic.startsWith('Basic ') || secret) throw new Failure(401, 'invalid_client')
    const raw = Buffer.from(basic.slice(6), 'base64').toString()
    const split = raw.indexOf(':')
    if (split < 0) throw new Failure(401, 'invalid_client')
    id = decodeURIComponent(raw.slice(0, split)); secret = decodeURIComponent(raw.slice(split + 1))
  }
  const client = await clientFor(id)
  if (client.secret_hash ? !equal(hash(secret), client.secret_hash) : Boolean(secret))
    throw new Failure(401, 'invalid_client')
  return client
}
export async function token(req: Request) {
  const raw = await req.text()
  if (raw.length > 12000) return error('invalid_request')
  const form = new URLSearchParams(raw)
  const client = await authenticateClient(req, form)
  if (form.has('resource') && form.get('resource') !== resource()) return error('invalid_target')
  const kind = form.get('grant_type')
  const access = opaque(), refresh = opaque()
  let rows: Record<string, any>[]
  if (kind === 'authorization_code') {
    const code = form.get('code') || '', verifier = form.get('code_verifier') || ''
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return error('invalid_grant')
    const h = hash(code)
    rows = await table('grants', 'code_hash=eq.' + h + '&client_id=eq.' + client.id + '&select=*')
    const g = rows[0]
    if (!g || g.revoked_at || Date.parse(g.code_expires_at) <= Date.now() ||
      g.redirect_uri !== form.get('redirect_uri') || !equal(hash(verifier), g.challenge)) return error('invalid_grant')
    const expires = Math.min(Date.now() + 900000, Date.parse(g.session_expires_at) - 30000)
    if (expires <= Date.now()) return error('invalid_grant')
    rows = await table('grants', 'id=eq.' + g.id + '&code_hash=eq.' + h + '&revoked_at=is.null', 'PATCH', {
      code_hash: null, access_hash: hash(access), access_expires_at: iso(expires),
      refresh_hash: hash(refresh), refresh_expires_at: iso(Date.now() + 30 * 86400000) })
    if (!rows.length) return error('invalid_grant')
    return json({ access_token: access, token_type: 'Bearer', refresh_token: refresh,
      expires_in: Math.floor((expires - Date.now()) / 1000), scope: 'merchant' })
  }
  if (kind !== 'refresh_token') return error('unsupported_grant_type')
  const h = hash(form.get('refresh_token') || ''), lease = opaque()
  rows = await db('rpc/ndjc_mcp_claim_refresh', { p_hash: h, p_client: client.id, p_lease: lease })
  const g = rows[0]
  if (!g) return error('invalid_grant')
  try {
    let session = unseal(g.session_cipher)
    let expires = Date.parse(g.session_expires_at)
    if (expires < Date.now() + 960000) {
      const refreshed = await refreshSession(session.refresh_token)
      if (refreshed.user?.id !== g.user_id || !refreshed.access_token || !refreshed.refresh_token ||
          !Number.isSafeInteger(refreshed.expires_at)) throw new Failure(401, 'invalid_grant')
      session = { access_token: refreshed.access_token, refresh_token: refreshed.refresh_token }
      expires = refreshed.expires_at * 1000
    }
    const accessExpiry = Math.min(Date.now() + 900000, expires - 30000)
    if (accessExpiry <= Date.now()) throw new Failure(401, 'invalid_grant')
    const updated = await table('grants', 'id=eq.' + g.id + '&lease_id=eq.' + lease + '&revoked_at=is.null', 'PATCH', {
      session_cipher: seal(session), session_expires_at: iso(expires), access_hash: hash(access),
      access_expires_at: iso(accessExpiry), refresh_hash: hash(refresh), lease_id: null, lease_until: null })
    if (!updated.length) return error('invalid_grant')
    return json({ access_token: access, token_type: 'Bearer', refresh_token: refresh,
      expires_in: Math.floor((accessExpiry - Date.now()) / 1000), scope: 'merchant' })
  } catch {
    await table('grants', 'id=eq.' + g.id + '&lease_id=eq.' + lease, 'PATCH', { revoked_at: iso(Date.now()) })
    return error('invalid_grant')
  }
}
export async function revoke(req: Request) {
  const raw = await req.text()
  if (raw.length > 12000) return error('invalid_request')
  const form = new URLSearchParams(raw)
  const client = await authenticateClient(req, form)
  const h = hash(form.get('token') || '')
  for (const col of ['access_hash','refresh_hash'])
    await table('grants', col + '=eq.' + h + '&client_id=eq.' + client.id, 'PATCH', { revoked_at: iso(Date.now()) })
  return json({})
}
