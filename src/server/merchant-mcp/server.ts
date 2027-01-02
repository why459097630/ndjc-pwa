import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { Failure } from '../booking-payments/runtime'
import { bookingOperations } from './booking-operations'
import { catalogOperations } from './catalog-operations'
import { communicationOperations } from './communication-operations'
import { execute, prepare, rpc, uuid, type Context } from './operations'
import { challenge } from './oauth'
import { authorizeStore, merchantToken, origin, storesFor } from './security'
import { readRecords, recordInput } from './records'

export const operations = { ...bookingOperations, ...catalogOperations, ...communicationOperations }
const result = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] })
const authMeta = { securitySchemes: [{ type: 'oauth2', scopes: ['merchant'] }] }
async function safe(fn: () => Promise<unknown>) {
  try { return result(await fn()) }
  catch (e) {
    return { ...result({ error: e instanceof Failure ? e.code : 'operation_failed',
      instruction: 'Refresh the affected record before retrying any write.' }), isError: true }
  }
}
export function makeServer(ctx: Context) {
  const server = new McpServer({ name: 'NDJC merchant', version: '1.0.0' })
  server.registerTool('list_stores', { description: 'List stores belonging to the signed-in merchant.',
    _meta: authMeta, annotations: { readOnlyHint: true } }, async () => safe(() => storesFor(ctx.token)))
  server.registerTool('read_records', { description: 'Read merchant records. Use pagination and record versions before editing. Messages require a conversation ID.',
    inputSchema: recordInput.shape, _meta: authMeta, annotations: { readOnlyHint: true } },
    async input => safe(() => readRecords(ctx, recordInput.parse(input))))
  server.registerTool('booking_reschedule_slots', {
    description: 'Check available dates and times for an existing booking, optionally for a different employee. Requires write access.',
    inputSchema: { storeId: z.string(), bookingId: uuid, employeeId: uuid.optional() },
    _meta: authMeta, annotations: { readOnlyHint: true }
  }, async input => safe(async () => {
    await authorizeStore(ctx.token, input.storeId, true)
    return rpc(ctx, 'ndjc_reschedule_slots', { p_store_id: input.storeId, p_booking_id: input.bookingId,
      ...(input.employeeId ? { p_employee_id: input.employeeId } : {}) })
  }))
  for (const [name, op] of Object.entries(operations)) {
    server.registerTool('prepare_' + name, {
      description: 'Prepare ' + name + '. Show the exact target and changes to the merchant, then ask for explicit confirmation. This does not apply the change.',
      inputSchema: { storeId: z.string(), arguments: op.schema },
      _meta: authMeta,
      annotations: { readOnlyHint: false, destructiveHint: false }
    }, async input => safe(() => prepare(ctx, input.storeId, name, input.arguments, operations)))
  }
  server.registerTool('confirm_change', {
    description: 'Apply a prepared change once. Call only after the merchant explicitly confirms the exact target and arguments in the conversation.',
    inputSchema: { actionId: z.string().uuid() }, _meta: authMeta,
    annotations: { destructiveHint: true, idempotentHint: false }
  }, async input => safe(() => execute(ctx, input.actionId, operations)))
  return server
}
export async function handleMcp(req: Request) {
  try {
    const requestOrigin = req.headers.get('origin')
    const allowed = [origin(), ...(process.env.NDJC_MCP_ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean)]
    if (requestOrigin && !allowed.includes(requestOrigin)) return new Response('Forbidden', { status: 403 })
    if (req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
    const ctx = await merchantToken(req)
    const length = Number(req.headers.get('content-length') || 0)
    if (length > 131072 || (await req.clone().text()).length > 131072) return new Response('Request too large', { status: 413 })
    const server = makeServer(ctx)
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    await server.connect(transport)
    try { return await transport.handleRequest(req) } finally { await server.close() }
  } catch (e) {
    const status = e instanceof Failure ? e.status : 500
    const headers: Record<string,string> = { 'Cache-Control': 'no-store' }
    if (status === 401) { try { headers['WWW-Authenticate'] = challenge() } catch {} }
    return Response.json({ error: e instanceof Failure ? e.code : 'server_error' }, { status, headers })
  }
}
