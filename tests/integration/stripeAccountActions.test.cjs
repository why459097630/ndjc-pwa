const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const requestId = '00000000-0000-4000-8000-000000000001'
const full = (id, ready=false) => ({ id,country:'US',charges_enabled:ready,payouts_enabled:ready,details_submitted:ready,
  controller:{stripe_dashboard:{type:'full'},fees:{payer:'account'},losses:{payments:'stripe'}} })
function setup({noCurrent=false}={}) {
  let handler, current = noCurrent ? null : {store_id:'store',stripe_account_id:'acct_old',stripe_mode:'test',
    charges_enabled:true,payouts_enabled:true,details_submitted:true}, pending=null
  const accounts={acct_old:full('acct_old',true),acct_new:full('acct_new')}, calls=[]
  const env={STRIPE_SECRET_KEY:'sk_test_example',STRIPE_CONNECT_WEBHOOK_SECRET:'whsec_example',
    NDJC_PWA_ORIGIN:'https://hub.example.com',SUPABASE_URL:'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY:'service',SUPABASE_ANON_KEY:'anon'}
  const json=v=>new Response(JSON.stringify(v),{status:200})
  const fetch=async (url,opts={})=>{
    calls.push([url,opts])
    if(url.endsWith('/auth/v1/user')) return opts.headers.Authorization === 'Bearer expired'
      ? new Response('{}',{status:401}) : json({id:'merchant'})
    if(url.includes('/rpc/can_manage_store') || url.includes('/rpc/can_write_store'))
      return json(opts.headers.Authorization !== 'Bearer guest')
    if(url.includes('/store_payment_accounts?')) {
      if(opts.method==='PATCH') {current={...current,...JSON.parse(opts.body)};return json([current])}
      return json(current?[current]:[])
    }
    if(url.includes('/store_stripe_account_requests?')) return json(pending?[pending]:[])
    if(url.endsWith('/rpc/ndjc_begin_stripe_account')) {
      const b=JSON.parse(opts.body)
      pending ||= {id:requestId,stripe_mode:b.p_mode,country:b.p_country,state:'creating',expected_account_id:b.p_expected}
      return json(pending)
    }
    if(url.endsWith('/rpc/ndjc_replace_pending_stripe_request')) {
      const b=JSON.parse(opts.body)
      if (!pending || pending.id !== b.p_request) return new Response('{}',{status:409})
      pending={id:'00000000-0000-4000-8000-000000000002',stripe_mode:b.p_mode,
        country:b.p_country,state:'creating',expected_account_id:b.p_expected}
      return json(pending)
    }
    if(url==='https://api.stripe.com/v1/accounts') return json(pending?.country === 'BE' ? {...accounts.acct_new,id:'acct_be'} : accounts.acct_new)
    if(url.startsWith('https://api.stripe.com/v1/accounts/')) return json(accounts[url.split('/').pop()])
    if(url.endsWith('/rpc/ndjc_attach_stripe_account')) {
      const b=JSON.parse(opts.body)
      pending={...pending,stripe_account_id:b.p_account,state:'pending'}
      return json(pending)
    }
    if(url.endsWith('/account_links')) return json({url:'https://connect.stripe.com/setup'})
    if(url.endsWith('/rpc/ndjc_finish_stripe_account')) {
      current={...current,store_id:'store',stripe_mode:'test',stripe_account_id:pending.stripe_account_id,charges_enabled:true,payouts_enabled:true,details_submitted:true};pending=null;return json(null)
    }
    if(url.endsWith('/rpc/ndjc_cancel_stripe_account')) {pending=null;return json(null)}
    throw Error('Unexpected '+url)
  }
  const js=ts.transpileModule(fs.readFileSync('supabase/functions/booking_payments/index.ts','utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
  vm.runInNewContext(js,{Deno:{env:{get:k=>env[k]},serve:fn=>{handler=fn}},fetch,
    URL,URLSearchParams,Request,Response,TextEncoder,Uint8Array,Date,JSON,Number,Error,console})
  const call=(body,token='merchant')=>handler(new Request('https://example.supabase.co/functions/v1/booking_payments',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({storeId:'store',...body})}))
  return {call,calls,accounts,current:()=>current,pending:()=>pending}
}
test('replacement requires fresh readiness and keeps old account until confirmation',async()=>{
  const s=setup()
  const create={action:'create_stripe_account',country:'US',replace:true,expectedAccountId:'acct_old'}
  assert.equal((await s.call(create)).status,200)
  assert.equal(s.current().stripe_account_id,'acct_old')
  assert.equal((await s.call(create)).status,200)
  const creates=s.calls.filter(([url])=>url==='https://api.stripe.com/v1/accounts')
  assert.equal(creates.length,1)
  assert.match(creates[0][1].headers['Idempotency-Key'],/00000000-0000-4000-8000-000000000001/)
  const activate={action:'activate_stripe_account',requestId,expectedAccountId:'acct_old'}
  assert.equal((await s.call(activate)).status,409)
  s.accounts.acct_new=full('acct_new',true)
  assert.equal((await s.call(activate)).status,200)
  assert.equal(s.current().stripe_account_id,'acct_new')
})
test('invalid country and unauthenticated requests do not create accounts',async()=>{
  const s=setup()
  assert.equal((await s.call({action:'create_stripe_account',country:'XX',replace:true,expectedAccountId:'acct_old'})).status,400)
  const create={action:'create_stripe_account',country:'US',replace:true,expectedAccountId:'acct_old'}
  assert.equal((await s.call(create,'expired')).status,401)
  assert.equal((await s.call(create,'guest')).status,403)
  assert.equal(s.calls.filter(([u])=>u==='https://api.stripe.com/v1/accounts').length,0)
})

test('reselecting a country replaces only the pending request and rejects invalid IDs',async()=>{
  const s=setup()
  const create={action:'create_stripe_account',country:'US',replace:true,expectedAccountId:'acct_old'}
  assert.equal((await s.call(create)).status,200)
  assert.equal((await s.call({...create,country:'BE',expectedRequestId:'invalid'})).status,400)
  assert.equal((await s.call({...create,country:'BE',expectedRequestId:requestId})).status,200)
  assert.equal(s.current().stripe_account_id,'acct_old')
  assert.equal(s.pending().country,'BE')
  const call=s.calls.find(([u])=>u.endsWith('/rpc/ndjc_replace_pending_stripe_request'))
  assert.equal(JSON.parse(call[1].body).p_request,requestId)
})

test('account status distinguishes action needed, review and readiness without exposing identity data',async()=>{
  const s=setup()
  const create={action:'create_stripe_account',country:'US',replace:true,expectedAccountId:'acct_old'}
  assert.equal((await s.call(create)).status,200)
  const status=async()=>await (await s.call({action:'payment_accounts_status'})).json()
  s.accounts.acct_new={...full('acct_new'),requirements:{currently_due:['individual.id_number'],pending_verification:[]}}
  assert.equal((await status()).pending.progress,'needs_information')
  s.accounts.acct_new={...full('acct_new'),details_submitted:true,requirements:{
    currently_due:[],pending_verification:['individual.id_number'],disabled_reason:'requirements.pending_verification'}}
  let result=await status()
  assert.equal(result.pending.progress,'verifying')
  assert.equal(result.pending.ready,false)
  assert.equal(JSON.stringify(result).includes('individual.id_number'),false)
  s.accounts.acct_new.requirements.currently_due=['individual.verification.document']
  assert.equal((await status()).pending.progress,'needs_information')
  s.accounts.acct_new=full('acct_new',true)
  result=await status()
  assert.equal(result.pending.progress,'ready')
  assert.equal(result.pending.ready,true)
})

test('first account remains pending until explicitly confirmed',async()=>{
  const s=setup({noCurrent:true})
  assert.equal((await s.call({action:'create_stripe_account',country:'US',replace:false,expectedAccountId:null})).status,200)
  assert.equal(s.current(),null)
  assert.equal(s.pending().stripe_account_id,'acct_new')
  const activate={action:'activate_stripe_account',requestId,expectedAccountId:null}
  assert.equal((await s.call(activate)).status,409)
  s.accounts.acct_new=full('acct_new',true)
  assert.equal(s.current(),null)
  assert.equal((await s.call(activate)).status,200)
  assert.equal(s.current().stripe_account_id,'acct_new')
  assert.equal(s.pending(),null)
})
