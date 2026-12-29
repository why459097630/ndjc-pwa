const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

const id = '00000000-0000-4000-8000-000000000010'
const dish = '00000000-0000-4000-8000-000000000020'
const full = { id:'acct_new', country:'US', charges_enabled:true, payouts_enabled:true, details_submitted:true,
  controller:{ stripe_dashboard:{type:'full'}, fees:{payer:'account'}, losses:{payments:'stripe'} } }
const legacy = { ...full, id:'acct_old', controller:{ stripe_dashboard:{type:'express'}, fees:{payer:'application_express'}, losses:{payments:'application'} } }

function setup(initial = legacy, quote = {required:true,available:true,amount_minor:1000,currency:'usd'}, assigned = 'test', secret = 'sk_test_example') {
  let handler, row = initial ? { store_id:'store', stripe_account_id:initial.id, stripe_mode:'test',
    charges_enabled:true, payouts_enabled:true, details_submitted:true } : null
  const calls = []
  const env = { STRIPE_SECRET_KEY:secret, STRIPE_CONNECT_WEBHOOK_SECRET:'whsec_example',
    NDJC_PWA_ORIGIN:'https://hub.example.com', SUPABASE_URL:'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY:'service', SUPABASE_ANON_KEY:'anon' }
  const js = ts.transpileModule(fs.readFileSync('supabase/functions/booking_payments/index.ts','utf8'),
    { compilerOptions:{target:ts.ScriptTarget.ES2022} }).outputText
  const json = value => new Response(JSON.stringify(value), {status:200})
  const fetch = async (url, opts = {}) => {
    calls.push([url, opts])
    if (url.endsWith('/auth/v1/user')) return json(opts.headers.Authorization === 'Bearer guest-token'
      ? {id:'client', is_anonymous:true} : {id:'merchant', is_anonymous:false})
    if (url.includes('/rpc/can_manage_store') && opts.headers?.Authorization === 'Bearer guest-token') return json(false)
    if (url.includes('/rpc/can_manage_store') || url.includes('/rpc/can_write_store') ||
        url.includes('/rpc/can_chat_public_store')) return json(true)
    if (url.includes('/store_payment_accounts?')) {
      if (opts.method === 'PATCH') {
        const query = new URL(url).searchParams
        if (query.get('stripe_account_id') !== 'eq.' + row.stripe_account_id) return json([])
        row = { ...row, ...JSON.parse(opts.body) }; return json([row])
      }
      return json(row ? [row] : [])
    }
    if (url === 'https://api.stripe.com/v1/accounts') return json(full)
    if (url === 'https://api.stripe.com/v1/accounts/acct_old') return json(legacy)
    if (url === 'https://api.stripe.com/v1/accounts/acct_new') return json(full)
    if (url === 'https://api.stripe.com/v1/account_links') return json({url:'https://connect.stripe.com/setup/example'})
    if (url.includes('/booking_deposit_settings?') || url.includes('/booking_deposit_services?') ||
        url.includes('/dishes?store_id=') ) return json([])
    if (url.includes('/rpc/ndjc_stripe_store_mode')) return json(assigned)
    if (url.includes('/rpc/ndjc_save_deposit_rules')) return json(null)
    if (url.includes('/rpc/ndjc_booking_deposit_quote')) return json(quote)
    if (url.includes('/dishes?') && url.includes('id=eq.')) return json([{id:dish,name:'Service'}])
    if (url.includes('/rpc/ndjc_deposit_reserve')) return json({state:'awaiting',stripe_account_id:row.stripe_account_id,
      amount_minor:1000,currency:'usd',expires_at:new Date(Date.now()+35*60000).toISOString()})
    if (url === 'https://api.stripe.com/v1/checkout/sessions') return json({id:'cs_test',url:'https://checkout.stripe.com/c/test'})
    if (url.includes('/booking_deposit_payments?') && opts.method === 'PATCH') return json([{}])
    throw Error('Unexpected request: ' + url)
  }
  vm.runInNewContext(js, { Deno:{env:{get:k=>env[k]},serve:fn=>{handler=fn}}, fetch,
    URL, URLSearchParams, Request, Response, TextEncoder, Uint8Array, Date, JSON, Number, Error, console })
  const call = (body, merchant = false) => handler(new Request('https://example.supabase.co/functions/v1/booking_payments', {
    method:'POST', headers:{'Content-Type':'application/json', ...(merchant ? {Authorization:'Bearer token'} : {'x-ndjc-client-id':'client', Authorization:'Bearer guest-token'})},
    body:JSON.stringify({storeId:'store', ...body}) }))
  return {call, calls, getRow:()=>row}
}
test('legacy account cannot be continued as a direct charge account @PAY-01', async () => {
  const s = setup()
  const status = await (await s.call({action:'status'},true)).json()
  assert.equal(status.needsReconnect,true); assert.equal(status.chargesEnabled,false)
  assert.equal((await s.call({action:'connect'},true)).status,409)
  assert.equal(s.getRow().stripe_account_id,'acct_old')
})
test('legacy account cannot quote as available or reserve a checkout', async () => {
  const s = setup()
  const q = await (await s.call({action:'quote',dishId:dish})).json()
  assert.equal(q.available,false)
  const r = await s.call({action:'checkout',requestId:id,dishId:dish,expectedAmountMinor:1000,expectedCurrency:'usd',expectedNoticeHours:24})
  assert.equal(r.status,409)
  assert.ok(!s.calls.some(([url])=>url.includes('/rpc/ndjc_deposit_reserve')))
})
test('checkout is a direct charge on the connected account without a platform fee', async () => {
  const s = setup(full)
  const missing = await s.call({action:'checkout',requestId:id,dishId:dish,expectedAmountMinor:1000,expectedCurrency:'usd'})
  assert.equal(missing.status,409)
  assert.equal((await missing.json()).error,'deposit_quote_changed')
  assert.ok(!s.calls.some(([url])=>url.includes('/rpc/ndjc_deposit_reserve')))
  const r = await s.call({action:'checkout',requestId:id,dishId:dish,expectedAmountMinor:1000,expectedCurrency:'usd',expectedNoticeHours:24})
  assert.equal(r.status,200)
  const reserve = s.calls.find(([url])=>url.includes('/rpc/ndjc_deposit_reserve'))
  assert.equal(JSON.parse(reserve[1].body).p_payload.deposit_expected_notice_hours,24)
  const [,opts] = s.calls.find(([url])=>url==='https://api.stripe.com/v1/checkout/sessions')
  assert.equal(opts.headers['Stripe-Account'],'acct_new')
  assert.equal(opts.body.get('payment_intent_data[application_fee_amount]'),null)
  assert.equal(opts.body.get('payment_intent_data[transfer_data][destination]'),null)
})

test('unconnected merchant cannot accept deposits or reconnect @PAY-03', async () => {
  const s = setup(null)
  const status = await (await s.call({action:'status'},true)).json()
  assert.equal(status.connected,false)
  const enable = await s.call({action:'save_deposit_globals', enabled:true, currency:'usd', expectedVersion:null},true)
  assert.equal(enable.status,409)
  assert.equal((await enable.json()).error,'account_not_ready')
  const reconnect = await s.call({action:'reconnect',country:'US'},true)
  assert.equal(reconnect.status,409)
  assert.equal((await reconnect.json()).error,'account_not_connected')
  assert.ok(!s.calls.some(([url])=>url.startsWith('https://api.stripe.com/')))
})


test('missing service amount stays unavailable even with a ready Stripe account', async () => {
  const s = setup(full, {required:true,available:false,amount_minor:null,currency:'usd',cancel_notice_hours:24})
  const q = await (await s.call({action:'quote',dishId:dish})).json()
  assert.equal(q.available,false)
  assert.equal(q.amount_minor,null)
  assert.ok(!s.calls.some(([url]) => url.startsWith('https://api.stripe.com/')))
})

test('deposit snapshot avoids Stripe while explicit refresh verifies the account', async () => {
  const s = setup(full)
  const snapshot = await s.call({ action:'deposit_snapshot' }, true)
  assert.equal(snapshot.status, 200)
  assert.equal((await snapshot.json()).chargesEnabled, true)
  assert.ok(!s.calls.some(([url]) => url.startsWith('https://api.stripe.com/')))
  const live = await s.call({ action:'deposit_status' }, true)
  assert.equal(live.status, 200)
  assert.equal((await live.json()).chargesEnabled, true)
  assert.ok(s.calls.some(([url]) => url === 'https://api.stripe.com/v1/accounts/acct_new'))
  const denied = await s.call({ action:'deposit_snapshot' })
  assert.equal(denied.status, 403)
})


test('quote rejects a mismatched store mode without calling Stripe', async () => {
  const s = setup(full, { required:true, available:true, amount_minor:1000, currency:'usd', cancel_notice_hours:24 }, 'live')
  const q = await (await s.call({ action:'quote', dishId:dish })).json()
  assert.equal(q.required, true)
  assert.equal(q.available, false)
  assert.ok(!s.calls.some(([url]) => url.startsWith('https://api.stripe.com/')))
})

test('ordinary quote works without Stripe configuration', async () => {
  const s = setup(null, { required:false }, 'live', '')
  const r = await s.call({ action:'quote', dishId:dish })
  assert.equal(r.status, 200)
  assert.equal((await r.json()).required, false)
  assert.ok(!s.calls.some(([url]) => url.includes('stripe_store_mode') || url.startsWith('https://api.stripe.com/')))
})

test('authorized merchants can disable deposits without Stripe or with a mode mismatch', async () => {
  const rule = { action:'save_deposit_rules', enabled:false, currency:'usd', cancelNoticeHours:24,
    mode:'fixed', value:2000, expectedVersion:null }
  for (const s of [setup(null, undefined, 'live', ''), setup(full, undefined, 'live', 'sk_live_example')]) {
    const response = await s.call(rule, true)
    assert.equal(response.status, 200)
    const write = s.calls.find(([url]) => url.includes('/rpc/ndjc_save_deposit_rules'))
    assert.equal(JSON.parse(write[1].body).p_enabled, false)
    assert.ok(!s.calls.some(([url]) => url.includes('stripe_store_mode') || url.startsWith('https://api.stripe.com/')))
    assert.equal((await s.call({ ...rule, enabled:true }, true)).status, 409)
  }
  const guest = setup(null, undefined, 'live', '')
  assert.equal((await guest.call(rule)).status, 403)
  assert.ok(!guest.calls.some(([url]) => url.includes('/rpc/ndjc_save_deposit_rules')))
})
