const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('PayPal sandbox migration isolates stores, reserves, settles and deduplicates refunds', async () => {
  const db = new PGlite()
  const query = async (sql, params = []) => (await db.query(sql, params)).rows
  const dish = '00000000-0000-0000-0000-000000000001'
  const booking = '00000000-0000-0000-0000-000000000002'
  const late = '00000000-0000-0000-0000-000000000003'
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema ndjc_private; create schema auth;
      create function auth.uid() returns uuid language sql as 'select null::uuid';
      create function public.can_manage_store(text) returns boolean language sql as 'select true';
      create function public.can_write_store(text) returns boolean language sql as 'select true';
      create function public.can_chat_public_store(text,text) returns boolean language sql as 'select true';
      create table stores(store_id text primary key);
      create table stripe_payment_test_stores(store_id text primary key references stores);
      create function ndjc_stripe_store_mode(text) returns text language sql stable as
        'select case when exists(select 1 from public.stripe_payment_test_stores where store_id=$1) then ''test'' else ''live'' end';
      create table dishes(id uuid primary key,store_id text,price numeric,discount_price numeric,
        booking_deposit_required boolean,booking_deposit_mode text,booking_deposit_value integer);
      create table appointment_settings(store_id text primary key,enabled boolean);
      create table store_payment_accounts(store_id text primary key,stripe_mode text,charges_enabled boolean,
        payouts_enabled boolean,details_submitted boolean);
      create table booking_deposit_settings(store_id text primary key,enabled boolean,currency text,
        cancel_notice_hours integer,default_mode text,default_value integer,updated_at timestamptz default now());
      create table appointment_requests(id uuid primary key,store_id text,client_id text,status text,cancelled_by text);
      create table booking_deposit_payments(booking_id uuid primary key references appointment_requests,
        store_id text not null,stripe_account_id text not null,stripe_mode text not null,
        amount_minor integer not null,currency text not null,cancel_notice_hours integer not null,
        state text not null,expires_at timestamptz not null,stripe_session_id text,stripe_payment_intent_id text,
        stripe_refund_id text,submitted_at timestamptz,refunded_minor integer not null default 0,
        refund_attempts integer not null default 0,refund_generation integer not null default 0,
        refund_lease_until timestamptz,notify_pending boolean not null default false,
        notify_lease_until timestamptz,cleanup_lease_until timestamptz,updated_at timestamptz default now());
      create function ndjc_private.noop() returns trigger language plpgsql as 'begin return new; end';
      create trigger ndjc_guard_payment_mode before insert on booking_deposit_payments
        for each row execute function ndjc_private.noop();
      create function ndjc_private.deposit_minor(numeric,text,text,integer) returns integer language sql immutable as
        'select case when $3=''fixed'' then $4 else round($1*100*$4/100)::integer end';
      create function ndjc_private.current_deposit(text,uuid) returns jsonb language sql as 'select null::jsonb';
      create function ndjc_save_deposit_rules(text,boolean,text,integer,text,integer,timestamptz)
        returns void language sql as 'select';
      create function ndjc_save_catalog_item(text,jsonb,text,text[]) returns boolean language sql as 'select true';
      create function ndjc_submit_booking(p_id uuid,p jsonb) returns setof appointment_requests language plpgsql as $$
      begin
        insert into public.appointment_requests(id,store_id,client_id,status)
          values(p_id,p->>'store_id',p->>'client_id','pending') on conflict do nothing;
        return query select * from public.appointment_requests where id=p_id;
      end $$;
      insert into stores values ('test'),('live');
      insert into stripe_payment_test_stores values ('test');
      insert into appointment_settings values ('test',true),('live',true);
      insert into dishes values ('${dish}','test',100,null,true,'fixed',2000);
      insert into booking_deposit_settings values ('test',true,'usd',24,'fixed',2000,now());
    `)
    await db.exec(readFileSync('supabase/migrations/20270102151808_paypal_deposit_sandbox.sql','utf8'))
    await db.exec("insert into paypal_deposit_sandbox_accounts(store_id,merchant_id,ready) values ('test','SELLER123456',true)")
    await assert.rejects(db.exec("insert into paypal_deposit_sandbox_accounts(store_id) values ('live')"))
    assert.equal((await query("select ndjc_private.paypal_sandbox_ready('live') ready"))[0].ready,false)
    const payload = { store_id:'test',client_id:'guest',source_dish_id:dish,deposit_expected_minor:2000,
      deposit_expected_currency:'usd',deposit_expected_notice_hours:24 }
    const reserve = (id, p = payload, mode = 'test') => query('select ndjc_paypal_sandbox_reserve($1,$2,$3) p',[id,p,mode])
    await assert.rejects(reserve(booking,payload,'live'))
    await assert.rejects(reserve(booking,{...payload,store_id:'live'}))
    await assert.rejects(reserve(booking,{...payload,deposit_expected_minor:1}))
    const p = (await reserve(booking))[0].p
    assert.equal(p.payment_provider,'paypal_sandbox'); assert.equal(p.stripe_mode,null)
    assert.equal((await reserve(booking))[0].p.booking_id,booking)
    await db.exec("update booking_deposit_payments set paypal_order_id='ORDER123456' where booking_id='"+booking+"'")
    const settle = (id, order, capture, time = new Date().toISOString()) => query(
      'select ndjc_paypal_apply_payment($1,$2,$3,$4,$5,$6,$7) s',[id,'SELLER123456',order,capture,2000,'usd',time])
    await assert.rejects(settle(booking,'WRONG123456','CAPTURE123456'))
    assert.equal((await settle(booking,'ORDER123456','CAPTURE123456'))[0].s,'paid')
    assert.equal((await settle(booking,'ORDER123456','CAPTURE123456'))[0].s,'paid')
    const refund = () => query('select ndjc_paypal_sync_refund($1,$2,$3,$4)',[booking,'CAPTURE123456','REFUND123456',700])
    await refund(); await refund()
    assert.equal((await query('select refunded_minor,state from booking_deposit_payments where booking_id=$1',[booking]))[0].refunded_minor,700)
    await assert.rejects(query('select ndjc_paypal_sync_refund($1,$2,$3,$4)',[booking,'CAPTURE123456','REFUND123456',800]))
    await query('select ndjc_paypal_sync_refund($1,$2,$3,$4)',[booking,'CAPTURE123456','REFUND654321',1300])
    assert.equal((await query('select state from booking_deposit_payments where booking_id=$1',[booking]))[0].state,'refunded')
    await reserve(late)
    await db.exec("update booking_deposit_payments set paypal_order_id='ORDER654321',expires_at=now()-interval '1 minute' where booking_id='"+late+"'")
    assert.equal((await settle(late,'ORDER654321','CAPTURE654321'))[0].s,'refund_pending')
    await assert.rejects(db.exec("delete from stripe_payment_test_stores where store_id='test'"))
    await db.exec('set role anon')
    await assert.rejects(query('select * from paypal_deposit_sandbox_accounts'))
    await assert.rejects(reserve('00000000-0000-0000-0000-000000000004'))
  } finally { await db.close() }
})
