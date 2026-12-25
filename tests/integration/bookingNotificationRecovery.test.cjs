const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const migration = name => fs.readFileSync('supabase/migrations/' + name, 'utf8')

test('booking notification survives queue failure and late reminders are deduplicated', async () => {
  const db = new PGlite()
  const q = async (sql, args = []) => (await db.query(sql, args)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private; create schema cron; create schema net;
      create function cron.schedule(text,text,text) returns int language sql as $$ select 1 $$;
      create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int)
        returns int language sql as $$ select 1 $$;
      create table ndjc_private.announcement_push_config(singleton boolean,secret text,endpoint text);
      insert into ndjc_private.announcement_push_config values(true,'secret','https://abc.supabase.co/functions/v1/announcement_push_worker');
      create table chat_messages(id text,store_id text,conversation_id text,client_id text,role text);
      create table push_devices(id uuid primary key,token text,store_id text,audience text,client_id text,
        conversation_id text,app_environment text,app_origin text,last_seen_at timestamptz);
      create table booking_deposit_payments(booking_id uuid,submitted_at timestamptz,state text,cancel_notice_hours int);
      create table appointment_settings(store_id text primary key,reminder_mode text);
      create table appointment_requests(id uuid primary key,store_id text,client_id text,status text,cancelled_by text,
        preferred_date text,preferred_time text,booking_start_local timestamp,booking_time_zone text,updated_at timestamptz);
    `)
    await db.exec(migration('20261220154838_durable_chat_booking_push.sql'))
    await db.exec(migration('20261217162235_booking_reminders.sql').replace(/^create extension if not exists (pg_cron|pg_net).*;$/gm,''))
    await db.exec(migration('20261225151423_booking_notification_recovery.sql'))
    await db.exec(`
      drop trigger ndjc_booking_activity_push on appointment_requests;
      create trigger ndjc_booking_activity_push after insert or update of status,preferred_date,preferred_time
        on appointment_requests for each row execute function ndjc_private.on_booking_activity_push();
      update ndjc_private.activity_push_config set enabled=true;
      set request.headers='{"origin":"https://store.example"}';
      insert into appointment_settings values ('a','1h');
      insert into push_devices values
        ('00000000-0000-4000-8000-000000000001','guest-token','a','appointment_client','guest',null,'production',null,now()),
        ('00000000-0000-4000-8000-000000000002','other-token','b','appointment_client','guest',null,'production',null,now());
      create function fail_delivery() returns trigger language plpgsql as $$ begin raise exception 'queue offline'; end $$;
      create trigger fail_delivery before insert on ndjc_private.activity_push_deliveries
        for each row execute function fail_delivery();
      insert into appointment_requests values ('00000000-0000-4000-8000-000000000003','a','guest',
        'confirmed',null,'2030-01-01','10:00',(now() at time zone 'UTC')+interval '30 minutes','UTC',now());
      update appointment_requests set preferred_date='2030-01-02',preferred_time='11:00',updated_at=clock_timestamp();
    `)
    const [pending] = await q('select count(*)::int n from ndjc_private.booking_push_outbox where dispatched_at is null')
    assert.equal(pending.n,1)
    assert.equal((await q("select ndjc_activity_push_queued(event_key,'production') q from ndjc_private.booking_push_outbox"))[0].q,true)
    assert.equal((await q('select count(*)::int n from ndjc_private.activity_push_events'))[0].n,0)
    await db.exec('drop trigger fail_delivery on ndjc_private.activity_push_deliveries; update ndjc_private.booking_push_outbox set next_attempt_at=now(); select ndjc_private.retry_booking_push_outbox(); select ndjc_private.retry_booking_push_outbox();')
    assert.equal((await q('select count(*)::int n from ndjc_private.activity_push_events'))[0].n,1)
    assert.equal((await q('select count(*)::int n from ndjc_private.activity_push_deliveries'))[0].n,1)
    await db.exec('update appointment_requests set booking_start_local=(now() at time zone \'UTC\')+interval \'20 minutes\';')
    const [{ secret }] = await q('select secret from ndjc_private.booking_reminder_config')
    const [lease] = await q('select * from ndjc_claim_booking_reminders($1)',[secret])
    assert.ok(lease, 'overdue 1h reminder is recovered before appointment start')
    await q("select ndjc_finish_booking_reminder($1,$2,'sent')",[lease.delivery_id,lease.lease_id])
    assert.equal((await q('select * from ndjc_claim_booking_reminders($1)',[secret])).length,0)
    await db.exec("update appointment_requests set status='cancelled';")
    assert.equal((await q('select * from ndjc_claim_booking_reminders($1)',[secret])).length,0)
  } finally { await db.close() }
})
