const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { webcrypto, createHmac } = require('node:crypto')
test('Stripe webhook rejects forged and stale signatures and applies signed payments @PAY-04', async () => {
  let handler, calls = []
  const env = { STRIPE_SECRET_KEY:'sk_test_example', STRIPE_CONNECT_WEBHOOK_SECRET:'whsec_example',
    SUPABASE_URL:'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY:'service', SUPABASE_ANON_KEY:'anon' }
  const js = ts.transpileModule(fs.readFileSync('supabase/functions/booking_payments/index.ts','utf8'),
    { compilerOptions: { target:ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(js, { Deno:{ env:{get:k=>env[k]}, serve:fn=>{handler=fn} },
    fetch:async (url, opts)=>{calls.push([url,opts]);return new Response('null',{status:200})},
    URL, URLSearchParams, Request, Response, TextEncoder, Uint8Array, crypto:webcrypto, Date, JSON, Number, Error })
  const body=JSON.stringify({livemode:false,type:'checkout.session.completed',account:'acct_a',created:Math.floor(Date.now()/1000),
    data:{object:{id:'cs_a',payment_status:'paid',payment_intent:'pi_a',amount_total:1000,currency:'usd',
      metadata:{ndjc_booking_id:'00000000-0000-4000-8000-000000000010'}}}})
  const sign=t=>createHmac('sha256',env.STRIPE_CONNECT_WEBHOOK_SECRET).update(t+'.'+body).digest('hex')
  const req=(t,s)=>new Request('https://example.supabase.co/functions/v1/booking_payments/webhook',
    {method:'POST',headers:{'stripe-signature':'t='+t+',v1='+s},body})
  const now=Math.floor(Date.now()/1000)
  assert.equal((await handler(req(now,'0'.repeat(64)))).status,400)
  assert.equal((await handler(req(now-600,sign(now-600)))).status,400)
  assert.equal(calls.length,0)
  assert.equal((await handler(req(now,sign(now)))).status,200)
  assert.equal(calls.length,1)
  assert.match(calls[0][0],/rpc\/ndjc_deposit_apply_payment_v2$/)
  assert.equal(JSON.parse(calls[0][1].body).p_amount,1000)
})

test('refund worker authenticates and uses a stable Stripe idempotency key', async () => {
  let handler
  const calls = []
  const env = { STRIPE_SECRET_KEY:'sk_test_example', SUPABASE_URL:'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY:'service', SUPABASE_ANON_KEY:'anon' }
  const js = ts.transpileModule(fs.readFileSync('supabase/functions/booking_payments/index.ts','utf8'),
    { compilerOptions: { target:ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(js, { Deno:{ env:{get:k=>env[k]}, serve:fn=>{handler=fn} },
    fetch:async (url, opts)=>{
      calls.push([url,opts])
      let value = null
      if (url.endsWith('/ndjc_verify_deposit_worker')) value = true
      if (url.endsWith('/ndjc_claim_expired_deposit_holds')) value = []
      if (url.endsWith('/ndjc_claim_deposit_refunds')) value = [{booking_id:'booking',stripe_mode:'test',
        stripe_account_id:'acct_original',stripe_payment_intent_id:'pi',amount_minor:1000,refunded_minor:250,refund_generation:2}]
      if (url.endsWith('/ndjc_claim_deposit_notifications')) value = [{booking_id:'booking',store_id:'store',client_id:'client'}]
      if (url === 'https://api.stripe.com/v1/refunds') value = {id:'re',status:'succeeded'}
      return new Response(JSON.stringify(value),{status:200})
    }, URL, URLSearchParams, Request, Response, TextEncoder, Uint8Array, crypto:webcrypto, Date, JSON, Number, Error })
  const request = token => new Request('https://example.supabase.co/functions/v1/booking_payments/worker',
    {method:'POST',headers:token?{'x-ndjc-worker-token':token}:{},body:'{}'})
  assert.equal((await handler(request())).status,403)
  assert.equal(calls.length,0)
  assert.equal((await handler(request('token'))).status,200)
  const stripe = calls.find(([url])=>url==='https://api.stripe.com/v1/refunds')
  assert.equal(stripe[1].headers['Idempotency-Key'],'ndjc-refund-booking-2-250')
  assert.equal(stripe[1].body.get('amount'),'750')
  assert.equal(stripe[1].headers['Stripe-Account'],'acct_original')
  assert.ok(!calls.some(([url])=>url.includes('/store_payment_accounts')),
    'refunds use the original payment account without consulting the current destination')
  assert.ok(calls.some(([url])=>url.endsWith('/ndjc_deposit_refund_result')))
  assert.ok(calls.some(([url])=>url.endsWith('/ndjc_finish_deposit_notification')))
})
