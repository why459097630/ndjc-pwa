const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { Client } = require('pg')

test('concurrent policy writes and duplicate checkout serialize in PostgreSQL', {
  skip: !process.env.NDJC_TEST_POSTGRES_URL
}, async () => {
  const url = new URL(process.env.NDJC_TEST_POSTGRES_URL)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.pathname === '/postgres',
    'Use a disposable local PostgreSQL instance with the postgres database')
  const admin = new Client({ connectionString: url.toString() })
  const name = 'ndjc_test_' + require('node:crypto').randomBytes(8).toString('hex')
  const clients = []
  await admin.connect()
  let created = false
  try {
    await admin.query(`create database "${name}"`)
    created = true
    await admin.query(`do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
    end $$`)
    url.pathname = '/' + name
    for (let i = 0; i < 3; i++) {
      const c = new Client({ connectionString: url.toString() })
      await c.connect()
      clients.push(c)
    }
    const [writer, checkout, observer] = clients
    await writer.query(`
      create schema ndjc_private;
      create table dishes(id uuid primary key,store_id text,amount integer,notice integer);
      create table appointment_requests(id uuid primary key,store_id text,client_id text,source_dish_id uuid,
        status text default 'pending',cancelled_by text);
      create table store_payment_accounts(store_id text primary key,stripe_account_id text,stripe_mode text);
      create table booking_deposit_payments(booking_id uuid primary key,store_id text,stripe_account_id text,
        stripe_mode text,amount_minor integer,currency text,cancel_notice_hours integer,state text,expires_at timestamptz,
        stripe_session_id text,stripe_payment_intent_id text,updated_at timestamptz default now());
      create function can_chat_public_store(text,text) returns boolean language sql as $$ select $2='guest' $$;
      create function can_write_store(text) returns boolean language sql as $$ select true $$;
      create function ndjc_private.current_deposit(text,uuid) returns jsonb language sql as $$
        select jsonb_build_object('required',true,'amount_minor',amount,'currency','usd',
          'cancel_notice_hours',notice,'available',true) from public.dishes where store_id=$1 and id=$2 $$;
      create function ndjc_submit_booking(p_id uuid,p jsonb) returns setof public.appointment_requests
      language plpgsql as $fn$ begin
        insert into public.appointment_requests(id,store_id,client_id,source_dish_id) values(p_id,p->>'store_id',p->>'client_id',(p->>'source_dish_id')::uuid)
          on conflict do nothing;
        return query select * from public.appointment_requests where id=p_id and store_id=p->>'store_id' and client_id=p->>'client_id';
      end $fn$;
      insert into dishes values ('00000000-0000-4000-8000-000000000001','a',1000,24);
      insert into store_payment_accounts values ('a','acct_a','test');
    `)
    const file = fs.readdirSync('supabase/migrations').find(n => n.endsWith('_booking_deposit_policy_confirmation.sql'))
    await writer.query(fs.readFileSync('supabase/migrations/' + file, 'utf8'))
    const migrations = fs.readdirSync('supabase/migrations')
    const submission = migrations.find(n => n.endsWith('_paid_booking_submission.sql'))
    await writer.query(fs.readFileSync('supabase/migrations/' + submission, 'utf8'))
    const checkoutSql = fs.readFileSync('supabase/migrations/20261218072931_booking_deposit_checkout.sql', 'utf8')
    await writer.query(checkoutSql.slice(checkoutSql.indexOf('create function public.ndjc_deposit_cancel_unpaid')))

    const payload = { store_id: 'a', client_id: 'guest', source_dish_id: '00000000-0000-4000-8000-000000000001',
      deposit_expected_minor: 1000, deposit_expected_currency: 'usd', deposit_expected_notice_hours: 24 }
    const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
    const reserve = (c, n, p) => c.query('select ndjc_deposit_reserve($1,$2::jsonb,$3) as v', [id(n), JSON.stringify(p), 'test'])
    const pid = (await checkout.query('select pg_backend_pid() as pid')).rows[0].pid
    await writer.query('begin')
    await writer.query("select pg_advisory_xact_lock(hashtextextended('deposit-settings:a',0))")
    await writer.query("update dishes set notice=48 where store_id='a'")
    const pending = reserve(checkout, 10, payload).then(value => ({ value }), error => ({ error }))
    let waiting = false
    for (let i = 0; i < 100; i++) {
      const r = await observer.query('select wait_event from pg_stat_activity where pid=$1', [pid])
      if (r.rows[0]?.wait_event === 'advisory') { waiting = true; break }
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    assert.ok(waiting, 'checkout must wait for the policy writer')
    await writer.query('commit')
    assert.match((await pending).error?.message || '', /quote has changed/)
    assert.equal((await observer.query('select count(*)::int n from appointment_requests')).rows[0].n, 0)
    const updated = { ...payload, deposit_expected_notice_hours: 48 }
    const results = await Promise.all([reserve(writer, 11, updated), reserve(checkout, 11, updated)])
    assert.equal(results[0].rows[0].v.booking_id, results[1].rows[0].v.booking_id)
    assert.equal((await observer.query('select count(*)::int n from booking_deposit_payments')).rows[0].n, 1)
    await writer.query('begin')
    await reserve(writer, 12, updated)
    const write = checkout.query("select pg_advisory_xact_lock(hashtextextended('deposit-settings:a',0))")
    await writer.query('commit')
    await write
    await checkout.query('begin')
    await checkout.query("select pg_advisory_xact_lock(hashtextextended('deposit-settings:a',0))")
    await checkout.query("update dishes set notice=72 where store_id='a'")
    await checkout.query('commit')
    assert.equal((await reserve(writer, 12, updated)).rows[0].v.cancel_notice_hours, 48)
    assert.equal((await reserve(writer, 13, { ...updated, deposit_expected_notice_hours: 72 })).rows[0].v.cancel_notice_hours, 72)
    // A late payment must refund if cancellation won the store lock.
    await writer.query('begin')
    await writer.query('select ndjc_deposit_cancel_unpaid($1)', [id(13)])
    const late = checkout.query('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6) as state',
      [id(13), 'acct_a', 'cs13', 'pi13', 1000, 'usd'])
    await writer.query('commit')
    assert.equal((await late).rows[0].state, 'refund_pending')
    // If payment wins, cancellation must leave the submitted booking intact.
    const latest = { ...updated, deposit_expected_notice_hours: 72 }
    await reserve(writer, 14, latest)
    await writer.query('begin')
    await writer.query('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6)', [id(14), 'acct_a', 'cs14', 'pi14', 1000, 'usd'])
    const cancel = checkout.query('select ndjc_deposit_cancel_unpaid($1) as state', [id(14)])
    await writer.query('commit')
    assert.equal((await cancel).rows[0].state, 'paid')
    assert.equal((await observer.query('select submitted_at is not null as submitted from booking_deposit_payments where booking_id=$1', [id(14)])).rows[0].submitted, true)

  } finally {
    for (const c of clients) { await c.query('rollback').catch(() => {}); await c.end() }
    if (created) await admin.query(`drop database "${name}"`)
    await admin.end()
  }
})
