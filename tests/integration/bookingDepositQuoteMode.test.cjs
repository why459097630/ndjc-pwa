const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { PGlite } = require('@electric-sql/pglite')

test('quote availability follows the assigned store mode without disabling the deposit', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create schema ndjc_private;
      create table dishes(id uuid,store_id text,price numeric,discount_price numeric,
        booking_deposit_required boolean,booking_deposit_mode text,booking_deposit_value integer);
      create table booking_deposit_settings(store_id text,enabled boolean,currency text,
        cancel_notice_hours integer,default_mode text,default_value integer);
      create table store_payment_accounts(store_id text,stripe_mode text,charges_enabled boolean,
        payouts_enabled boolean,details_submitted boolean);
      create function public.ndjc_stripe_store_mode(text) returns text language sql stable as 'select ''live''::text';
      create function ndjc_private.deposit_minor(numeric,text,text,integer) returns integer
        language sql immutable as 'select $4';
      insert into dishes values ('00000000-0000-4000-8000-000000000020','a',100,null,true,'default',null);
      insert into booking_deposit_settings values ('a',true,'usd',24,'fixed',1000);
      insert into store_payment_accounts values ('a','test',true,true,true);
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261229123819_deposit_quote_store_mode.sql','utf8'))
    const quote = async () => (await db.query("select ndjc_private.current_deposit('a','00000000-0000-4000-8000-000000000020') q")).rows[0].q
    assert.deepEqual(await quote(), { required:true, amount_minor:1000, currency:'usd', cancel_notice_hours:24, available:false })
    await db.exec("update store_payment_accounts set stripe_mode='live'")
    assert.equal((await quote()).available, true)
    await db.exec("update store_payment_accounts set charges_enabled=false")
    assert.equal((await quote()).available, false)
    await db.exec("update booking_deposit_settings set enabled=false")
    assert.equal(await quote(), null)
  } finally { await db.close() }
})

test('Vercel quotes isolate ordinary bookings and verify the store mode before Stripe', async () => {
  const calls = []
  const env = { NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL:'https://example.supabase.co', APP_CLOUD_SUPABASE_SERVICE_ROLE_KEY:'service', NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY:'anon' }
  let quote = { required:false }
  let assigned = 'live'
  const account = { stripe_account_id:'acct_example', stripe_mode:'test' }
  const fetch = async (url, opts) => {
    calls.push(url)
    if (url.endsWith('/auth/v1/user')) return Response.json({ id:'guest', is_anonymous:true })
    if (url.includes('/rpc/can_chat_public_store')) return Response.json(true)
    if (url.includes('/rpc/ndjc_booking_deposit_quote')) return Response.json(quote)
    if (url.includes('/store_payment_accounts?')) return Response.json([account])
    if (url.includes('/rpc/ndjc_stripe_store_mode')) return Response.json(assigned)
    if (url.startsWith('https://api.stripe.com/v1/accounts/')) return Response.json({
      charges_enabled:true, payouts_enabled:true, details_submitted:true,
      controller:{ stripe_dashboard:{type:'full'}, fees:{payer:'account'}, losses:{payments:'stripe'} }
    })
    throw Error('Unexpected request: ' + url)
  }
  const modules = {}
  function load(name) {
    if (modules[name]) return modules[name].exports
    const module = { exports:{} }
    modules[name] = module
    const js = ts.transpileModule(fs.readFileSync('src/server/booking-payments/' + name + '.ts','utf8'),
      { compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 } }).outputText
    vm.runInNewContext(js, { module, exports:module.exports, require:path => path.startsWith('../paypal-deposits/') ? {} : load(path.slice(2)),
      process:{ env }, fetch, Request, Response, URL, URLSearchParams, console })
    return module.exports
  }
  const req = new Request('https://hub.example.com', { headers:{ authorization:'Bearer guest-token', 'x-ndjc-client-id':'guest' } })
  const guestAction = load('payments').stripeGuestAction
  const getQuote = () => guestAction(req, { action:'quote', dishId:'00000000-0000-4000-8000-000000000020' }, 'a')
  const result = await getQuote()
  assert.equal(result.required, false)
  assert.ok(!calls.some(url => url.includes('stripe')))
  quote = { required:true, available:true, amount_minor:1000, currency:'usd', cancel_notice_hours:24 }
  env.STRIPE_SECRET_KEY = 'sk_test_example'
  env.STRIPE_CONNECT_WEBHOOK_SECRET = 'whsec_example'
  env.NDJC_PWA_ORIGIN = 'https://hub.example.com'
  assert.equal((await getQuote()).available, false)
  assert.ok(!calls.some(url => url.startsWith('https://api.stripe.com/')))
  assigned = 'test'
  assert.equal((await getQuote()).available, true)
  assert.ok(calls.some(url => url.startsWith('https://api.stripe.com/')))
})
