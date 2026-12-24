const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('unpaid holds are visible only to their guest and repeated payment application is idempotent @PAY-04', async () => {
  const db = new PGlite()
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
  const query = async (sql, params = []) => (await db.query(sql, params)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema ndjc_private; grant usage on schema ndjc_private to anon,authenticated,service_role;
      create schema auth; grant usage on schema auth to anon,authenticated;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$ select '{"is_anonymous":true}'::jsonb $$;
      create table appointment_requests(id uuid primary key,store_id text,client_id text,status text,cancelled_by text);
      alter table appointment_requests enable row level security;
      create policy visible on appointment_requests for select to anon,authenticated using (true);
      grant select on appointment_requests to anon,authenticated;
      create table booking_deposit_payments(booking_id uuid primary key,store_id text,stripe_account_id text,
        stripe_mode text,amount_minor integer,currency text,cancel_notice_hours integer,state text,
        expires_at timestamptz,stripe_session_id text,stripe_payment_intent_id text,refunded_minor integer default 0,updated_at timestamptz default now());
      create table store_payment_accounts(store_id text primary key,stripe_account_id text,stripe_mode text);
      create table dishes(id uuid primary key,store_id text);
      create table events(k text);
      create function can_chat_public_store(text,text) returns boolean language sql as $$ select $2='guest' $$;
      create function can_manage_store(text) returns boolean language sql as $$ select true $$;
      create function can_write_store(text) returns boolean language sql as $$ select true $$;
      create function ndjc_private.current_deposit(text,uuid) returns jsonb language sql as $$
        select '{"required":true,"available":true,"amount_minor":1000,"currency":"usd","cancel_notice_hours":24}'::jsonb $$;
      create function ndjc_private.enqueue_activity_push(text,text,jsonb,text[],text,text) returns void
        language sql as $$ insert into public.events values ($1) $$;
      create function ndjc_submit_booking(p_id uuid,p jsonb) returns setof appointment_requests language plpgsql as $$
      begin
        insert into public.appointment_requests values(p_id,p->>'store_id',p->>'client_id','pending',null) on conflict do nothing;
        return query select * from public.appointment_requests where id=p_id;
      end $$;
      insert into store_payment_accounts values ('s','acct','test');
    `)
    const dir = 'supabase/migrations'
    const file = fs.readdirSync(dir).find(n => n.endsWith('_paid_booking_submission.sql'))
    await db.exec(fs.readFileSync(dir + '/' + file, 'utf8'))
    const reads = fs.readdirSync(dir).find(n => n.endsWith('_submitted_booking_read_paths.sql'))
    await db.exec(fs.readFileSync(dir + '/' + reads, 'utf8'))
    const privatePredicate = fs.readdirSync(dir).find(n => n.endsWith('_private_booking_submission_predicate.sql'))
    await db.exec(fs.readFileSync(dir + '/' + privatePredicate, 'utf8'))
    const v2 = fs.readdirSync(dir).find(n => n.endsWith('_enforce_booking_cancel_and_announcement_rules.sql'))
    const v2sql = fs.readFileSync(dir + '/' + v2, 'utf8')
    await db.exec(v2sql.slice(v2sql.indexOf('create function public.ndjc_booking_deposit_summary_v2'),
      v2sql.indexOf('-- Published content is immutable.')))
    const recovery = fs.readdirSync(dir).find(n => n.endsWith('_recover_unpaid_booking_holds.sql'))
    await db.exec(fs.readFileSync(dir + '/' + recovery, 'utf8'))
    const checkout = fs.readFileSync(dir + '/20261218072931_booking_deposit_checkout.sql', 'utf8')
    await db.exec(checkout.slice(checkout.indexOf('create function public.ndjc_deposit_cancel_unpaid')))
    await db.exec(`create trigger push after insert or update of status on appointment_requests
      for each row execute function ndjc_private.on_booking_activity_push();`)
    const payload = JSON.stringify({ store_id: 's', client_id: 'guest', source_dish_id: id(1),
      deposit_expected_minor: 1000, deposit_expected_currency: 'usd', deposit_expected_notice_hours: 24 })
    const reserve = n => query('select ndjc_deposit_reserve($1,$2::jsonb,$3) as p', [id(n), payload, 'test'])
    const pay = n => query('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6) as state',
      [id(n), 'acct', 'cs' + n, 'pi' + n, 1000, 'usd'])
    const visible = async () => {
      await db.exec('set role authenticated')
      try { return (await query('select id from appointment_requests order by id')).map(r => r.id) }
      finally { await db.exec('reset role') }
    }

    // Guest identity is a UUID in production.
    const guestPayload = JSON.stringify({ ...JSON.parse(payload), client_id: id(90) })
    await db.exec('create or replace function can_chat_public_store(text,text) returns boolean language sql as $$ select $2 is not null $$')
    const reserveGuest = n => query('select ndjc_deposit_reserve($1,$2::jsonb,$3) as p', [id(n), guestPayload, 'test'])
    await reserveGuest(2)
    const hold = (await query('select * from booking_deposit_payments where booking_id=$1', [id(2)]))[0]
    assert.ok(Math.abs(new Date(hold.expires_at).getTime() - Date.now() - 600000) < 10000)
    assert.ok(new Date(hold.stripe_expires_at) > new Date(hold.expires_at))
    await reserveGuest(2)
    const visibleAs = async uid => {
      await db.exec("select set_config('test.uid','" + uid + "',false); set role authenticated")
      try { return (await query('select id from appointment_requests order by id')).map(r => r.id) }
      finally { await db.exec('reset role') }
    }
    assert.deepEqual(await visibleAs(id(91)), [])
    assert.deepEqual(await visibleAs(id(90)), [id(2)])
    await db.exec("select set_config('test.uid','" + id(90) + "',false); set role authenticated")
    try {
      assert.equal((await query('select * from ndjc_booking_deposit_summary_v3($1,$2)', ['s',[id(2)]]))[0].state, 'awaiting')
    } finally { await db.exec('reset role') }
    await db.exec("select set_config('test.uid','" + id(91) + "',false); set role authenticated")
    try { assert.equal((await query('select * from ndjc_booking_deposit_summary_v3($1,$2)', ['s',[id(2)]])).length, 0) }
    finally { await db.exec('reset role') }
    const payV2 = (n, at) => query('select ndjc_deposit_apply_payment_v2($1,$2,$3,$4,$5,$6,$7) as state',
      [id(n),'acct','cs'+n,'pi'+n,1000,'usd',at])
    const paidAt = new Date().toISOString()
    assert.equal((await payV2(2, paidAt))[0].state, 'paid')
    assert.equal((await payV2(2, paidAt))[0].state, 'paid')
    const replayedPayment = await query('select state,stripe_session_id,stripe_payment_intent_id from booking_deposit_payments where booking_id=$1', [id(2)])
    assert.deepEqual(replayedPayment, [{ state: 'paid', stripe_session_id: 'cs2', stripe_payment_intent_id: 'pi2' }])
    assert.equal((await query('select count(*)::int as n from booking_deposit_payments where booking_id=$1', [id(2)]))[0].n, 1)
    assert.equal((await query('select ndjc_deposit_cancel_unpaid($1) as state', [id(2)]))[0].state, 'paid')
    await assert.rejects(query('select ndjc_deposit_apply_payment_v2($1,$2,$3,$4,$5,$6,$7)',
      [id(2),'other-account','cs2','pi2',1000,'usd',paidAt]), /Payment details mismatch/)
    assert.deepEqual(await visibleAs(id(91)), [id(2)])
    await reserveGuest(3)
    await db.exec("update booking_deposit_payments set expires_at=now()-interval '1 minute',stripe_session_id='cs3' where booking_id='" + id(3) + "'")
    assert.equal((await query('select * from ndjc_claim_expired_deposit_holds()')).length, 1)
    assert.equal((await query('select * from ndjc_claim_expired_deposit_holds()')).length, 0)
    assert.equal((await query('select ndjc_expire_booking_deposits() as n'))[0].n, 0)
    assert.equal((await payV2(3, new Date().toISOString()))[0].state, 'refund_pending')
    assert.deepEqual(await visibleAs(id(90)), [id(2)])
    await reserveGuest(4)
    assert.equal((await query('select ndjc_deposit_cancel_unpaid($1) as state', [id(4)]))[0].state, 'expired')
    assert.equal((await payV2(4, new Date().toISOString()))[0].state, 'refund_pending')
    await reserveGuest(5)
    await db.exec("update booking_deposit_payments set expires_at=now()-interval '1 minute' where booking_id='" + id(5) + "'")
    const beforeDeadline = new Date(Date.now() - 120000).toISOString()
    assert.equal((await payV2(5, beforeDeadline))[0].state, 'paid')
  } finally { await db.close() }
})
