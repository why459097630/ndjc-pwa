const test = require('node:test')
const assert = require('node:assert/strict')
const { createHmac } = require('node:crypto')
const { createPaymentHarness, json } = require('../fixtures/vercelBookingPaymentsHarness.cjs')
const booking = '11111111-1111-1111-1111-111111111111'
function signed(event, secret = 'whsec_fixture') {
  const body = JSON.stringify(event), timestamp = String(Math.floor(Date.now() / 1000))
  const signature = createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex')
  return new Request('https://pwa.example/api/booking-payments/webhook', { method: 'POST',
    headers: { 'stripe-signature': 't=' + timestamp + ',v1=' + signature }, body })
}
const event = { livemode: false, type: 'checkout.session.completed', account: 'acct_fixture',
  created: Math.floor(Date.now() / 1000), data: { object: { id: 'cs_fixture', payment_status: 'paid',
    payment_intent: 'pi_fixture', amount_total: 1000, currency: 'usd', metadata: { ndjc_booking_id: booking } } } }
test('signed payment events call the idempotent database RPC', async () => {
  const calls = []
  const { load } = createPaymentHarness(async (url, options) => {
    calls.push([url, options])
    if (url.includes('/booking_deposit_payments?')) return json([{ stripe_mode: 'test', stripe_account_id: 'acct_fixture' }])
    if (url.endsWith('/rpc/ndjc_deposit_apply_payment_v2')) return json('paid')
    throw Error(url)
  })
  const handle = load('event-handler').handlePaymentEvent
  assert.equal((await handle(signed(event), 'webhook')).status, 200)
  assert.equal((await handle(signed(event), 'webhook')).status, 200)
  assert.equal(calls.length, 4)
  assert.equal(JSON.parse(calls[1][1].body).p_booking_id, booking)
})
test('a signed event cannot update a booking in the other Stripe mode', async () => {
  const calls = []
  const { load } = createPaymentHarness(async url => {
    calls.push(url)
    return json([{ stripe_mode: 'live', stripe_account_id: 'acct_fixture' }])
  })
  const handle = load('event-handler').handlePaymentEvent
  assert.equal((await handle(signed(event), 'webhook')).status, 409)
  assert.equal(calls.length, 1)
})
test('invalid signatures and live events cannot modify test data', async () => {
  let calls = 0
  const { load } = createPaymentHarness(async () => { calls++; return json(true) })
  const handle = load('event-handler').handlePaymentEvent
  assert.equal((await handle(signed(event, 'wrong'), 'webhook')).status, 400)
  assert.equal((await handle(signed({ ...event, livemode: true }), 'webhook')).status, 400)
  assert.equal(calls, 0)
})
test('worker rejects unauthorized requests and refunds on the original connected account', async () => {
  const calls = []
  const { load } = createPaymentHarness(async (url, options = {}) => {
    calls.push([url, options])
    if (url.endsWith('/rpc/ndjc_verify_deposit_worker')) return json(JSON.parse(options.body).p_token === 'allowed')
    if (url.endsWith('/rpc/ndjc_claim_expired_deposit_holds_v2') || url.endsWith('/rpc/ndjc_claim_deposit_notifications_v2')) return json([])
    if (url.endsWith('/rpc/ndjc_claim_deposit_refunds_v2')) return json([{ booking_id: booking, stripe_mode: 'test',
      stripe_account_id: 'acct_original', stripe_payment_intent_id: 'pi_fixture', amount_minor: 1000,
      refunded_minor: 250, refund_generation: 1 }])
    if (url === 'https://api.stripe.com/v1/refunds') return json({ id: 're_fixture', status: 'succeeded' })
    if (url.endsWith('/rpc/ndjc_deposit_refund_result')) return json(null)
    throw Error(url)
  })
  const handle = load('event-handler').handlePaymentEvent
  const req = token => new Request('https://pwa.example/api/booking-payments/worker', {
    method: 'POST', headers: { 'x-ndjc-worker-token': token }
  })
  assert.equal((await handle(req('wrong'), 'worker')).status, 403)
  assert.equal((await handle(req('allowed'), 'worker')).status, 200)
  const refund = calls.find(([url]) => url === 'https://api.stripe.com/v1/refunds')[1]
  assert.equal(refund.headers['Stripe-Account'], 'acct_original')
  assert.equal(refund.body.get('amount'), '750')
  assert.ok(refund.headers['Idempotency-Key'])
})
