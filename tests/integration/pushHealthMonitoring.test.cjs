const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('push health opens and resolves private incidents without exposing recipients', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private; create schema cron;
      create table cron.job(jobid int, jobname text, active boolean);
      create table cron.job_run_details(jobid int,status text,start_time timestamptz);
      create function cron.schedule(text,text,text) returns bigint language sql as $$ select 1::bigint $$;
      create table ndjc_private.activity_push_deliveries(id uuid, lease_id uuid, state text,
        attempts int, next_attempt_at timestamptz, last_status int, lease_until timestamptz);
      create table ndjc_private.announcement_push_deliveries(like ndjc_private.activity_push_deliveries);
      create table ndjc_private.booking_reminder_deliveries(id uuid, lease_id uuid, state text,
        attempts int, next_attempt_at timestamptz, lease_until timestamptz);
      create table ndjc_private.booking_push_outbox(dispatched_at timestamptz,next_attempt_at timestamptz);
      insert into cron.job values (1,'ndjc_activity_push',true),(2,'ndjc_announcement_push',true),
        (3,'ndjc_booking_push_outbox',true),(4,'ndjc_booking_reminders',true);
      insert into cron.job_run_details select jobid,'succeeded',now() from cron.job;
    `)
    const migration = suffix => fs.readFileSync('supabase/migrations/' +
      fs.readdirSync('supabase/migrations').find(x => x.endsWith(suffix)), 'utf8')
    await db.exec(migration('_push_failure_retry_policy.sql'))
    await db.exec(migration('_push_health_monitoring.sql'))
    const snapshot = async () => (await db.query('select * from public.ndjc_push_health()')).rows
    assert.equal((await snapshot()).filter(x => x.unhealthy).length, 0)
    await db.exec(`insert into ndjc_private.activity_push_deliveries
      (id,lease_id,state,attempts,next_attempt_at,lease_until)
      values(gen_random_uuid(),gen_random_uuid(),'leased',1,now(),now()+interval '5 minutes')`)
    const id = (await db.query('select id,lease_id from ndjc_private.activity_push_deliveries')).rows[0]
    await db.query("select public.ndjc_finish_activity_push($1,$2,'retry',401)", [id.id,id.lease_id])
    await db.exec("update cron.job set active=false where jobid=2; select ndjc_private.check_push_health()")
    const bad = (await snapshot()).filter(x => x.unhealthy).map(x => x.component).sort()
    assert.deepEqual(bad, ['activity','cron:ndjc_announcement_push'])
    const incidents = (await db.query('select component,is_open,details from ndjc_private.push_health_incidents')).rows
    assert.equal(incidents.length, 2)
    assert.ok(incidents.every(x => x.is_open && !JSON.stringify(x.details).includes(id.id)))
    await db.exec(`update ndjc_private.activity_push_deliveries set state='sent',last_attempt_at=now()-interval '16 minutes';
      update cron.job set active=true where jobid=2; select ndjc_private.check_push_health();`)
    assert.equal((await db.query('select * from ndjc_private.push_health_incidents where is_open')).rows.length, 0)
    await db.exec('set role anon')
    await assert.rejects(db.query('select * from public.ndjc_push_health()'))
    await db.exec('reset role')
    await db.exec('set role service_role')
    assert.ok((await snapshot()).length > 0)
    await db.exec('reset role')
  } finally { await db.close() }
})
