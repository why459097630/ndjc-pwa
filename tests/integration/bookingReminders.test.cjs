const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('booking reminder leases, cancellation, retries and access @X52', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema ndjc_private;
      create schema cron;
      create schema net;
      create function cron.schedule(text, text, text) returns bigint
        language sql as 'select 1::bigint';
      create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer)
        returns bigint language sql as 'select 1::bigint';
      create table public.appointment_settings(store_id text primary key, reminder_mode text);
      create table public.appointment_requests(
        id uuid primary key, store_id text, client_id text, status text,
        booking_start_local timestamp, booking_time_zone text
      );
      create table public.push_devices(id uuid primary key, store_id text, client_id text, audience text, token text);
    `)
    const migration = readFileSync('supabase/migrations/20261217162235_booking_reminders.sql', 'utf8')
      .replace(/^create extension if not exists (pg_cron|pg_net).*;$/gm, '')
    await db.exec(migration)
    const query = async (sql, params = []) => (await db.query(sql, params)).rows
    const [{ secret }] = await query('select secret from ndjc_private.booking_reminder_config')
    await assert.rejects(query('select * from public.ndjc_claim_booking_reminders($1)', ['wrong']))
    const [privileges] = await query(`select
      has_function_privilege('anon', 'public.ndjc_claim_booking_reminders(text)', 'execute') as anon,
      has_function_privilege('service_role', 'public.ndjc_claim_booking_reminders(text)', 'execute') as worker`)
    assert.equal(privileges.anon, false)
    assert.equal(privileges.worker, true)
    await db.exec(`
      insert into appointment_settings values ('store', 'both');
      insert into appointment_requests values
        ('00000000-0000-0000-0000-000000000001', 'store', 'client', 'confirmed',
         (now() at time zone 'UTC') + interval '58 minutes', 'UTC');
      insert into push_devices values
        ('00000000-0000-0000-0000-000000000002', 'store', 'client', 'appointment_client', 'webpush:example'),
        ('00000000-0000-0000-0000-000000000003', 'store', 'other', 'appointment_client', 'other');
    `)
    const [lease] = await query('select * from public.ndjc_claim_booking_reminders($1)', [secret])
    assert.ok(lease)
    assert.equal((await query('select * from public.ndjc_claim_booking_reminders($1)', [secret])).length, 0)
    const get = () => query('select * from public.ndjc_get_booking_reminder($1, $2)', [lease.delivery_id, lease.lease_id])
    assert.equal((await get())[0].lead_minutes, 60)
    await query('select public.ndjc_finish_booking_reminder($1, $2, $3)', [lease.delivery_id, lease.lease_id, 'retry'])
    assert.equal((await get()).length, 0)
    await db.exec("update ndjc_private.booking_reminder_deliveries set next_attempt_at = now()")
    const [retry] = await query('select * from public.ndjc_claim_booking_reminders($1)', [secret])
    assert.equal(retry.delivery_id, lease.delivery_id)
    assert.notEqual(retry.lease_id, lease.lease_id)
    await db.exec("update appointment_requests set status = 'cancelled'")
    assert.equal((await query('select * from public.ndjc_get_booking_reminder($1, $2)', [retry.delivery_id, retry.lease_id])).length, 0)
    await db.exec(`update appointment_requests set status = 'confirmed', booking_start_local = booking_start_local + interval '2 minutes'`)
    assert.equal((await query('select * from public.ndjc_get_booking_reminder($1, $2)', [retry.delivery_id, retry.lease_id])).length, 0)
    const [moved] = await query('select * from public.ndjc_claim_booking_reminders($1)', [secret])
    await query('select public.ndjc_finish_booking_reminder($1, $2, $3)', [moved.delivery_id, moved.lease_id, 'sent'])
    assert.equal((await query('select * from public.ndjc_claim_booking_reminders($1)', [secret])).length, 0)
    await db.exec(`
      update appointment_requests set booking_start_local = (now() at time zone 'UTC') + interval '23 hours 58 minutes';
      update appointment_settings set reminder_mode = 'off';
    `)
    assert.equal((await query('select * from public.ndjc_claim_booking_reminders($1)', [secret])).length, 0)
    await db.exec("update appointment_settings set reminder_mode = '24h'")
    const [dayBefore] = await query('select * from public.ndjc_claim_booking_reminders($1)', [secret])
    const [dayDelivery] = await query('select * from public.ndjc_get_booking_reminder($1, $2)', [dayBefore.delivery_id, dayBefore.lease_id])
    assert.equal(dayDelivery.lead_minutes, 1440)
    await db.exec("update appointment_settings set reminder_mode = 'off'")
    assert.equal((await query('select * from public.ndjc_get_booking_reminder($1, $2)', [dayBefore.delivery_id, dayBefore.lease_id])).length, 0)
    const { readdirSync } = require('node:fs')
    const hoursMigration = readdirSync('supabase/migrations').find(name => name.endsWith('_booking_reminder_hour_options.sql'))
    await db.exec(readFileSync('supabase/migrations/' + hoursMigration, 'utf8'))
    for (const hours of Array.from({ length: 24 }, (_, i) => i + 1)) {
      await query("update appointment_settings set reminder_mode=$1", [hours + 'h'])
      await query("update appointment_requests set booking_start_local=(now() at time zone 'UTC') + make_interval(hours => $1) - interval '1 minute'", [hours])
      const [claimed] = await query('select * from public.ndjc_claim_booking_reminders($1)', [secret])
      assert.ok(claimed, hours + ' hour reminder')
      const [delivery] = await query('select * from public.ndjc_get_booking_reminder($1,$2)', [claimed.delivery_id, claimed.lease_id])
      assert.equal(delivery.lead_minutes, hours * 60)
      await query("select public.ndjc_finish_booking_reminder($1,$2,'sent')", [claimed.delivery_id, claimed.lease_id])
      assert.equal((await query('select * from public.ndjc_claim_booking_reminders($1)', [secret])).length, 0)
    }
    await assert.rejects(query("update appointment_settings set reminder_mode='25h'"))
    await assert.rejects(query("update appointment_settings set reminder_mode='0h'"))
  } finally {
    await db.close()
  }
})
