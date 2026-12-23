const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const migration = suffix => fs.readFileSync('supabase/migrations/' +
  fs.readdirSync('supabase/migrations').find(n => n.endsWith(suffix)), 'utf8')

test('confirmed policy survives changes, retries and cancellation boundaries', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema ndjc_private;
      create table stores(store_id text primary key);
      create table dishes(id uuid primary key, store_id text, amount integer, notice integer);
      create table appointment_requests(id uuid primary key, store_id text, client_id text,
        source_dish_id uuid, status text, cancelled_by text, booking_start_local timestamp,
        preferred_date date, preferred_time time, booking_time_zone text);
      create table store_payment_accounts(store_id text primary key, stripe_account_id text, stripe_mode text);
      create table booking_deposit_payments(booking_id uuid primary key, store_id text, stripe_account_id text,
        stripe_mode text, amount_minor integer, currency text, cancel_notice_hours integer, state text,
        expires_at timestamptz, refunded_minor integer default 0, notify_pending boolean default false, notify_lease_until timestamptz, refund_lease_until timestamptz, updated_at timestamptz);
      create function can_chat_public_store(text,text) returns boolean language sql as $$ select $2='guest' $$;
      create function can_write_store(text) returns boolean language sql as $$ select true $$;
      create function ndjc_private.current_deposit(text,uuid) returns jsonb language sql as $$
        select jsonb_build_object('required',true,'amount_minor',amount,'currency','usd',
          'cancel_notice_hours',notice,'available',true) from public.dishes where store_id=$1 and id=$2 $$;
      create function ndjc_submit_booking(p_id uuid,p jsonb) returns setof public.appointment_requests
      language plpgsql as $fn$
      begin
        if exists(select 1 from public.appointment_requests where id=p_id and
          (store_id<>p->>'store_id' or client_id<>p->>'client_id' or source_dish_id<>(p->>'source_dish_id')::uuid)) then
          raise exception 'Booking request ID cannot be reused';
        end if;
        insert into public.appointment_requests(id,store_id,client_id,source_dish_id,status)
          values(p_id,p->>'store_id',p->>'client_id',(p->>'source_dish_id')::uuid,'pending')
          on conflict do nothing;
        return query select * from public.appointment_requests where id=p_id;
      end $fn$;
      insert into stores values ('a');
      insert into dishes values ('00000000-0000-4000-8000-000000000001','a',1000,24);
      insert into store_payment_accounts values ('a','acct_a','test');
    `)
    await db.exec(migration('_booking_deposit_policy_confirmation.sql'))
    const refunds = migration('_booking_deposit_refunds.sql')
    await db.exec(refunds.slice(refunds.indexOf('create function ndjc_private.booking_deposit_transition()'),
      refunds.indexOf('create function ndjc_private.booking_deposit_notify()')))
    const q = async (sql, args = []) => (await db.query(sql, args)).rows
    const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
    const payload = { store_id: 'a', client_id: 'guest', source_dish_id: id(1),
      deposit_expected_minor: 1000, deposit_expected_currency: 'usd', deposit_expected_notice_hours: 24 }
    const reserve = (n, p = payload) => q('select ndjc_deposit_reserve($1,$2::jsonb,$3) as v', [id(n), JSON.stringify(p), 'test'])
    assert.equal((await reserve(10))[0].v.cancel_notice_hours, 24)
    await db.exec("update dishes set notice=48,amount=2000 where store_id='a'")
    await assert.rejects(reserve(11), /quote has changed/)
    assert.equal((await q('select count(*)::int n from appointment_requests'))[0].n, 1)
    assert.equal((await reserve(10))[0].v.cancel_notice_hours, 24)
    await assert.rejects(reserve(10, { ...payload, client_id: 'other' }), /access denied/)
    await assert.rejects(reserve(10, { ...payload, deposit_expected_notice_hours: 48 }), /quote has changed/)
    const updated = { ...payload, deposit_expected_minor: 2000, deposit_expected_notice_hours: 48 }
    assert.equal((await reserve(11, updated))[0].v.cancel_notice_hours, 48)
    await db.exec(`update booking_deposit_payments set state='paid';
      update appointment_requests set booking_start_local=(now() at time zone 'UTC') + interval '36 hours',
        booking_time_zone='UTC';`)
    await q("update appointment_requests set status='cancelled',cancelled_by='customer' where id=$1", [id(10)])
    await q("update appointment_requests set status='cancelled',cancelled_by='customer' where id=$1", [id(11)])
    assert.deepEqual((await q('select state from booking_deposit_payments order by booking_id')).map(r => r.state),
      ['refund_pending', 'retained'])
    await reserve(12, updated)
    await db.exec("update booking_deposit_payments set state='paid' where state='awaiting'")
    await q("update appointment_requests set status='cancelled',cancelled_by='merchant' where id=$1", [id(12)])
    assert.equal((await q('select state from booking_deposit_payments where booking_id=$1', [id(12)]))[0].state, 'refund_pending')
    await db.exec("update dishes set notice=0,amount=1000 where store_id='a'")
    await assert.rejects(reserve(13, { ...payload, deposit_expected_notice_hours: undefined }), /quote has changed/)
  } finally { await db.close() }
})
