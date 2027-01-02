import { db, Failure, reply, validId } from '../booking-payments/runtime'
import { configured, money, paypal, verifyWebhook } from './client'
import { expirePaypal, reconcilePaypal } from './checkout'

function id(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z0-9]{8,40}$/.test(value)
}
function minor(value: unknown, currency: string) {
  if (typeof value !== 'string' || !(currency === 'jpy' ? /^\d+$/ : /^\d+\.\d{2}$/).test(value))
    throw new Failure(409, 'paypal_amount_mismatch')
  const result = Math.round(Number(value) * (currency === 'jpy' ? 1 : 100))
  if (!Number.isSafeInteger(result) || result <= 0) throw new Failure(409, 'paypal_amount_mismatch')
  return result
}
async function syncRefund(p: any, refund: any) {
  if (!id(refund.id) || refund.status !== 'COMPLETED' || refund.amount?.currency_code !== p.currency.toUpperCase())
    throw new Failure(409, 'paypal_refund_mismatch')
  const amount = minor(refund.amount.value, p.currency)
  const up = refund.links?.find((l: any) => l.rel === 'up')?.href
  if (typeof up !== 'string' || new URL(up).pathname !== '/v2/payments/captures/' + p.paypal_capture_id)
    throw new Failure(409, 'paypal_refund_mismatch')
  await db('rpc/ndjc_paypal_sync_refund', { p_booking: p.booking_id, p_capture: p.paypal_capture_id,
    p_refund: refund.id, p_amount: amount })
}
async function processRefund(p: any) {
  if (!id(p.paypal_capture_id)) return
  try {
    const refund = p.paypal_refund_id
      ? await paypal('/v2/payments/refunds/' + p.paypal_refund_id, undefined, undefined, p.paypal_merchant_id)
      : await paypal('/v2/payments/captures/' + p.paypal_capture_id + '/refund', {
          amount: { currency_code: p.currency.toUpperCase(), value: money(p.amount_minor - p.refunded_minor, p.currency) }
        }, 'refund-' + p.booking_id + '-' + p.refund_generation + '-' + p.refunded_minor, p.paypal_merchant_id)
    if (refund.status === 'COMPLETED') await syncRefund(p, refund)
    else await db('rpc/ndjc_paypal_refund_result', { p_id: p.booking_id, p_refund: refund.id,
      p_result: ['FAILED','CANCELLED'].includes(refund.status) ? 'failed' : 'pending' })
  } catch {
    await db('rpc/ndjc_paypal_refund_result', { p_id: p.booking_id, p_refund: p.paypal_refund_id || null,
      p_result: 'transport_error' })
  }
}
export async function paypalWorker(sendNotification: (p: any) => Promise<void>) {
  if (!configured()) return
  const groups = [
    [await db('rpc/ndjc_paypal_claim_expired', {}), expirePaypal],
    [await db('rpc/ndjc_paypal_claim_work', {}), processRefund],
    [await db('rpc/ndjc_paypal_claim_notifications', {}), sendNotification]
  ] as const
  for (const [rows, run] of groups) {
    for (let i = 0; i < rows.length; i += 5) await Promise.allSettled(rows.slice(i, i+5).map(run))
  }
}
export async function paypalWebhook(req: Request) {
  const body = await req.text()
  if (body.length > 1000000) throw new Failure(413, 'event_too_large')
  let event: any
  try { event = JSON.parse(body) } catch { throw new Failure(400, 'invalid_event') }
  await verifyWebhook(req, event)
  const resource = event.resource
  if (['PAYMENT.CAPTURE.COMPLETED','PAYMENT.CAPTURE.REFUNDED'].includes(event.event_type)) {
    const order = resource?.supplementary_data?.related_ids?.order_id
    let capture = event.event_type === 'PAYMENT.CAPTURE.COMPLETED' ? resource?.id
      : resource?.supplementary_data?.related_ids?.capture_id
    if (!id(capture) && event.event_type === 'PAYMENT.CAPTURE.REFUNDED') {
      const up = resource?.links?.find((l: any) => l.rel === 'up')?.href
      try {
        const match = new URL(up).pathname.match(/^\/v2\/payments\/captures\/([A-Z0-9]{8,40})$/)
        capture = match?.[1]
      } catch { /* Unknown resource is ignored. */ }
    }
    let rows: any[] = []
    if (id(order)) rows = await db('booking_deposit_payments?payment_provider=eq.paypal_sandbox&paypal_order_id=eq.' + order + '&select=*')
    if (!rows.length && id(capture)) rows = await db('booking_deposit_payments?payment_provider=eq.paypal_sandbox&paypal_capture_id=eq.' + capture + '&select=*')
    const p = rows[0]
    if (p && event.event_type === 'PAYMENT.CAPTURE.COMPLETED') await reconcilePaypal(p)
    if (p && event.event_type === 'PAYMENT.CAPTURE.REFUNDED' && id(resource.id) && id(capture)) {
      const refund = await paypal('/v2/payments/refunds/' + resource.id, undefined, undefined, p.paypal_merchant_id)
      await syncRefund(p, refund)
    }
  }
  return reply({ received: true })
}
