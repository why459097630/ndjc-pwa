const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('push retries respect status, attempt limits and the current lease', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private;
      create table ndjc_private.activity_push_deliveries(id uuid, lease_id uuid, state text,
        attempts int, next_attempt_at timestamptz, last_status int, lease_until timestamptz);
      create table ndjc_private.announcement_push_deliveries(like ndjc_private.activity_push_deliveries);
      create table ndjc_private.booking_reminder_deliveries(
        id uuid, lease_id uuid, state text, attempts int, next_attempt_at timestamptz, lease_until timestamptz);
    `)
    const file = fs.readdirSync('supabase/migrations').find(x => x.endsWith('_push_failure_retry_policy.sql'))
    await db.exec(fs.readFileSync('supabase/migrations/' + file, 'utf8'))
    const delay = async (status, attempt) => (await db.query(
      "select extract(epoch from ndjc_private.push_retry_delay($1,$2))/60 as minutes", [status, attempt]
    )).rows[0].minutes
    assert.equal(Number(await delay(429, 2)), 10)
    assert.equal(Number(await delay(401, 3)), 45)
    assert.equal(Number(await delay(503, 3)), 4)
    const id = '11111111-1111-4111-8111-111111111111'
    const lease = '22222222-2222-4222-8222-222222222222'
    for (const [table, rpc] of [
      ['activity_push_deliveries', 'ndjc_finish_activity_push'],
      ['announcement_push_deliveries', 'ndjc_finish_announcement_push'],
      ['booking_reminder_deliveries', 'ndjc_finish_booking_reminder_status']
    ]) {
      await db.query(`insert into ndjc_private.${table}(id,lease_id,state,attempts) values ($1,$2,'leased',2)`, [id, lease])
      await db.query(`select public.${rpc}($1,$2,'retry',429)`, [id, lease])
      let row = (await db.query(`select state,last_status,extract(epoch from next_attempt_at-now())/60 as minutes from ndjc_private.${table}`)).rows[0]
      assert.equal(row.state, 'pending')
      assert.equal(row.last_status, 429)
      assert.ok(Number(row.minutes) >= 9.9)
      await db.query(`select public.${rpc}($1,$2,'sent',201)`, [id, lease])
      assert.equal((await db.query(`select state from ndjc_private.${table}`)).rows[0].state, 'pending')
      await db.query(`update ndjc_private.${table} set state='leased',lease_id=$1,attempts=5`, [lease])
      await db.query(`select public.${rpc}($1,$2,'retry',503)`, [id, lease])
      assert.equal((await db.query(`select state from ndjc_private.${table}`)).rows[0].state, 'dead')
    }
  } finally { await db.close() }
})
