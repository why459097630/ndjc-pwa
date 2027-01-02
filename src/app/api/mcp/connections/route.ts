import { Failure } from '@/server/booking-payments/runtime'
import { checkOrigin, table, userFor } from '@/server/merchant-mcp/security'
import { handleFailure, json } from '@/server/merchant-mcp/oauth'
export const runtime = 'nodejs'
async function owner(req: Request) {
  const token = /^Bearer ([^ ]+)$/.exec(req.headers.get('authorization') || '')?.[1]
  if (!token) throw new Failure(401, 'sign_in_required')
  return await userFor(token)
}
export async function GET(req: Request) {
  try {
    const user = await owner(req)
    const rows = await table('grants', 'user_id=eq.' + encodeURIComponent(user) +
      '&revoked_at=is.null&select=id,client_id,created_at,refresh_expires_at')
    const clients = await Promise.all([...new Set(rows.map(row => String(row.client_id)))].map(async id => {
      const client = await table('clients', 'id=eq.' + encodeURIComponent(id) + '&select=id,name')
      return [id, client[0]?.name || 'AI client'] as const
    }))
    const names = new Map(clients)
    return json(rows.map(row => ({ ...row, client_name: names.get(String(row.client_id)) || 'AI client' })))
  } catch (e) { return handleFailure(e) }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req)
    const user = await owner(req), body = await req.json()
    if (typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) throw new Failure(400, 'invalid_request')
    await table('grants', 'id=eq.' + body.id + '&user_id=eq.' + encodeURIComponent(user), 'PATCH',
      { revoked_at: new Date().toISOString() })
    return json({ ok: true })
  } catch (e) { return handleFailure(e) }
}
