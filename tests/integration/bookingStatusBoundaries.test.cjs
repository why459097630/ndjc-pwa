const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('No-show starts at the appointment and terminal changes cannot rewrite time', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema ndjc_private;
      create table public.appointment_requests(id int primary key, status text, preferred_date text,
        preferred_time text, booking_start_local timestamp, booking_time_zone text);
      insert into appointment_requests values
        (1,'confirmed','2099-01-01','10:00','2099-01-01 10:00','Asia/Tokyo'),
        (2,'confirmed','2000-01-01','10:00','2000-01-01 10:00','Asia/Tokyo');
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261225151147_booking_status_boundaries.sql', 'utf8'))
    await assert.rejects(db.query("update appointment_requests set status='no_show' where id=1"), /once the appointment starts/)
    await assert.rejects(db.query("update appointment_requests set status='cancelled',preferred_time='11:00' where id=1"), /terminal booking/)
    await db.query("update appointment_requests set status='no_show' where id=2")
    await db.query("update appointment_requests set status='cancelled' where id=1")
    assert.equal((await db.query('select preferred_time from appointment_requests where id=1')).rows[0].preferred_time, '10:00')
  } finally { await db.close() }
})
