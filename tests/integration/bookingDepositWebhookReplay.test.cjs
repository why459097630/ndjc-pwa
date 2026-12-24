const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { webcrypto, createHmac } = require('node:crypto')

function webhookHarness() {
  let handler
  const calls = []
  const env = { STRIPE_SECRET_KEY: 'sk_test_example', STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_example',
    SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service' }
  const js = ts.transpileModule(fs.readFileSync('supabase/functions/booking_payments/index.ts', 'utf8'),
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(js, { Deno: { env: { get: k => env[k] }, serve: fn => { handler = fn } },
    fetch: async (url, options) => {
      calls.push({ url, body: JSON.parse(options.body) })
      return new Response('null', { status: 200 })
    }, URL, URLSearchParams, Request, Response, TextEncoder, Uint8Array, crypto: webcrypto, Date, JSON, Number, Error })
  async function deliver(event) {
    const body = JSON.stringify(event)
    const timestamp = Math.floor(Date.now() / 1000)
    const signature = createHmac('sha256', env.STRIPE_CONNECT_WEBHOOK_SECRET)
      .update(timestamp + '.' + body).digest('hex')
    return handler(new Request('https://example.supabase.co/functions/v1/booking_payments/webhook', {
      method: 'POST', headers: { 'stripe-signature': 't=' + timestamp + ',v1=' + signature }, body
    }))
  }
  return { calls, deliver }
}

test('signed checkout webhook replay preserves payment identity and original event time @PAY-04', async () => {
  const { calls, deliver } = webhookHarness()
  const event = { livemode: false, created: Math.floor(Date.now() / 1000) - 10,
    type: 'checkout.session.completed', account: 'acct_original',
    data: { object: { id: 'cs_1', payment_status: 'paid', payment_intent: 'pi_1',
      amount_total: 1500, currency: 'usd', metadata: { ndjc_booking_id: '00000000-0000-4000-8000-000000000010' } } } }
  assert.equal((await deliver(event)).status, 200)
  assert.equal((await deliver(event)).status, 200)
  assert.equal(calls.length, 2)
  assert.match(calls[0].url, /rpc\/ndjc_deposit_apply_payment_v2$/)
  assert.deepEqual(calls[0].body, calls[1].body)
  assert.equal(calls[0].body.p_account, 'acct_original')
  assert.equal(calls[0].body.p_session, 'cs_1')
  assert.equal(calls[0].body.p_intent, 'pi_1')
  assert.equal(calls[0].body.p_amount, 1500)
  assert.equal(calls[0].body.p_currency, 'usd')
  assert.equal(calls[0].body.p_paid_at, new Date(event.created * 1000).toISOString())
})

test('signed events from another mode or without a creation time do not apply payment', async () => {
  const { calls, deliver } = webhookHarness()
  const event = { livemode: false, type: 'checkout.session.completed', account: 'acct_original',
    data: { object: { id: 'cs_1', payment_status: 'paid', payment_intent: 'pi_1',
      amount_total: 1500, currency: 'usd', metadata: { ndjc_booking_id: '00000000-0000-4000-8000-000000000010' } } } }
  assert.equal((await deliver({ ...event, livemode: true, created: 123 })).status, 400)
  assert.equal((await deliver(event)).status, 400)
  assert.equal(calls.length, 0)
})

test('refund webhook only syncs the connected account and integer refunded amount', async () => {
  const { calls, deliver } = webhookHarness()
  const event = { livemode: false, type: 'charge.refunded', account: 'acct_original',
    data: { object: { payment_intent: 'pi_1', amount_refunded: 500 } } }
  assert.equal((await deliver(event)).status, 200)
  assert.match(calls[0].url, /rpc\/ndjc_deposit_sync_refund$/)
  assert.deepEqual(calls[0].body, { p_account: 'acct_original', p_intent: 'pi_1', p_amount: 500 })
  assert.equal((await deliver({ ...event, account: undefined })).status, 200)
  assert.equal(calls.length, 1)
})
