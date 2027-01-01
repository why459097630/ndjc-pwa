const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const migrations = fs.readdirSync('supabase/migrations')
const migration = suffix => fs.readFileSync('supabase/migrations/' + migrations.find(n => n.endsWith(suffix)), 'utf8')
test('deposit cancellation, refund retries and external refunds stay isolated @PAY-04 @MYBOOK-02 @MYBOOK-03 @MYBOOK-05 @BOOKADMIN-04 @BOOKSET-04', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema ndjc_private; create schema cron; create schema vault;
      create table vault.decrypted_secrets(name text,decrypted_secret text);
      create function vault.create_secret(text,text) returns uuid language plpgsql as $$
        begin insert into vault.decrypted_secrets values($2,$1); return gen_random_uuid(); end $$;
      create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
      create table public.stores(store_id text primary key);
      create table public.dishes(id uuid primary key,store_id text references public.stores);
      create table public.appointment_requests(id uuid primary key, store_id text, client_id text, source_dish_id uuid,
        status text,cancelled_by text,booking_start_local timestamp,booking_time_zone text,preferred_date date,preferred_time time);
      create function public.can_read_public_store(text) returns boolean language sql stable as 'select true';
      create function public.can_chat_public_store(text,text) returns boolean language sql stable as 'select false';
      create function public.can_manage_store(text) returns boolean language sql stable as 'select false';
      create function public.can_write_store(text) returns boolean language sql stable as 'select true';
      create function public.ndjc_submit_booking(p_id uuid,p jsonb) returns setof public.appointment_requests
      language plpgsql as $fn$ begin return; end $fn$;
    `)
    await db.exec(migration('_booking_deposits_connect.sql'))
    await db.exec(migration('_booking_deposit_checkout.sql'))
    await db.exec(migration('_booking_deposit_refunds.sql'))
    const q = async (sql, args=[]) => (await db.query(sql,args)).rows
    const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0')
    await db.exec("insert into stores values ('a'),('b')")
    for (let n=1;n<=4;n++) {
      await q("insert into appointment_requests(id,store_id,client_id,status,booking_start_local,booking_time_zone) values ($1,'a','c','pending',now() at time zone 'UTC' + ($2::int || ' hours')::interval,'UTC')",[id(n),n===2?1:48])
      await q("insert into booking_deposit_payments(booking_id,store_id,stripe_account_id,stripe_mode,amount_minor,currency,cancel_notice_hours,state,expires_at,stripe_payment_intent_id) values ($1,'a','acct','test',1000,'usd',24,'paid',now(),$2)",[id(n),'pi_'+n])
    }
    await q("update appointment_requests set status='cancelled',cancelled_by='customer' where id=$1",[id(1)])
    await q("update appointment_requests set status='cancelled',cancelled_by='customer' where id=$1",[id(2)])
    await q("update appointment_requests set status='cancelled',cancelled_by='merchant' where id=$1",[id(3)])
    const state = async n => (await q('select state from booking_deposit_payments where booking_id=$1',[id(n)]))[0].state
    assert.equal(await state(1),'refund_pending')
    assert.equal(await state(2),'retained')
    assert.equal(await state(3),'refund_pending')
    assert.equal((await q("select * from ndjc_claim_deposit_refunds()")).length,2)
    assert.equal((await q("select * from ndjc_claim_deposit_refunds()")).length,0)
    await q("select ndjc_deposit_refund_result($1,'re_1','succeeded')",[id(1)])
    assert.equal(await state(1),'refunded')
    await q("select ndjc_deposit_refund_result($1,null,'transport_error')",[id(3)])
    assert.equal(await state(3),'refund_pending')
    await q("select ndjc_deposit_sync_refund('acct','pi_4',250)")
    assert.equal(await state(4),'partially_refunded')
    await q("select ndjc_deposit_sync_refund('acct','pi_4',250)")
    assert.equal((await q('select refunded_minor from booking_deposit_payments where booking_id=$1',[id(4)]))[0].refunded_minor,250)
    await q("select ndjc_deposit_sync_refund('other','pi_4',1000)")
    assert.equal(await state(4),'partially_refunded')
    assert.equal((await q("select ndjc_retry_deposit_refund('b',$1) as ok",[id(3)]))[0].ok,false)
    await q("update booking_deposit_payments set refund_attempts=9 where booking_id=$1",[id(3)])
    await q("select ndjc_deposit_refund_result($1,null,'transport_error')",[id(3)])
    assert.equal(await state(3),'refund_failed')
    assert.equal((await q("select ndjc_retry_deposit_refund('a',$1) as ok",[id(3)]))[0].ok,true)
    assert.equal(await state(3),'refund_pending')
    // The saved notice is a refund threshold, not a prohibition on cancellation.
    for (const [n, seconds, expected] of [[5, 86401, 'refund_pending'], [6, 86399, 'retained']]) {
      await q("insert into appointment_requests(id,store_id,client_id,status,booking_start_local,booking_time_zone) values ($1,'a','c','pending',(now() at time zone 'UTC') + ($2::int || ' seconds')::interval,'UTC')", [id(n), seconds])
      await q("insert into booking_deposit_payments(booking_id,store_id,stripe_account_id,stripe_mode,amount_minor,currency,cancel_notice_hours,state,expires_at,stripe_payment_intent_id) values ($1,'a','acct','test',1000,'usd',24,'paid',now(),$2)", [id(n), 'pi_' + n])
      await q("update appointment_requests set status='cancelled',cancelled_by='customer' where id=$1", [id(n)])
      assert.equal(await state(n), expected)
    }
    for (const [n, status, expected] of [[7, 'no_show', 'retained'], [8, 'completed', 'paid']]) {
      await q("insert into appointment_requests(id,store_id,client_id,status,booking_start_local,booking_time_zone) values ($1,'a','c','confirmed',(now() at time zone 'UTC') + interval '48 hours','UTC')", [id(n)])
      await q("insert into booking_deposit_payments(booking_id,store_id,stripe_account_id,stripe_mode,amount_minor,currency,cancel_notice_hours,state,expires_at,stripe_payment_intent_id) values ($1,'a','acct','test',1000,'usd',24,'paid',now(),$2)", [id(n), 'pi_' + n])
      await q("update appointment_requests set status=$2 where id=$1", [id(n), status])
      assert.equal(await state(n), expected)
    }
    // A reschedule changes the start used for the deadline, while the saved notice stays 24h.
    for (const [n, initialHours, movedHours, expected] of [[9, 48, 1, 'retained'], [10, 1, 48, 'refund_pending']]) {
      await q("insert into appointment_requests(id,store_id,client_id,status,booking_start_local,booking_time_zone) values ($1,'a','c','confirmed',(now() at time zone 'UTC') + make_interval(hours => $2::int),'UTC')", [id(n), initialHours])
      await q("insert into booking_deposit_payments(booking_id,store_id,stripe_account_id,stripe_mode,amount_minor,currency,cancel_notice_hours,state,expires_at,stripe_payment_intent_id) values ($1,'a','acct','test',1000,'usd',24,'paid',now(),$2)", [id(n), 'pi_' + n])
      await q("update appointment_requests set booking_start_local=(now() at time zone 'UTC') + make_interval(hours => $2::int) where id=$1", [id(n), movedHours])
      await q("update appointment_requests set status='cancelled',cancelled_by='customer' where id=$1", [id(n)])
      assert.equal(await state(n), expected)
      assert.equal((await q('select cancel_notice_hours from booking_deposit_payments where booking_id=$1', [id(n)]))[0].cancel_notice_hours, 24)
    }
    // The merchant status guard must preserve the paid cancellation refund transition.
    await db.exec('alter table appointment_requests add column employee_id uuid')
    await db.exec(migration('_merchant_booking_status_policy.sql'))
    await q("insert into appointment_requests(id,store_id,client_id,status,booking_start_local,booking_time_zone) values ($1,'a','c','confirmed',(now() at time zone 'UTC') - interval '1 hour','UTC')", [id(11)])
    await q("insert into booking_deposit_payments(booking_id,store_id,stripe_account_id,stripe_mode,amount_minor,currency,cancel_notice_hours,state,expires_at,stripe_payment_intent_id) values ($1,'a','acct','test',1000,'usd',24,'paid',now(),$2)", [id(11), 'pi_11'])
    await q("update appointment_requests set status='cancelled',cancelled_by='merchant' where id=$1", [id(11)])
    assert.equal(await state(11), 'refund_pending')
    await db.exec('grant usage on schema public to anon; set role anon')
    await assert.rejects(q('select * from ndjc_claim_deposit_refunds()'),/permission denied/)
    assert.equal((await q("select * from ndjc_booking_deposit_summary('a',$1::uuid[])",[[id(1)]] )).length,0)
  } finally { await db.close() }
})
