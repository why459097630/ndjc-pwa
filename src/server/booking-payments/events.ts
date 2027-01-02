import { paypalWorker } from '../paypal-deposits/events'
import { supportsDirectCharges, updateAccount } from './accounts'
import { expireUnpaidCheckout } from './payments'
import { db, env, Failure, mode, reply, scopedHeaders, serviceKey, stripe, supabaseHeaders, url, validId } from './runtime'

async function verifyStripeSignature(body: string, signature: string) {
  const secret = env('STRIPE_CONNECT_WEBHOOK_SECRET')
  if (!secret) throw new Failure(503, 'webhook_not_configured')
  const parts = signature.split(',').map(x => x.split('='))
  const t = parts.find(x => x[0] === 't')?.[1] || ''
  if (!/^\d+$/.test(t) || Math.abs(Date.now()/1000 - Number(t)) > 300) throw new Failure(400, 'invalid_signature')
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  const data = new TextEncoder().encode(t + '.' + body)
  for (const [version, hex] of parts) {
    if (version !== 'v1' || !/^[0-9a-f]{64}$/i.test(hex || '')) continue
    const bytes = Uint8Array.from(hex.match(/../g)!, x => parseInt(x,16))
    if (await crypto.subtle.verify('HMAC', key, bytes, data)) return
  }
  throw new Failure(400, 'invalid_signature')
}
export async function webhook(req: Request) {
  const body = await req.text()
  await verifyStripeSignature(body, req.headers.get('stripe-signature') || '')
  const event = JSON.parse(body)
  if (event.livemode !== (mode() === 'live')) throw new Failure(400, 'stripe_mode_mismatch')
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data?.object
    const id = session?.metadata?.ndjc_booking_id
    if (!validId(id) || session.payment_status !== 'paid') return reply({ received: true })
    if (!event.account || typeof session.payment_intent !== 'string' || !Number.isInteger(session.amount_total)) {
      throw new Failure(400, 'invalid_payment_event')
    }
    if (!Number.isInteger(event.created)) throw new Failure(400, 'invalid_payment_event')
    const payments = await db('booking_deposit_payments?booking_id=eq.' + id + '&select=stripe_mode,stripe_account_id')
    if (!payments[0] || payments[0].stripe_mode !== mode() || payments[0].stripe_account_id !== event.account) {
      throw new Failure(409, 'stripe_payment_mismatch')
    }
    await db('rpc/ndjc_deposit_apply_payment_v2', { p_booking_id: id, p_account: event.account,
      p_session: session.id, p_intent: session.payment_intent, p_amount: session.amount_total,
      p_currency: session.currency, p_paid_at: new Date(event.created * 1000).toISOString() })
  }
  if (event.type === 'checkout.session.expired' || event.type === 'payment_intent.payment_failed') {
    const object = event.data?.object
    const id = object?.metadata?.ndjc_booking_id
    if (validId(id) && typeof event.account === 'string') {
      const rows = await db('booking_deposit_payments?booking_id=eq.' + id + '&select=*')
      const p = rows[0]
      if (p && p.state === 'awaiting' && p.stripe_mode === mode() &&
          p.stripe_account_id === event.account && p.stripe_session_id) {
        if (event.type === 'checkout.session.expired' && object.id === p.stripe_session_id &&
            object.status === 'expired' && object.payment_status !== 'paid') {
          await expireUnpaidCheckout(id, p)
        } else if (event.type === 'payment_intent.payment_failed' && typeof object.id === 'string') {
          // Ignore a delayed failure if the customer has already retried successfully.
          const intent = await stripe('payment_intents/' + encodeURIComponent(object.id), undefined, event.account)
          const session = await stripe('checkout/sessions/' + encodeURIComponent(p.stripe_session_id), undefined, event.account)
          if (intent.status === 'requires_payment_method' && session.status === 'open' &&
              session.payment_status !== 'paid' && session.payment_intent === intent.id) {
            await expireUnpaidCheckout(id, p)
          }
        }
      }
    }
  }
  if (event.type === 'charge.refunded') {
    const charge = event.data?.object
    if (event.account && typeof charge?.payment_intent === 'string' && Number.isSafeInteger(charge.amount_refunded)) {
      const payments = await db('booking_deposit_payments?stripe_account_id=eq.' + encodeURIComponent(event.account) +
        '&stripe_payment_intent_id=eq.' + encodeURIComponent(charge.payment_intent) + '&select=stripe_mode')
      if (!payments.some((p: any) => p.stripe_mode === mode())) return reply({ received: true })
      await db('rpc/ndjc_deposit_sync_refund', { p_account: event.account,
        p_intent: charge.payment_intent, p_amount: charge.amount_refunded })
    }
  }
  if (event.type === 'account.updated') {
    const account = event.data?.object
    if (typeof account?.id === 'string') {
      const rows = await db('store_payment_accounts?stripe_account_id=eq.' + encodeURIComponent(account.id) +
        '&stripe_mode=eq.' + mode() + '&select=*')
      if (rows[0]) {
        await updateAccount(rows[0].store_id, account.id, {
          charges_enabled: supportsDirectCharges(account) && account.charges_enabled === true, payouts_enabled: account.payouts_enabled === true,
          details_submitted: account.details_submitted === true, updated_at: new Date().toISOString()
        })
      }
    }
  }
  return reply({ received: true })
}
async function processRefund(p: any) {
  if (p.stripe_mode !== mode() || !p.stripe_payment_intent_id) return
  try {
    const refund = p.stripe_refund_id
      ? await stripe('refunds/' + encodeURIComponent(p.stripe_refund_id), undefined, p.stripe_account_id)
      : await stripe('refunds', new URLSearchParams({
          payment_intent: p.stripe_payment_intent_id,
          amount: String(p.amount_minor - p.refunded_minor),
          'metadata[ndjc_booking_id]': p.booking_id
        }), p.stripe_account_id, 'ndjc-refund-' + p.booking_id + '-' + p.refund_generation + '-' + p.refunded_minor)
    const result = refund.status === 'succeeded' ? 'succeeded'
      : ['failed','canceled'].includes(refund.status) ? 'failed' : 'pending'
    await db('rpc/ndjc_deposit_refund_result', { p_id: p.booking_id, p_refund: refund.id, p_result: result })
  } catch {
    await db('rpc/ndjc_deposit_refund_result', { p_id: p.booking_id,
      p_refund: p.stripe_refund_id || null, p_result: 'transport_error' })
  }
}
async function sendBookingNotification(p: any) {
  const res = await fetch(url() + '/functions/v1/send_push', {
    method: 'POST', headers: { ...supabaseHeaders(serviceKey()), ...scopedHeaders(p.store_id, p.client_id) },
    body: JSON.stringify({ type: 'appointment_created', push_type: 'appointment_created',
      audience: 'appointment_merchant', target_audience: 'appointment_merchant',
      store_id: p.store_id, appointment_id: p.booking_id, open_as: 'merchant',
      target_client_id: p.client_id, scope_client_id: p.client_id, actor: 'public',
      title: 'New booking request', body: 'A booking deposit has been paid.',
      data: { store_id: p.store_id, appointment_id: p.booking_id, open_as: 'merchant' } })
  })
  if (!res.ok) throw new Failure(502, 'notification_failed')
  await db('rpc/ndjc_finish_deposit_notification', { p_id: p.booking_id })
}
export async function worker(req: Request) {
  const token = req.headers.get('x-ndjc-worker-token') || ''
  if (!token || await db('rpc/ndjc_verify_deposit_worker', { p_token: token }) !== true) {
    throw new Failure(403, 'worker_access_denied')
  }
  await paypalWorker(sendBookingNotification)
  if (!/^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY'))) return reply({ processed: true })
  const expired = await db('rpc/ndjc_claim_expired_deposit_holds_v2', { p_mode: mode() })
  for (let i = 0; i < expired.length; i += 5) {
    await Promise.allSettled(expired.slice(i, i + 5).map((p: any) => expireUnpaidCheckout(p.booking_id, p)))
  }
  const refunds = await db('rpc/ndjc_claim_deposit_refunds_v2', { p_mode: mode() })
  const notifications = await db('rpc/ndjc_claim_deposit_notifications_v2', { p_mode: mode() })
  // Bound concurrency to keep the scheduled invocation within the Edge runtime limits.
  for (const [rows, run] of [[refunds, processRefund], [notifications, sendBookingNotification]] as const) {
    for (let i = 0; i < rows.length; i += 5) {
      await Promise.allSettled(rows.slice(i, i + 5).map(run))
    }
  }
  return reply({ processed: true })
}
