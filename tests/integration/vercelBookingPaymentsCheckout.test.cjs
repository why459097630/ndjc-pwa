const test = require('node:test')
const assert = require('node:assert/strict')
const { createPaymentHarness, json } = require('../fixtures/vercelBookingPaymentsHarness.cjs')
const id = '11111111-1111-1111-1111-111111111111'
const client = '22222222-2222-2222-2222-222222222222'
const dish = '33333333-3333-3333-3333-333333333333'
function request(action, data = {}) {
  return new Request('https://pwa.example/api/booking-payments', { method: 'POST',
    headers: { authorization: 'Bearer guest.token.jwt', 'x-ndjc-client-id': client },
    body: JSON.stringify({ storeId: 'store_1', action, ...data }) })
}
function setup(changed = false) {
  const calls = []
  const fetch = async (url, options = {}) => {
    calls.push([url, options])
    if (url.endsWith('/auth/v1/user')) return json({ id: client, is_anonymous: true })
    if (url.includes('/rpc/can_chat_public_store')) return json(true)
    if (url.includes('/store_payment_accounts?')) return json([{
      stripe_account_id: 'acct_fixture', stripe_mode: 'test', charges_enabled: true,
      payouts_enabled: true, details_submitted: true
    }])
    if (url.includes('api.stripe.com/v1/accounts/')) return json({
      id: 'acct_fixture', controller: { stripe_dashboard: { type: 'full' },
        fees: { payer: 'account' }, losses: { payments: 'stripe' } },
      charges_enabled: true, payouts_enabled: true, details_submitted: true
    })
    if (url.includes('/dishes?')) return json([{ id: dish, name: 'Service' }])
    if (url.includes('/rpc/ndjc_deposit_reserve')) return changed
      ? Response.json({ message: 'Deposit quote has changed' }, { status: 400 })
      : json({ state: 'awaiting', stripe_account_id: 'acct_fixture', amount_minor: 1000,
        currency: 'usd', expires_at: '2099-01-01T00:00:00Z', stripe_expires_at: '2099-01-01T00:40:00Z' })
    if (url === 'https://api.stripe.com/v1/checkout/sessions') return json({ id: 'cs_fixture', url: 'https://checkout.stripe.com/c/test' })
    if (url.includes('/booking_deposit_payments?')) return json([{ booking_id: id }])
    throw Error('Unexpected request ' + url)
  }
  const { stripeGuestAction } = createPaymentHarness(fetch).load('payments')
  const handler = async req => {
    try { return Response.json(await stripeGuestAction(req, await req.json(), 'store_1')) }
    catch (error) { return Response.json({ error: error.code }, { status: error.status || 500 }) }
  }
  return { calls, handler }
}
const payload = { requestId: id, dishId: dish, expectedAmountMinor: 1000, expectedCurrency: 'usd',
  expectedNoticeHours: 24, date: '2027-01-01', time: '10:00' }
test('checkout creates a direct charge with a stable idempotency key', async () => {
  const { calls, handler } = setup()
  const res = await handler(request('checkout', payload))
  assert.equal(res.status, 200)
  assert.equal((await res.json()).bookingId, id)
  const options = calls.find(([url]) => url === 'https://api.stripe.com/v1/checkout/sessions')[1]
  assert.equal(options.headers['Stripe-Account'], 'acct_fixture')
  assert.equal(options.headers['Idempotency-Key'], 'ndjc-booking-' + id + '-checkout')
  assert.equal(options.body.get('line_items[0][price_data][unit_amount]'), '1000')
  assert.equal(options.body.get('application_fee_amount'), null)
})
test('changed quote does not create a Stripe session', async () => {
  const { calls, handler } = setup(true)
  const res = await handler(request('checkout', payload))
  assert.equal(res.status, 409)
  assert.equal((await res.json()).error, 'deposit_quote_changed')
  assert.ok(!calls.some(([url]) => url.endsWith('/checkout/sessions')))
})
