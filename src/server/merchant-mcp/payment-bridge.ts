import { merchantAction } from '../booking-payments/accounts'
import type { Context } from './operations'
export function paymentAction(ctx: Context, store: string, action: string, fields: Record<string, unknown> = {}) {
  // Reuse the payment handler's merchant authorization and version checks.
  const req = new Request('https://internal.invalid', { method: 'POST',
    headers: { Authorization: 'Bearer ' + ctx.token } })
  return merchantAction(req, { ...fields, action }, store)
}
