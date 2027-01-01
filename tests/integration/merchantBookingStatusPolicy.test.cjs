const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const migration = suffix => fs.readFileSync('supabase/migrations/' +
  fs.readdirSync('supabase/migrations').find(name => name.endsWith(suffix)), 'utf8')

test('merchant status and schedule boundaries use database time and booking zone', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema ndjc_private;
      create table appointment_requests (
        id int primary key, status text not null, preferred_date text not null,
        preferred_time text not null, booking_start_local timestamp,
        booking_time_zone text, employee_id uuid
      );
    `)
    await db.exec(migration('_booking_status_boundaries.sql'))
    await db.exec(migration('_merchant_booking_status_policy.sql'))
    const q = (sql, args = []) => db.query(sql, args)
    const seed = (id, offset, zone = 'Asia/Tokyo') => q(`
      insert into appointment_requests
      select $1, 'confirmed', to_char(local_start, 'YYYY-MM-DD'), to_char(local_start, 'HH24:MI'),
        local_start, $3, null
      from (select (statement_timestamp() + $2::interval) at time zone $3 as local_start) s
    `, [id, offset, zone])
    const update = (id, status) => q('update appointment_requests set status=$2 where id=$1', [id, status])
    await seed(1, '1 hour')
    await assert.rejects(update(1, 'completed'), /unavailable at this time/)
    await assert.rejects(update(1, 'no_show'), /unavailable at this time/)
    await update(1, 'pending')
    await q("update appointment_requests set preferred_time='11:00', employee_id='00000000-0000-4000-8000-000000000001' where id=1")
    await update(1, 'cancelled')
    await assert.rejects(update(1, 'confirmed'), /terminal booking/)
    await assert.rejects(q("update appointment_requests set preferred_time='12:00' where id=1"), /terminal booking/)
    await seed(2, '-1 minute', 'America/New_York')
    await assert.rejects(update(2, 'no_show'), /unavailable at this time/)
    await assert.rejects(update(2, 'pending'), /unavailable at this time/)
    await assert.rejects(q("update appointment_requests set preferred_time='11:00' where id=2"), /cannot be rescheduled/)
    await assert.rejects(q("update appointment_requests set employee_id='00000000-0000-4000-8000-000000000001' where id=2"), /cannot be rescheduled/)
    await update(2, 'completed')
    await seed(3, '-11 minutes', 'America/New_York')
    await update(3, 'no_show')
    await assert.rejects(update(3, 'cancelled'), /terminal booking/)
    await seed(4, '-1 hour')
    await update(4, 'cancelled')
    await q("insert into appointment_requests values (5,'pending','bad','bad',null,'Invalid/Zone',null)")
    await assert.rejects(update(5, 'completed'), /start is unavailable/)
    await update(5, 'cancelled')
    await q("insert into appointment_requests values (6,'pending','2099-01-01','10:00','2099-01-01 10:00','Invalid/Zone',null)")
    await assert.rejects(update(6, 'completed'), /start is unavailable/)
    await update(6, 'cancelled')
    await update(3, 'no_show')
  } finally { await db.close() }
})
