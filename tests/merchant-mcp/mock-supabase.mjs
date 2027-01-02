// Local test double. Never used by production routes.
import http from 'node:http'
import { randomUUID } from 'node:crypto'
const tables = { ndjc_mcp_clients: [], ndjc_mcp_grants: [], ndjc_mcp_actions: [],
  categories: [], store_employees: [], chat_messages: [], announcements: [], store_profiles: [],
  chat_conversations: [{ store_id: 'store_000001', conversation_id: 'cloud:store_000001:guest-123', client_id: 'guest-123' }],
  store_memberships: [{ store_id: 'store_000001', auth_user_id: '11111111-1111-4111-8111-111111111111', is_active: true }],
  appointment_requests: [{ id: '22222222-2222-4222-8222-222222222222', store_id: 'store_000001',
    customer_name: 'Test customer', service_title: 'Haircut', status: 'pending', updated_at: '2027-01-03T10:00:00+00:00' }] }
const initial = structuredClone(tables)
const user = { id: '11111111-1111-4111-8111-111111111111', email: 'merchant@example.com', is_anonymous: false,
  aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const exp = Math.floor(Date.now()/1000) + 3600
const access = [Buffer.from('{}').toString('base64url'), Buffer.from(JSON.stringify({ sub: user.id, exp })).toString('base64url'), 'signature'].join('.')
const send = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS' }); res.end(JSON.stringify(data)) }
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1:3211')
  if (req.method === 'OPTIONS') return send(res, 200, {})
  let raw = ''; for await (const chunk of req) raw += chunk
  let body = {}; try { body = raw ? JSON.parse(raw) : {} } catch { return send(res, 400, {}) }
  if (u.pathname === '/reset' && req.method === 'POST') { for (const k of Object.keys(tables)) tables[k] = structuredClone(initial[k]); return send(res, 200, {}) }
  if (u.pathname === '/health') return send(res, 200, {})
  if (u.pathname === '/auth/v1/token') {
    if (body.email && (body.email !== user.email || body.password !== 'test-password')) return send(res, 400, { message: 'Invalid credentials' })
    return send(res, 200, { access_token: access, refresh_token: 'test-refresh', expires_in: 3600,
      expires_at: exp, token_type: 'bearer', user })
  }
  if (u.pathname === '/auth/v1/user') return req.headers.authorization === 'Bearer ' + access
    ? send(res, 200, user) : send(res, 401, {})
  const name = u.pathname.split('/').at(-1)
  if (name === 'can_manage_store' || name === 'can_write_store')
    return send(res, 200, req.headers.authorization === 'Bearer ' + access && body.target_store_id === 'store_000001')
  if (name === 'ndjc_mcp_claim_refresh') {
    const row = tables.ndjc_mcp_grants.find(r => r.refresh_hash === body.p_hash && r.client_id === body.p_client && !r.revoked_at && !r.lease_id)
    if (row) row.lease_id = body.p_lease
    return send(res, 200, row ? [row] : [])
  }
  if (name === 'ndjc_save_booking_changes') {
    const row = tables.appointment_requests.find(r => r.id === body.p_booking_id && r.store_id === body.p_store_id &&
      r.updated_at === body.p_expected_updated_at)
    if (!row) return send(res, 409, { code: '40001' })
    Object.assign(row, { status: body.p_status, employee_id: body.p_employee_id, updated_at: new Date().toISOString() })
    return send(res, 200, [row])
  }
  if (name === 'ndjc_mutate_category' && body.p_action === 'create') {
    const row = { id: randomUUID(), store_id: body.p_store_id, name: body.p_name }
    tables.categories.push(row); return send(res, 200, row)
  }
  if (name === 'ndjc_save_announcement_draft') {
    const row = { id: body.p_id, store_id: body.p_store, body: body.p_body, status: 'draft', revision: 1 }
    tables.announcements.push(row); return send(res, 200, row)
  }
  if (!(name in tables)) return send(res, 404, {})
  const rows = tables[name]
  const matches = r => [...u.searchParams].every(([k,v]) => {
    if (['select','order','limit','offset'].includes(k)) return true
    if (v === 'is.null') return r[k] == null
    if (v.startsWith('eq.')) return String(r[k]) === v.slice(3)
    return false
  })
  if (req.method === 'POST') {
    const row = { id: randomUUID(), created_at: new Date().toISOString(), ...(name === 'ndjc_mcp_actions' ? { state: 'pending' } : {}), ...body }
    rows.push(row); return send(res, 201, [row])
  }
  const selected = rows.filter(matches)
  if (req.method === 'PATCH') selected.forEach(r => Object.assign(r, body))
  return send(res, 200, selected.slice(Number(u.searchParams.get('offset') || 0),
    Number(u.searchParams.get('offset') || 0) + Number(u.searchParams.get('limit') || 1000)))
}).listen(3211, '127.0.0.1')
