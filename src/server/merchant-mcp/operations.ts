import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { Failure } from '../booking-payments/runtime'
import { authorizeStore, openSealed, seal, table, userRequest } from './security'

export type Context = { user: string; token: string; grant: string }
export type Operation = {
  schema: z.ZodType<any>
  run: (ctx: Context, store: string, args: any) => Promise<unknown>
}
export const uuid = z.string().uuid()
export const version = z.string().datetime({ offset: true })
export const text = (max: number) => z.string().trim().min(1).max(max)
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => {
  const d = new Date(v + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v
})
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const eq = (v: string) => 'eq.' + encodeURIComponent(v)
export const scoped = (store: string) => 'store_id=' + eq(store)
export const rpc = (ctx: Context, name: string, body: unknown) =>
  userRequest(ctx.token, 'rpc/' + name, 'POST', body)
export async function patch(ctx: Context, tableName: string, store: string, id: string, expected: string, body: unknown) {
  const rows = await userRequest(ctx.token, tableName + '?' + scoped(store) +
    '&id=' + eq(id) + '&updated_at=' + eq(expected), 'PATCH', body)
  if (!Array.isArray(rows) || !rows.length) throw new Failure(409, 'record_changed')
  return rows
}
export async function one(ctx: Context, tableName: string, store: string, id: string) {
  const rows = await userRequest(ctx.token, tableName + '?' + scoped(store) + '&id=' + eq(id) + '&select=*&limit=1')
  if (!Array.isArray(rows) || !rows.length) throw new Failure(404, 'record_not_found')
  return rows[0] as Record<string, any>
}
export function parseOperation(name: string, args: unknown, ops: Record<string, Operation>) {
  if (!Object.prototype.hasOwnProperty.call(ops, name)) throw new Failure(400, 'unknown_operation')
  const parsed = ops[name].schema.safeParse(args)
  if (!parsed.success) throw new Failure(400, 'invalid_arguments')
  return parsed.data
}
export async function prepare(ctx: Context, store: string, name: string, args: unknown, ops: Record<string, Operation>) {
  await authorizeStore(ctx.token, store, true)
  const data = parseOperation(name, args, ops)
  const rows = await table('actions', '', 'POST', { grant_id: ctx.grant, user_id: ctx.user,
    store_id: store, operation: name, arguments_cipher: seal(data),
    expires_at: new Date(Date.now() + 300000).toISOString() })
  return { action_id: rows[0].id, operation: name, store_id: store, arguments: data,
    expires_in_seconds: 300, instruction: 'Show this exact change to the merchant. Execute only after the merchant explicitly confirms.' }
}
export async function execute(ctx: Context, id: string, ops: Record<string, Operation>) {
  if (!uuid.safeParse(id).success) throw new Failure(400, 'invalid_action_id')
  const rows = await table('actions', 'id=eq.' + id + '&user_id=eq.' + ctx.user + '&grant_id=eq.' + ctx.grant + '&select=*')
  const action = rows[0]
  if (!action || action.state !== 'pending' || Date.parse(action.expires_at) <= Date.now())
    throw new Failure(409, 'action_expired_or_used')
  await authorizeStore(ctx.token, action.store_id, true)
  const args = parseOperation(action.operation, openSealed(action.arguments_cipher), ops)
  const claimed = await table('actions', 'id=eq.' + id + '&state=eq.pending', 'PATCH', { state: 'running' })
  if (!claimed.length) throw new Failure(409, 'action_already_used')
  try {
    const result = await ops[action.operation].run(ctx, action.store_id, args)
    await table('actions', 'id=eq.' + id, 'PATCH', { state: 'done' })
    return { result }
  } catch (e) {
    await table('actions', 'id=eq.' + id, 'PATCH', { state: 'failed' }).catch(() => {})
    throw e
  }
}
export const newId = () => randomUUID()
