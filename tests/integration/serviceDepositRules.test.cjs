const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('service deposit migration preserves fixed rules and computes trusted quotes', async () => {
  const db = new PGlite()
  const query = async (sql, args = []) => (await db.query(sql, args)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private; create schema auth;
      create function auth.uid() returns uuid language sql as 'select null::uuid';
      create function public.can_read_public_store(text) returns boolean language sql as 'select true';
      create function public.can_manage_store(text) returns boolean language sql as 'select true';
      create function public.can_write_store(text) returns boolean language sql as 'select true';
      create function public.can_chat_public_store(text,text) returns boolean language sql as 'select true';
      create table dishes(id uuid primary key,store_id text,price numeric,discount_price numeric,
        hidden boolean default false,booking_deposit_required boolean default false,booking_deposit_amount_set boolean default false);
      create table appointment_settings(store_id text primary key, enabled boolean);
      create table store_payment_accounts(store_id text primary key,stripe_account_id text,stripe_mode text,
        charges_enabled boolean,payouts_enabled boolean,details_submitted boolean);
      create table booking_deposit_settings(store_id text primary key,enabled boolean,currency text,
        cancel_notice_hours integer,updated_at timestamptz default now());
      create table booking_deposit_services(store_id text,dish_id uuid,amount_minor integer);
      create table appointment_requests(id uuid primary key);
      create table booking_deposit_payments(booking_id uuid primary key,store_id text,stripe_account_id text,
        stripe_mode text,amount_minor integer,currency text,cancel_notice_hours integer,state text,expires_at timestamptz);
      create function ndjc_private.noop() returns trigger language plpgsql as 'begin return new; end';
      create trigger ndjc_derive_item_deposit_amount before update on dishes for each row execute function ndjc_private.noop();
      create trigger ndjc_sync_item_deposit_amount after insert on booking_deposit_services for each row execute function ndjc_private.noop();
      create function ndjc_save_deposit_amount(text,uuid,integer,timestamptz) returns void language sql as 'select';
      create function ndjc_save_deposit_globals(text,boolean,text,integer,timestamptz) returns void language sql as 'select';
      create function ndjc_save_catalog_item(text,jsonb,text,text[]) returns boolean language sql as 'select true';
      create function ndjc_booking_deposit_quote(text,uuid) returns jsonb language sql as 'select null::jsonb';
      create function ndjc_deposit_reserve(uuid,jsonb,text) returns jsonb language sql as 'select null::jsonb';
      create function ndjc_submit_booking(uuid,jsonb) returns setof appointment_requests language sql as 'select * from appointment_requests';
      insert into dishes values ('00000000-0000-0000-0000-000000000001','a',100,80,false,true,false);
      insert into booking_deposit_services values ('a','00000000-0000-0000-0000-000000000001',1500);
      insert into booking_deposit_settings values ('a',true,'usd',24,now());
      insert into appointment_settings values ('a',true);
      insert into store_payment_accounts values ('a','acct','test',true,true,true);
    `)
    const file = readdirSync('supabase/migrations').find(x => x.endsWith('_service_deposit_rules.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    const alignment = readdirSync('supabase/migrations').find(x => x.endsWith('_align_deposit_booking_defaults.sql'))
    await db.exec(readFileSync('supabase/migrations/' + alignment, 'utf8'))
    const quote = async () => (await query("select ndjc_booking_deposit_quote('a','00000000-0000-0000-0000-000000000001') q"))[0].q
    assert.equal((await quote()).amount_minor, 1500)
    await db.exec("update dishes set booking_deposit_mode='percent',booking_deposit_value=25")
    assert.equal((await quote()).amount_minor, 2000)
    await db.exec("update dishes set booking_deposit_mode='default',booking_deposit_value=null; update booking_deposit_settings set default_mode='percent',default_value=50")
    assert.equal((await quote()).amount_minor, 4000)
    await db.exec("update dishes set booking_deposit_mode='fixed',booking_deposit_value=9000")
    assert.equal((await quote()).available, false)
    assert.equal((await query("select ndjc_private.deposit_minor(99,'jpy','percent',50) n"))[0].n, 50)
    await assert.rejects(query("select ndjc_save_deposit_rules('a',true,'usd',24,'percent',101,(select updated_at from booking_deposit_settings where store_id='a'))"))
    await db.exec("update appointment_settings set enabled=false")
    await assert.rejects(query("select ndjc_save_deposit_rules('a',true,'usd',24,'percent',20,(select updated_at from booking_deposit_settings where store_id='a'))"))
    await db.exec('set role authenticated')
    await assert.rejects(query("select ndjc_save_deposit_rules('a',false,'usd',24,'fixed',2000,null)"))
  } finally { await db.close() }
})
