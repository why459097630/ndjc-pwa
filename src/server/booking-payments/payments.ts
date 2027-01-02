import { paypalCheckout, paypalOwnedAction } from '../paypal-deposits/checkout'
import { readyAccount } from '../paypal-deposits/accounts'
import { accountRow, accountReady, updateAccount } from './accounts'
import { anonKey, db, env, Failure, mode, pwaOrigin, scopedHeaders, serviceKey, stripe, url, validId, supabaseHeaders, assertStoreMode } from './runtime'

async function requireGuest(req: Request, store: string) {
  const client = (req.headers.get('x-ndjc-client-id') || '').trim()
  const authorization = req.headers.get('authorization') || ''
  if (!client || !/^Bearer [^ ]+$/.test(authorization)) throw new Failure(401, 'guest_session_required')
  const response = await fetch(url() + '/auth/v1/user', {
    headers: { apikey: anonKey(), Authorization: authorization }
  })
  if (!response.ok) throw new Failure(401, 'guest_session_required')
  const user = await response.json()
  if (!user.is_anonymous || user.id !== client ||
      await db('rpc/can_chat_public_store', { p_store_id: store, p_client_id: client },
        authorization.slice(7), scopedHeaders(store, client)) !== true) {
    throw new Failure(403, 'customer_access_denied')
  }
  return client
}
async function patchPayment(id: string, patch: Record<string,unknown>) {
  const res = await fetch(url() + '/rest/v1/booking_deposit_payments?booking_id=eq.' + encodeURIComponent(id), {
    method: 'PATCH', headers: { ...supabaseHeaders(serviceKey()), Prefer: 'return=representation' }, body: JSON.stringify(patch)
  })
  if (!res.ok) throw new Failure(409, 'payment_update_failed')
}
// Release a hold only after Stripe confirms the session can no longer be paid.
export async function expireUnpaidCheckout(id: string, p: any): Promise<string> {
  if (p.state !== 'awaiting') return p.state
  if (!p.stripe_session_id || p.stripe_mode !== mode()) throw new Failure(409, 'session_not_ready')
  const path = 'checkout/sessions/' + encodeURIComponent(p.stripe_session_id)
  let session = await stripe(path, undefined, p.stripe_account_id)
  if (session.payment_status === 'paid' || session.status === 'complete') return 'awaiting'
  if (session.status === 'open') {
    try {
      session = await stripe(path + '/expire', new URLSearchParams(), p.stripe_account_id, 'ndjc-booking-' + id + '-expire')
    } catch (error) {
      // A payment can complete between the read and the expiration request.
      session = await stripe(path, undefined, p.stripe_account_id)
      if (session.payment_status === 'paid' || session.status === 'complete') return 'awaiting'
      if (session.status !== 'expired') throw error
    }
  }
  if (session.status !== 'expired' || session.payment_status === 'paid') return 'awaiting'
  return await db('rpc/ndjc_deposit_cancel_unpaid', { p_booking_id: id })
}
export async function stripeGuestAction(req: Request, input: any, store: string) {
  const client = await requireGuest(req, store)
  if (input.action === 'quote') {
    if (!validId(input.dishId)) throw new Failure(400, 'invalid_dish')
    const quote = await db('rpc/ndjc_booking_deposit_quote', { p_store_id: store, p_dish_id: input.dishId },
      anonKey(), scopedHeaders(store, client))
    if (!quote.required || !quote.available || quote.amount_minor == null) return quote
    const row = await accountRow(store)
    if (!row || !env('STRIPE_CONNECT_WEBHOOK_SECRET') || !env('NDJC_PWA_ORIGIN') ||
        !/^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY')) || row.stripe_mode !== mode()) return { ...quote, available: false }
    try { await assertStoreMode(store) } catch (error) {
      if (error instanceof Failure && error.code === 'stripe_mode_mismatch') return { ...quote, available: false }
      throw error
    }
    const current = await stripe('accounts/' + encodeURIComponent(row.stripe_account_id))
    return { ...quote, available: quote.available === true && accountReady(current) }
  }
  await assertStoreMode(store)
  if (input.action === 'cancel_checkout' || input.action === 'resume_checkout') {
    if (!validId(input.bookingId)) throw new Failure(400, 'invalid_booking')
    const bookings = await db('appointment_requests?id=eq.' + input.bookingId + '&store_id=eq.' +
      encodeURIComponent(store) + '&client_id=eq.' + encodeURIComponent(client) + '&select=id')
    if (!bookings.length) throw new Failure(404, 'booking_not_found')
    const payments = await db('booking_deposit_payments?booking_id=eq.' + input.bookingId + '&select=*')
    const p = payments[0]
    if (!p) throw new Failure(404, 'payment_not_found')
    if (input.action === 'cancel_checkout') return { state: await expireUnpaidCheckout(input.bookingId, p) }
    if (p.state !== 'awaiting') return { state: p.state }
    if (Date.parse(p.expires_at) <= Date.now()) return { state: await expireUnpaidCheckout(input.bookingId, p) }
    if (!p.stripe_session_id || p.stripe_mode !== mode()) throw new Failure(409, 'session_not_ready')
    const session = await stripe('checkout/sessions/' + encodeURIComponent(p.stripe_session_id), undefined, p.stripe_account_id)
    if (session.status === 'open' && session.payment_status !== 'paid' && session.url) {
      return { state: 'awaiting', url: session.url }
    }
    if (session.status === 'expired') return { state: await expireUnpaidCheckout(input.bookingId, p) }
    return { state: 'awaiting' }
  }
  if (input.action === 'payment_status') {
    if (!validId(input.bookingId)) throw new Failure(400, 'invalid_booking')
    const bookings = await db('appointment_requests?id=eq.' + input.bookingId + '&store_id=eq.' +
      encodeURIComponent(store) + '&client_id=eq.' + encodeURIComponent(client) + '&select=id,status')
    if (!bookings.length) throw new Failure(404, 'booking_not_found')
    const rows = await db('booking_deposit_payments?booking_id=eq.' + input.bookingId + '&store_id=eq.' +
      encodeURIComponent(store) + '&select=state,amount_minor,currency')
    return { bookingStatus: bookings[0].status, payment: rows[0] || null }
  }
  if (input.action !== 'checkout' || !validId(input.requestId) || !validId(input.dishId) ||
      (input.employeeId && !validId(input.employeeId))) throw new Failure(400, 'invalid_booking')
  const m = mode()
  if (!env('STRIPE_CONNECT_WEBHOOK_SECRET') || !Number.isSafeInteger(input.expectedAmountMinor) ||
      !['usd','eur','gbp','jpy','cad','aud'].includes(input.expectedCurrency)) throw new Failure(503, 'payments_not_ready')
  if (!Number.isInteger(input.expectedNoticeHours) || input.expectedNoticeHours < 0 || input.expectedNoticeHours > 168)
    throw new Failure(409, 'deposit_quote_changed')
  const base = pwaOrigin() + '/pwa/' + encodeURIComponent(store)
  const account = await accountRow(store)
  if (!account || account.stripe_mode !== m) throw new Failure(409, 'account_not_ready')
  const current = await stripe('accounts/' + encodeURIComponent(account.stripe_account_id))
  if (!accountReady(current)) throw new Failure(409, 'account_not_ready')
  if (!account.charges_enabled || !account.payouts_enabled || !account.details_submitted) {
    await updateAccount(store, account.stripe_account_id, { charges_enabled: true, payouts_enabled: true,
      details_submitted: true, updated_at: new Date().toISOString() })
  }
  const field = (key: string, max: number) => typeof input[key] === 'string' ? input[key].trim().slice(0,max) : ''
  const dishRows = await db('dishes?id=eq.' + input.dishId + '&store_id=eq.' + encodeURIComponent(store) + '&select=id,name')
  if (!dishRows.length) throw new Failure(404, 'service_not_found')
  const payload = { store_id: store, client_id: client, customer_name: field('customerName',200),
    customer_contact: field('customerContact',300), service_title: dishRows[0].name,
    preferred_date: field('date',10), preferred_time: field('time',5), note: field('note',2000),
    source_dish_id: input.dishId, employee_id: input.employeeId || null,
    deposit_expected_minor: input.expectedAmountMinor, deposit_expected_currency: input.expectedCurrency,
    deposit_expected_notice_hours: input.expectedNoticeHours }
  const p = await db('rpc/ndjc_deposit_reserve', { p_request_id: input.requestId, p_payload: payload, p_mode: m },
    serviceKey(), scopedHeaders(store, client))
  if (p.stripe_account_id !== account.stripe_account_id) throw new Failure(409, 'account_changed')
  if (p.state === 'paid') return { state: 'paid', bookingId: input.requestId }
  if (p.state !== 'awaiting' || Date.parse(p.expires_at) <= Date.now()) throw new Failure(409, 'reservation_expired')
  const fields = new URLSearchParams({
    mode: 'payment', 'payment_method_types[0]': 'card',
    'line_items[0][price_data][currency]': p.currency,
    'line_items[0][price_data][unit_amount]': String(p.amount_minor),
    'line_items[0][price_data][product_data][name]': 'Booking deposit',
    'line_items[0][quantity]': '1',
    'metadata[ndjc_booking_id]': input.requestId,
    'payment_intent_data[metadata][ndjc_booking_id]': input.requestId,
    expires_at: String(Math.floor(Date.parse(p.stripe_expires_at || p.expires_at) / 1000) - (p.stripe_expires_at ? 0 : 60)),
    success_url: base + '?ndjc_checkout=success&booking_id=' + input.requestId,
    cancel_url: base + '?ndjc_checkout=cancel&booking_id=' + input.requestId
  })
  const session = await stripe('checkout/sessions', fields, p.stripe_account_id, 'ndjc-booking-' + input.requestId + '-checkout')
  if (!session.url || !session.id) throw new Failure(502, 'checkout_unavailable')
  await patchPayment(input.requestId, { stripe_session_id: session.id, updated_at: new Date().toISOString() })
  return { state: 'awaiting', bookingId: input.requestId, url: session.url }
}

export async function guestAction(req: Request, input: any, store: string) {
  const client = await requireGuest(req, store)
  if (input.action === 'quote') {
    if (!validId(input.dishId)) throw new Failure(400, 'invalid_dish')
    const quote = await db('rpc/ndjc_booking_deposit_quote', { p_store_id: store, p_dish_id: input.dishId },
      anonKey(), scopedHeaders(store, client))
    if (!quote.required || !quote.available || quote.amount_minor == null) return quote
    return { ...quote, available: Boolean(await readyAccount(store)) }
  }
  if (input.action === 'checkout') return await paypalCheckout(input, store, client)
  if (validId(input.bookingId)) {
    const rows = await db('booking_deposit_payments?booking_id=eq.' + input.bookingId +
      '&store_id=eq.' + encodeURIComponent(store) + '&select=payment_provider')
    if (rows[0]?.payment_provider === 'paypal_sandbox') return await paypalOwnedAction(input, store, client)
  }
  return await stripeGuestAction(req, input, store)
}
