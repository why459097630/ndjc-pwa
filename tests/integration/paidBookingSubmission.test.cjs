const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('payment holds stay private until paid, including duplicate and late events', async () => {
  const db = new PGlite()
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
  const query = async (sql, params = []) => (await db.query(sql, params)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema ndjc_private;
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
    await reserve(2)
    assert.equal((await query('select * from ndjc_booking_deposit_summary($1,$2)', ['s', [id(2)]] )).length, 0)
    await reserve(2)
    assert.deepEqual(await visible(), [])
    assert.equal((await query('select count(*)::int n from events'))[0].n, 0)
    assert.equal((await pay(2))[0].state, 'paid')
    assert.equal((await pay(2))[0].state, 'paid')
    assert.deepEqual(await visible(), [id(2)])
    await reserve(3)
    await db.exec(`update booking_deposit_payments set state='expired' where booking_id='${id(3)}';
      update appointment_requests set status='cancelled',cancelled_by='system' where id='${id(3)}';`)
    assert.equal((await pay(3))[0].state, 'refund_pending')
    assert.deepEqual(await visible(), [id(2)])
    assert.equal((await query('select count(*)::int n from events'))[0].n, 0)
    await db.exec(`insert into appointment_requests values ('${id(4)}','s','guest','pending',null)`)
    assert.deepEqual(await visible(), [id(2), id(4)])
    assert.equal((await query('select count(*)::int n from events'))[0].n, 1)
  } finally { await db.close() }
})
