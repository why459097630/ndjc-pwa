const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('Stripe account requests preserve the current destination until confirmed', async () => {
  const db = new PGlite()
  const q = async (sql, args=[]) => (await db.query(sql,args)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private;
      create table stores(store_id text primary key,service_status text);
      create table store_payment_accounts(store_id text primary key references stores, stripe_account_id text unique,
        stripe_mode text,charges_enabled boolean,payouts_enabled boolean,details_submitted boolean,
        updated_at timestamptz default now());
      insert into stores values ('a','active'),('b','active');
      insert into store_payment_accounts values ('a','acct_old','test',true,true,true,now());
    `)
    const file = readdirSync('supabase/migrations').find(x=>x.endsWith('_stripe_account_replacement.sql'))
    await db.exec(readFileSync('supabase/migrations/'+file,'utf8'))
    const cancellation = readdirSync('supabase/migrations').find(x=>x.endsWith('_stripe_account_request_cancellation.sql'))
    await db.exec(readFileSync('supabase/migrations/'+cancellation,'utf8'))
    const supersession = readdirSync('supabase/migrations').find(x=>x.endsWith('_stripe_pending_request_replacement.sql'))
    await db.exec(readFileSync('supabase/migrations/'+supersession,'utf8'))
    const review = readdirSync('supabase/migrations').find(x=>x.endsWith('_stripe_account_review_confirmation.sql'))
    await db.exec(readFileSync('supabase/migrations/'+review,'utf8'))
    const begin = async (store,country,replace,expected) => (await q(
      'select ndjc_begin_stripe_account($1,\'test\',$2,$3,$4) r',[store,country,replace,expected]))[0].r
    const attach = async (store,id,account,ready=false) => (await q(
      'select ndjc_attach_stripe_account($1,$2,$3,$4,$4,$4) r',[store,id,account,ready]))[0].r
    const finish = async (store,id,expected,activate) => q(
      'select ndjc_finish_stripe_account($1,$2,$3,\'test\',$4)',[store,id,expected,activate])
    const current = async store => (await q('select stripe_account_id id from store_payment_accounts where store_id=$1',[store]))[0]?.id
    const a = await begin('a','JP',true,'acct_old')
    assert.equal((await begin('a','JP',true,'acct_old')).id,a.id)
    await assert.rejects(begin('a','US',true,'acct_old'))
    await assert.rejects(attach('b',a.id,'acct_new'))
    assert.equal((await attach('a',a.id,'acct_new')).state,'pending')
    assert.equal(await current('a'),'acct_old')
    await assert.rejects(finish('a',a.id,'acct_wrong',true))
    await finish('a',a.id,'acct_old',true)
    assert.equal(await current('a'),'acct_new')
    assert.deepEqual((await q("select state from store_stripe_account_requests where store_id='a' order by state")).map(x=>x.state),['active','retired'])
    const b=await begin('b','US',false,null)
    assert.equal((await attach('b',b.id,'acct_b')).state,'pending')
    assert.equal(await current('b'),undefined)
    await assert.rejects(finish('b',b.id,'acct_wrong',true))
    await finish('b',b.id,null,true)
    assert.equal(await current('b'),'acct_b')
    const c=await begin('a','JP',true,'acct_new')
    await attach('a',c.id,'acct_cancel')
    await finish('a',c.id,'acct_new',false)
    assert.equal(await current('a'),'acct_new')
    const d=await begin('a','US',true,'acct_new')
    await q("select ndjc_cancel_stripe_account('a',$1,'acct_new','test')",[d.id])
    assert.equal((await attach('a',d.id,'acct_late')).state,'cancelled')
    assert.equal(await current('a'),'acct_new')
    const old = await begin('a','BE',true,'acct_new')
    await attach('a',old.id,'acct_be')
    const replace = (store,id,country,expected='acct_new') => q(
      'select ndjc_replace_pending_stripe_request($1,\'test\',$2,$3,$4) r',[store,country,expected,id])
    await assert.rejects(replace('b',old.id,'JP',null))
    await assert.rejects(replace('a',old.id,'JP','acct_wrong'))
    await assert.rejects(replace('a',old.id,'INVALID'))
    const newer=(await replace('a',old.id,'JP'))[0].r
    assert.equal(newer.state,'creating')
    assert.equal(await current('a'),'acct_new')
    await assert.rejects(replace('a',old.id,'US'))
    await assert.rejects(finish('a',old.id,'acct_new',true))
    assert.equal((await attach('a',newer.id,'acct_jp')).state,'pending')
    await finish('a',newer.id,'acct_new',true)
    assert.equal(await current('a'),'acct_jp')
    assert.equal((await q('select state from store_stripe_account_requests where id=$1',[old.id]))[0].state,'cancelled')
    const creating=await begin('a','US',true,'acct_jp')
    const next=(await replace('a',creating.id,'BE','acct_jp'))[0].r
    assert.equal((await attach('a',creating.id,'acct_late2')).state,'cancelled')
    assert.equal((await attach('a',next.id,'acct_be2')).state,'pending')
    assert.equal(await current('a'),'acct_jp')
    await db.exec("update stores set service_status='deleted' where store_id='a'")
    assert.equal((await q("select count(*)::int n from store_stripe_account_requests where store_id='a'"))[0].n,0)
    await db.exec('set role authenticated')
    await assert.rejects(begin('b','US',true,'acct_b'))
    await assert.rejects(q('select * from store_stripe_account_requests'))
  } finally { await db.close() }
})
