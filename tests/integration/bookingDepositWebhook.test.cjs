const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { webcrypto, createHmac } = require('node:crypto')
test('Stripe webhook rejects forged and stale signatures and applies signed payments', async () => {
  let handler, calls = []
  const env = { STRIPE_SECRET_KEY:'sk_test_example', STRIPE_CONNECT_WEBHOOK_SECRET:'whsec_example',
    SUPABASE_URL:'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY:'service', SUPABASE_ANON_KEY:'anon' }
  const js = ts.transpileModule(fs.readFileSync('supabase/functions/booking_payments/index.ts','utf8'),
    { compilerOptions: { target:ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(js, { Deno:{ env:{get:k=>env[k]}, serve:fn=>{handler=fn} },
    fetch:async (url, opts)=>{calls.push([url,opts]);return new Response('null',{status:200})},
    URL, URLSearchParams, Request, Response, TextEncoder, Uint8Array, crypto:webcrypto, Date, JSON, Number, Error })
  const body=JSON.stringify({livemode:false,type:'checkout.session.completed',account:'acct_a',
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
  assert.match(calls[0][0],/rpc\/ndjc_deposit_apply_payment$/)
  assert.equal(JSON.parse(calls[0][1].body).p_amount,1000)
})
