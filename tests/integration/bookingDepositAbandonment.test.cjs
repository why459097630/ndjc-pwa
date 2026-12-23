const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { webcrypto, createHmac } = require('node:crypto')

test('signed failed and expired sessions release holds only when Stripe confirms unpaid', async () => {
  const id = '00000000-0000-4000-8000-000000000010'
  let handler, calls = [], session, intent
  const env = { STRIPE_SECRET_KEY: 'sk_test_example', STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_example',
    SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service' }
  const js = ts.transpileModule(fs.readFileSync('supabase/functions/booking_payments/index.ts', 'utf8'),
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(js, { Deno: { env: { get: k => env[k] }, serve: f => { handler = f } },
    fetch: async (url, options) => {
      calls.push(url)
      let value
      if (url.includes('/booking_deposit_payments?')) value = [{ state: 'awaiting', stripe_mode: 'test',
        stripe_account_id: 'acct', stripe_session_id: 'cs' }]
      else if (url.endsWith('/payment_intents/pi')) value = intent
      else if (url.endsWith('/checkout/sessions/cs/expire')) {
        session = { ...session, status: 'expired' }; value = session
      } else if (url.endsWith('/checkout/sessions/cs')) value = session
      else if (url.endsWith('/ndjc_deposit_cancel_unpaid')) value = 'expired'
      else throw Error('Unexpected request ' + url)
      return new Response(JSON.stringify(value))
    }, URL, URLSearchParams, Request, Response, TextEncoder, Uint8Array, crypto: webcrypto, Date, JSON, Number, Error })
  const send = async (type, object, account = 'acct') => {
    const body = JSON.stringify({ livemode: false, type, account, data: { object: {
      ...object, metadata: { ndjc_booking_id: id } } } })
    const t = Math.floor(Date.now() / 1000)
    const sig = createHmac('sha256', env.STRIPE_CONNECT_WEBHOOK_SECRET).update(t + '.' + body).digest('hex')
    return handler(new Request('https://example.supabase.co/functions/v1/booking_payments/webhook',
      { method: 'POST', headers: { 'stripe-signature': 't=' + t + ',v1=' + sig }, body }))
  }
  session = { id: 'cs', status: 'open', payment_status: 'unpaid', payment_intent: 'pi' }
  intent = { id: 'pi', status: 'requires_payment_method' }
  assert.equal((await send('payment_intent.payment_failed', { id: 'pi' })).status, 200)
  assert.ok(calls.some(u => u.endsWith('/ndjc_deposit_cancel_unpaid')))
  calls = []
  session = { id: 'cs', status: 'complete', payment_status: 'paid', payment_intent: 'pi' }
  intent = { id: 'pi', status: 'succeeded' }
  assert.equal((await send('payment_intent.payment_failed', { id: 'pi' })).status, 200)
  assert.ok(!calls.some(u => u.endsWith('/ndjc_deposit_cancel_unpaid')))
  calls = []
  session = { id: 'cs', status: 'expired', payment_status: 'unpaid' }
  assert.equal((await send('checkout.session.expired', { ...session })).status, 200)
  assert.ok(calls.some(u => u.endsWith('/ndjc_deposit_cancel_unpaid')))
  calls = []
  assert.equal((await send('checkout.session.expired', { ...session }, 'other')).status, 200)
  assert.ok(!calls.some(u => u.endsWith('/ndjc_deposit_cancel_unpaid')))
})
