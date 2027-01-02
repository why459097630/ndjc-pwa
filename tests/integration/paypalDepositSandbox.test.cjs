require('tsx/cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')

const booking = '11111111-1111-4111-8111-111111111111'
const guest = '22222222-2222-4222-8222-222222222222'
const dish = '33333333-3333-4333-8333-333333333333'
const tracking = '44444444-4444-4444-8444-444444444444'
const seller = 'SELLER123456'
const orderId = 'ORDER123456789'
const captureId = 'CAPTURE123456'
const clientId = 'partner-client'
const keys = {
  PAYPAL_DEPOSIT_MODE:'sandbox', PAYPAL_DEPOSIT_CLIENT_ID:clientId, PAYPAL_DEPOSIT_CLIENT_SECRET:'secret',
  PAYPAL_DEPOSIT_PARTNER_ID:'PARTNER123456', PAYPAL_DEPOSIT_BN_CODE:'BN-CODE',
  PAYPAL_DEPOSIT_WEBHOOK_ID:'webhook', NDJC_PWA_ORIGIN:'https://hub.example.com',
  NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL:'https://db.example.com', APP_CLOUD_SUPABASE_SERVICE_ROLE_KEY:'service', NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY:'anon'
}
function fixture(t) {
  const originalFetch = global.fetch
  const originalEnv = Object.fromEntries(Object.keys(keys).map(k => [k,process.env[k]]))
  Object.assign(process.env, keys)
  const calls = []
  const state = { test:true, authorized:true, account:{ store_id:'test',tracking_id:tracking,merchant_id:seller,ready:true },
    payment:null, order:null, captured:false, verified:true, tracking, refundScope:true, refunds:[] }
  const json = value => Response.json(value)
  global.fetch = async (url, options = {}) => {
    url = String(url); calls.push([url,options])
    const body = typeof options.body === 'string' ? JSON.parse(options.body.startsWith('{') ? options.body : '{}') : {}
    if (url.endsWith('/auth/v1/user')) return json(options.headers.Authorization === 'Bearer merchant'
      ? {id:'merchant'} : {id:guest,is_anonymous:true})
    if (url.includes('/rpc/can_manage_store') || url.includes('/rpc/can_write_store')) return json(state.authorized)
    if (url.includes('/rpc/can_chat_public_store')) return json(true)
    if (url.includes('/rpc/ndjc_stripe_store_mode')) return json(state.test ? 'test' : 'live')
    if (url.includes('/paypal_deposit_sandbox_accounts?')) {
      if (options.method === 'PATCH') { Object.assign(state.account,body); return json([state.account]) }
      return json(state.account ? [state.account] : [])
    }
    if (url.includes('/booking_deposit_settings?')) return json([{enabled:true,currency:'usd',updated_at:'v1'}])
    if (url.includes('/rpc/ndjc_booking_deposit_quote')) return json({required:true,available:true,amount_minor:1000,currency:'usd',cancel_notice_hours:24})
    if (url.includes('/dishes?')) return json([{id:dish,name:'Service'}])
    if (url.includes('/rpc/ndjc_paypal_sandbox_reserve')) {
      assert.equal(body.p_mode,'test')
      state.payment ||= { booking_id:booking,store_id:'test',payment_provider:'paypal_sandbox',paypal_merchant_id:seller,
        amount_minor:1000,currency:'usd',state:'awaiting',expires_at:'2099-01-01T00:00:00Z' }
      return json(state.payment)
    }
    if (url.includes('/appointment_requests?')) return json([{id:booking,status:'pending'}])
    if (url.includes('/booking_deposit_payments?')) {
      if (options.method === 'PATCH') { Object.assign(state.payment,body); return json([state.payment]) }
      return json(state.payment ? [state.payment] : [])
    }
    if (url.includes('/rpc/ndjc_paypal_sync_refund')) { state.refunds.push(body); return json(null) }
    if (url.endsWith('/v2/payments/refunds/REFUND123456')) return json({
      id:'REFUND123456',status:'COMPLETED',amount:{currency_code:'USD',value:'10.00'},
      links:[{rel:'up',href:'https://api-m.sandbox.paypal.com/v2/payments/captures/'+captureId}]
    })
    if (url.includes('/rpc/ndjc_paypal_apply_payment')) {
      assert.equal(body.p_intent,captureId); state.payment.state='paid'; return json('paid')
    }
    if (url.endsWith('/v1/oauth2/token')) return json({access_token:'token',expires_in:3600})
    if (url.includes('/merchant-integrations/')) return json({merchant_id:seller,tracking_id:state.tracking,
      payments_receivable:true,primary_email_confirmed:true,oauth_integrations:[{integration_type:'OAUTH_THIRD_PARTY',
        integration_method:'PAYPAL',oauth_third_party:[{partner_client_id:clientId,scopes:[
          'https://uri.paypal.com/services/payments/payment/authcapture',
          ...(state.refundScope ? ['https://uri.paypal.com/services/payments/refund'] : [])] }]}]})
    if (url.endsWith('/v2/customer/partner-referrals')) return json({links:[{rel:'action_url',href:'https://www.sandbox.paypal.com/bizsignup/test'}]})
    if (url.endsWith('/v2/checkout/orders')) {
      assert.equal(body.purchase_units[0].payee.merchant_id,seller)
      assert.ok(options.headers['PayPal-Auth-Assertion']); assert.ok(options.headers['PayPal-Request-Id'])
      state.order = {id:orderId,status:'CREATED',purchase_units:body.purchase_units,
        links:[{rel:'payer-action',href:'https://www.sandbox.paypal.com/checkoutnow?token='+orderId}]}
      return json(state.order)
    }
    if (url.endsWith('/v2/checkout/orders/'+orderId+'/capture')) {
      state.captured=true; state.order.status='COMPLETED'
      state.order.purchase_units[0].payments={captures:[{id:captureId,status:'COMPLETED',
        amount:{currency_code:'USD',value:'10.00'},create_time:'2027-01-01T00:00:00Z'}]}
      return json(state.order)
    }
    if (url.endsWith('/v2/checkout/orders/'+orderId)) return json(state.order)
    if (url.endsWith('/v1/notifications/verify-webhook-signature')) return json({verification_status:state.verified?'SUCCESS':'FAILURE'})
    throw Error('Unexpected request '+url)
  }
  t.after(() => {
    global.fetch=originalFetch
    for (const [k,v] of Object.entries(originalEnv)) { if (v === undefined) delete process.env[k]; else process.env[k]=v }
  })
  const request = (action, payload={}, merchant=false) => new Request('https://hub.example.com/api/booking-payments',{
    method:'POST', headers:{authorization:'Bearer '+(merchant?'merchant':'guest-token'), 'x-ndjc-client-id':guest},
    body:JSON.stringify({storeId:'test',action,...payload}) })
  return {state,calls,request}
}

test('sandbox onboarding checks merchant authorization, consent, store and provider scopes', async t => {
  const f=fixture(t)
  const {handlePaymentAction}=require('../../src/server/booking-payments/handler.ts')
  f.state.authorized=false
  assert.equal((await handlePaymentAction(f.request('paypal_account_status',{},true))).status,403)
  f.state.authorized=true; f.state.test=false
  assert.equal((await handlePaymentAction(f.request('paypal_account_start',{consent:true},true))).status,503)
  f.state.test=true; f.state.account.ready=false
  assert.equal((await handlePaymentAction(f.request('paypal_account_start',{},true))).status,400)
  assert.equal((await handlePaymentAction(f.request('paypal_account_start',{consent:true},true))).status,200)
  assert.equal((await handlePaymentAction(f.request('paypal_account_refresh',{merchantId:seller},true))).status,200)
  assert.equal(f.state.account.ready,true)
  f.state.tracking='wrong'
  assert.equal((await handlePaymentAction(f.request('paypal_account_refresh',{merchantId:seller},true))).status,403)
  f.state.tracking=tracking; f.state.refundScope=false
  const incomplete=await handlePaymentAction(f.request('paypal_account_refresh',{merchantId:seller},true))
  assert.equal((await incomplete.json()).connected,false)
  assert.equal(f.state.account.ready,false)
  assert.ok(f.calls.every(([u])=>!u.startsWith('https://api-m.paypal.com')))
})

test('sandbox checkout reserves, redirects, captures and verifies without Stripe', async t => {
  const f=fixture(t)
  const {handlePaymentAction}=require('../../src/server/booking-payments/handler.ts')
  const quote=await handlePaymentAction(f.request('quote',{dishId:dish}))
  assert.equal((await quote.json()).available,true)
  const checkout=await handlePaymentAction(f.request('checkout',{requestId:booking,dishId:dish,expectedAmountMinor:1000,
    expectedCurrency:'usd',expectedNoticeHours:24,date:'2027-01-01',time:'10:00'}))
  assert.equal(checkout.status,200)
  assert.match((await checkout.json()).url,/^https:\/\/www\.sandbox\.paypal\.com\//)
  f.state.order.status='APPROVED'
  const status=await handlePaymentAction(f.request('payment_status',{bookingId:booking}))
  assert.equal((await status.json()).payment.state,'paid')
  assert.equal(f.state.captured,true)
  assert.ok(!f.calls.some(([u])=>u.includes('stripe.com')))
})

test('sandbox webhook rejects invalid signatures before handling events', async t => {
  const f=fixture(t)
  const {paypalWebhook}=require('../../src/server/paypal-deposits/events.ts')
  f.state.verified=false
  const req=new Request('https://hub.example.com/webhook',{method:'POST',headers:{
    'paypal-auth-algo':'SHA256withRSA','paypal-cert-url':'https://api-m.sandbox.paypal.com/cert',
    'paypal-transmission-id':'id','paypal-transmission-sig':'sig','paypal-transmission-time':'time'
  },body:JSON.stringify({event_type:'PAYMENT.CAPTURE.COMPLETED',resource:{id:captureId}})})
  await assert.rejects(paypalWebhook(req),e=>e.code==='invalid_paypal_signature')
})

test('verified refund webhook uses the original capture and provider amount', async t => {
  const f=fixture(t)
  f.state.payment={ booking_id:booking,payment_provider:'paypal_sandbox',paypal_merchant_id:seller,
    paypal_capture_id:captureId,currency:'usd',amount_minor:1000 }
  const {paypalWebhook}=require('../../src/server/paypal-deposits/events.ts')
  const req=new Request('https://hub.example.com/webhook',{method:'POST',headers:{
    'paypal-auth-algo':'SHA256withRSA','paypal-cert-url':'https://api-m.sandbox.paypal.com/cert',
    'paypal-transmission-id':'id','paypal-transmission-sig':'sig','paypal-transmission-time':'time'
  },body:JSON.stringify({event_type:'PAYMENT.CAPTURE.REFUNDED',resource:{id:'REFUND123456',
    links:[{rel:'up',href:'https://api-m.sandbox.paypal.com/v2/payments/captures/'+captureId}]}})})
  assert.equal((await paypalWebhook(req)).status,200)
  assert.deepEqual(f.state.refunds,[{p_booking:booking,p_capture:captureId,p_refund:'REFUND123456',p_amount:1000}])
  const verify=f.calls.find(([u])=>u.endsWith('/verify-webhook-signature'))
  assert.equal(verify[1].headers['PayPal-Request-Id'],undefined)
})
