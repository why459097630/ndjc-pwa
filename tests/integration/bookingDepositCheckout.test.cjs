const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const migrations = fs.readdirSync('supabase/migrations')
const migration = suffix => fs.readFileSync('supabase/migrations/' + migrations.find(n => n.endsWith(suffix)), 'utf8')
test('checkout requires a matching quote and protects unpaid bookings @APPT-06 @APPT-07 @PAY-02 @PAY-04', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema ndjc_private; create schema cron;
      create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
      create table public.stores(store_id text primary key);
      create table public.dishes(id uuid primary key,store_id text references public.stores);
      create table public.appointment_requests(id uuid primary key, store_id text, client_id text, source_dish_id uuid,
        status text, cancelled_by text);
      create function public.can_read_public_store(text) returns boolean language sql stable as 'select true';
      create function public.can_chat_public_store(text,text) returns boolean language sql stable as 'select true';
      create function public.can_write_store(text) returns boolean language sql stable as 'select true';
      create function public.ndjc_submit_booking(p_id uuid,p jsonb) returns setof public.appointment_requests
      language plpgsql as $fn$
      declare b public.appointment_requests;
      begin
        insert into public.appointment_requests(id,store_id,client_id,source_dish_id,status)
          values(p_id,p->>'store_id',p->>'client_id',(p->>'source_dish_id')::uuid,'pending')
          on conflict do nothing;
        return query select * from public.appointment_requests where id=p_id;
      end $fn$;
      insert into stores values ('a'),('b');
      insert into dishes values ('00000000-0000-4000-8000-000000000001','a');
    `)
    await db.exec(migration('_booking_deposits_connect.sql'))
    await db.exec(migration('_booking_deposit_checkout.sql'))
    await db.exec(`
      grant usage on schema public to anon,authenticated,service_role;
      grant all on appointment_requests,stores,dishes to service_role;
      grant insert,update,select on appointment_requests to anon;
      insert into store_payment_accounts values ('a','acct_a','test',true,true,true,now());
      select ndjc_save_deposit_settings('a',true,'usd',24,'[{"dish_id":"00000000-0000-4000-8000-000000000001","amount_minor":1000}]');
      set role anon;
    `)
    const q = async (sql,args=[]) => (await db.query(sql,args)).rows
    const payload = {store_id:'a',client_id:'c',source_dish_id:'00000000-0000-4000-8000-000000000001',
      deposit_expected_minor:1000,deposit_expected_currency:'usd'}
    const quote = async (store, dish) => (await q('select ndjc_booking_deposit_quote($1,$2) as v',[store,dish]))[0].v
    assert.equal((await quote('a',payload.source_dish_id)).required,true)
    assert.equal((await quote('b',payload.source_dish_id)).required,false)
    const id='00000000-0000-4000-8000-000000000010'
    await assert.rejects(q("insert into appointment_requests(id,store_id,source_dish_id,status) values ($1,'a',$2,'pending')",
      [id,payload.source_dish_id]), /Deposit payment required/)
    await db.exec('reset role; set role service_role')
    await assert.rejects(q('select ndjc_deposit_reserve($1,$2::jsonb,$3)',[id,JSON.stringify({...payload,deposit_expected_minor:1}),'test']),/quote has changed/)
    const payment=(await q('select ndjc_deposit_reserve($1,$2::jsonb,$3) as v',[id,JSON.stringify(payload),'test']))[0].v
    assert.equal(payment.state,'awaiting')
    assert.equal((await q('select ndjc_deposit_reserve($1,$2::jsonb,$3) as v',[id,JSON.stringify(payload),'test']))[0].v.booking_id,id)
    await assert.rejects(q("update appointment_requests set status='confirmed' where id=$1",[id]),/not been paid/)
    await assert.rejects(q('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6)',[id,'acct_other','cs_1','pi_1',1000,'usd']),/mismatch/)
    assert.equal((await q('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6) as v',[id,'acct_a','cs_1','pi_1',1000,'usd']))[0].v,'paid')
    assert.equal((await q('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6) as v',[id,'acct_a','cs_1','pi_1',1000,'usd']))[0].v,'paid')
    assert.equal((await q('select count(*)::int as n from booking_deposit_payments where booking_id=$1',[id]))[0].n,1)
    assert.equal((await q('select status from appointment_requests where id=$1',[id]))[0].status,'pending')
    await q('select ndjc_save_deposit_settings($1,true,$2,$3,$4::jsonb)',
      ['a','usd',48,JSON.stringify([{ dish_id: payload.source_dish_id, amount_minor: 1000 }])])
    assert.equal((await quote('a',payload.source_dish_id)).cancel_notice_hours,48)
    assert.equal((await q('select cancel_notice_hours from booking_deposit_payments where booking_id=$1',[id]))[0].cancel_notice_hours,24)
    const id2='00000000-0000-4000-8000-000000000011'
    await q('select ndjc_deposit_reserve($1,$2::jsonb,$3)',[id2,JSON.stringify(payload),'test'])
    assert.equal((await q('select ndjc_deposit_cancel_unpaid($1) as v',[id2]))[0].v,'expired')
    assert.equal((await q('select status from appointment_requests where id=$1',[id2]))[0].status,'cancelled')
    assert.equal((await q('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6) as v',[id2,'acct_a','cs_2','pi_2',1000,'usd']))[0].v,'refund_pending')
    assert.equal((await q('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6) as v',[id2,'acct_a','cs_2','pi_2',1000,'usd']))[0].v,'refund_pending')
    await assert.rejects(q('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6)',[id2,'acct_a','cs_2','pi_2',999,'usd']),/mismatch/)
    assert.equal((await q('select count(*)::int as n from booking_deposit_payments where booking_id=$1',[id2]))[0].n,1)
    assert.equal((await q('select status from appointment_requests where id=$1',[id2]))[0].status,'cancelled')
  } finally { await db.close() }
})
