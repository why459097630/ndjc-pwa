import { db, Failure, pwaOrigin, scopedHeaders, serviceKey, supabaseHeaders, url, validId } from '../booking-payments/runtime'
import { readyAccount } from './accounts'
import { approvalUrl, money, paypal } from './client'

function paypalId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z0-9]{8,40}$/.test(value)
}
async function attachOrder(p: any, order: string) {
  const r = await fetch(url() + '/rest/v1/booking_deposit_payments?booking_id=eq.' + p.booking_id +
    '&payment_provider=eq.paypal_sandbox&state=eq.awaiting&paypal_order_id=is.null', {
    method: 'PATCH', headers: { ...supabaseHeaders(serviceKey()), Prefer: 'return=representation' },
    body: JSON.stringify({ paypal_order_id: order, updated_at: new Date().toISOString() })
  })
  if (!r.ok) throw new Failure(409, 'payment_update_failed')
  const rows = await r.json()
  if (!rows.length) {
    const current = await db('booking_deposit_payments?booking_id=eq.' + p.booking_id + '&select=paypal_order_id,state')
    if (current[0]?.paypal_order_id !== order || current[0]?.state !== 'awaiting') throw new Failure(409, 'reservation_expired')
  }
}
function checkedUnit(p: any, order: any) {
  const units = order?.purchase_units
  const unit = Array.isArray(units) && units.length === 1 ? units[0] : null
  if (!unit || order.id !== p.paypal_order_id || unit.custom_id !== p.booking_id ||
      unit.payee?.merchant_id !== p.paypal_merchant_id || unit.amount?.currency_code !== p.currency.toUpperCase() ||
      unit.amount?.value !== money(p.amount_minor, p.currency)) throw new Failure(409, 'paypal_payment_mismatch')
  return unit
}
export async function reconcilePaypal(p: any, capture = false): Promise<string> {
  if (p.payment_provider !== 'paypal_sandbox' || !paypalId(p.paypal_order_id)) {
    if (p.state !== 'awaiting') return p.state
    throw new Failure(409, 'paypal_order_not_ready')
  }
  let order = await paypal('/v2/checkout/orders/' + p.paypal_order_id, undefined, undefined, p.paypal_merchant_id)
  let unit = checkedUnit(p, order)
  if (capture && order.status === 'APPROVED' && p.state === 'awaiting' && Date.parse(p.expires_at) > Date.now()) {
    await paypal('/v2/checkout/orders/' + p.paypal_order_id + '/capture', {},
      'capture-' + p.booking_id, p.paypal_merchant_id)
    order = await paypal('/v2/checkout/orders/' + p.paypal_order_id, undefined, undefined, p.paypal_merchant_id)
    unit = checkedUnit(p, order)
  }
  const captures = unit.payments?.captures
  const completed = Array.isArray(captures) ? captures.filter((c: any) => c.status === 'COMPLETED') : []
  if (!completed.length) return p.state
  if (completed.length !== 1) throw new Failure(409, 'paypal_payment_mismatch')
  const c = completed[0]
  if (!paypalId(c.id) || c.amount?.currency_code !== p.currency.toUpperCase() ||
      c.amount?.value !== money(p.amount_minor, p.currency) || !Number.isFinite(Date.parse(c.create_time)))
    throw new Failure(409, 'paypal_payment_mismatch')
  return await db('rpc/ndjc_paypal_apply_payment', { p_booking_id: p.booking_id, p_account: p.paypal_merchant_id,
    p_session: order.id, p_intent: c.id, p_amount: p.amount_minor, p_currency: p.currency, p_paid_at: c.create_time })
}
export async function expirePaypal(p: any) {
  if (p.state !== 'awaiting') return p.state
  if (p.paypal_order_id) {
    const state = await reconcilePaypal(p)
    if (state !== 'awaiting') return state
  }
  // No order is ever captured by the client. A concurrent capture is reconciled and refunded if late.
  return await db('rpc/ndjc_deposit_cancel_unpaid', { p_booking_id: p.booking_id })
}
export async function paypalCheckout(input: any, store: string, client: string) {
  if (!validId(input.requestId) || !validId(input.dishId) || (input.employeeId && !validId(input.employeeId)) ||
      !Number.isSafeInteger(input.expectedAmountMinor) || !['usd','eur','gbp','jpy','cad','aud'].includes(input.expectedCurrency) ||
      !Number.isInteger(input.expectedNoticeHours) || input.expectedNoticeHours < 0 || input.expectedNoticeHours > 168)
    throw new Failure(400, 'invalid_booking')
  const a = await readyAccount(store, true)
  if (!a) throw new Failure(409, 'account_not_ready')
  const field = (key: string, max: number) => typeof input[key] === 'string' ? input[key].trim().slice(0,max) : ''
  const dishes = await db('dishes?id=eq.' + input.dishId + '&store_id=eq.' + encodeURIComponent(store) + '&select=id,name')
  if (!dishes.length) throw new Failure(404, 'service_not_found')
  const payload = { store_id: store, client_id: client, customer_name: field('customerName',200),
    customer_contact: field('customerContact',300), service_title: dishes[0].name, preferred_date: field('date',10),
    preferred_time: field('time',5), note: field('note',2000), source_dish_id: input.dishId,
    employee_id: input.employeeId || null, deposit_expected_minor: input.expectedAmountMinor,
    deposit_expected_currency: input.expectedCurrency, deposit_expected_notice_hours: input.expectedNoticeHours }
  const p = await db('rpc/ndjc_paypal_sandbox_reserve', { p_request_id: input.requestId, p_payload: payload, p_mode: 'test' },
    serviceKey(), scopedHeaders(store, client))
  if (p.paypal_merchant_id !== a.merchant_id) throw new Failure(409, 'account_changed')
  if (p.state === 'paid') return { state: 'paid', bookingId: p.booking_id }
  if (p.state !== 'awaiting' || Date.parse(p.expires_at) <= Date.now()) throw new Failure(409, 'reservation_expired')
  const base = pwaOrigin() + '/pwa/' + encodeURIComponent(store)
  const order = p.paypal_order_id
    ? await paypal('/v2/checkout/orders/' + p.paypal_order_id, undefined, undefined, p.paypal_merchant_id)
    : await paypal('/v2/checkout/orders', { intent: 'CAPTURE',
      purchase_units: [{ custom_id: p.booking_id, invoice_id: 'ndjc-' + p.booking_id,
        payee: { merchant_id: p.paypal_merchant_id }, amount: { currency_code: p.currency.toUpperCase(),
          value: money(p.amount_minor, p.currency) } }],
      payment_source: { paypal: { experience_context: { shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW',
        return_url: base + '?ndjc_checkout=success&booking_id=' + p.booking_id,
        cancel_url: base + '?ndjc_checkout=cancel&booking_id=' + p.booking_id } } }
    }, 'order-' + p.booking_id, p.paypal_merchant_id)
  if (!paypalId(order.id)) throw new Failure(502, 'checkout_unavailable')
  if (!p.paypal_order_id) await attachOrder(p, order.id)
  checkedUnit({ ...p, paypal_order_id: order.id }, order)
  return { state: 'awaiting', bookingId: p.booking_id, url: approvalUrl(order.links) }
}
export async function paypalOwnedAction(input: any, store: string, client: string) {
  if (!validId(input.bookingId)) throw new Failure(400, 'invalid_booking')
  const bookings = await db('appointment_requests?id=eq.' + input.bookingId + '&store_id=eq.' +
    encodeURIComponent(store) + '&client_id=eq.' + encodeURIComponent(client) + '&select=id,status')
  if (!bookings.length) throw new Failure(404, 'booking_not_found')
  const rows = await db('booking_deposit_payments?booking_id=eq.' + input.bookingId + '&payment_provider=eq.paypal_sandbox&select=*')
  const p = rows[0]
  if (!p) throw new Failure(404, 'payment_not_found')
  if (input.action === 'cancel_checkout') return { state: await expirePaypal(p) }
  if (input.action === 'payment_status') {
    const state = p.state === 'awaiting' && p.paypal_order_id ? await reconcilePaypal(p, true) : p.state
    return { bookingStatus: bookings[0].status, payment: { state, amount_minor: p.amount_minor, currency: p.currency } }
  }
  if (p.state !== 'awaiting') return { state: p.state }
  if (Date.parse(p.expires_at) <= Date.now()) return { state: await expirePaypal(p) }
  if (!paypalId(p.paypal_order_id)) throw new Failure(409, 'paypal_order_not_ready')
  const order = await paypal('/v2/checkout/orders/' + p.paypal_order_id, undefined, undefined, p.paypal_merchant_id)
  checkedUnit(p, order)
  if (order.status === 'APPROVED' || order.status === 'COMPLETED') return { state: await reconcilePaypal(p, true) }
  return { state: 'awaiting', url: approvalUrl(order.links) }
}
