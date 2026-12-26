const test = require('node:test')
const assert = require('node:assert/strict')
const { createPaymentHarness, json } = require('../fixtures/vercelBookingPaymentsHarness.cjs')

test('account onboarding uses the connected account and verified merchant', async () => {
  const calls = []
  const fetch = async (url, options = {}) => {
    calls.push([url, options])
    if (url.endsWith('/auth/v1/user')) return json({ id: 'merchant', is_anonymous: false })
    if (url.includes('/rpc/can_manage_store') || url.includes('/rpc/can_write_store')) return json(true)
    if (url.includes('/store_payment_accounts?')) return json([])
    if (url.includes('/rpc/ndjc_begin_stripe_account')) return json({
      id: '11111111-1111-1111-1111-111111111111', stripe_mode: 'test', country: 'US', state: 'creating'
    })
    if (url === 'https://api.stripe.com/v1/accounts') return json({
      id: 'acct_fixture', controller: { stripe_dashboard: { type: 'full' },
        fees: { payer: 'account' }, losses: { payments: 'stripe' } }
    })
    if (url.includes('/rpc/ndjc_attach_stripe_account')) return json({ stripe_account_id: 'acct_fixture' })
    if (url === 'https://api.stripe.com/v1/account_links') return json({ url: 'https://connect.stripe.com/setup' })
    throw Error('Unexpected request ' + url)
  }
  const { load } = createPaymentHarness(fetch)
  const response = await load('handler').handlePaymentAction(new Request('https://pwa.example/api/booking-payments', {
    method: 'POST', headers: { authorization: 'Bearer user.token.jwt' },
    body: JSON.stringify({ storeId: 'store_1', action: 'create_stripe_account', country: 'US',
      replace: false, expectedAccountId: null })
  }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).url, 'https://connect.stripe.com/setup')
  const create = calls.find(([url]) => url === 'https://api.stripe.com/v1/accounts')[1]
  assert.equal(create.headers.Authorization, 'Bearer sk_test_fixture')
  assert.equal(create.body.get('controller[fees][payer]'), 'account')
  assert.ok(create.headers['Idempotency-Key'])
})
test('unauthorized merchant cannot create a Stripe account', async () => {
  const calls = []
  const { load } = createPaymentHarness(async url => { calls.push(url); return new Response('', { status: 401 }) })
  const response = await load('handler').handlePaymentAction(new Request('https://pwa.example/api/booking-payments', {
    method: 'POST', headers: { authorization: 'Bearer invalid' },
    body: JSON.stringify({ storeId: 'store_1', action: 'create_stripe_account', country: 'US' })
  }))
  assert.equal(response.status, 401)
  assert.ok(calls.every(url => !url.includes('stripe.com')))
})
