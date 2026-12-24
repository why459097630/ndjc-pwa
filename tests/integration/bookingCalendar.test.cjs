const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('calendar index preserves existing rows and access permissions', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role calendar_merchant;
      create table public.appointment_requests (
        id uuid primary key, store_id text not null, preferred_date text, preferred_time text
      );
      alter table public.appointment_requests enable row level security;
      create policy merchant_scope on public.appointment_requests for select to calendar_merchant
        using (store_id = current_setting('test.store', true));
      grant select on public.appointment_requests to calendar_merchant;
      insert into public.appointment_requests values
        ('00000000-0000-0000-0000-000000000001','a','2026-12-21','09:00'),
        ('00000000-0000-0000-0000-000000000002','b','2026-12-21','10:00');
    `)
    await db.exec(readFileSync('supabase/migrations/20261218050446_merchant_booking_calendar_index.sql', 'utf8'))
    const index = await db.query("select indexdef from pg_indexes where schemaname = 'public' and indexname = 'appointment_requests_merchant_calendar'")
    assert.match(index.rows[0].indexdef, /store_id, preferred_date, preferred_time, id/)
    await db.exec("set role calendar_merchant; set test.store = 'a'")
    const rows = await db.query('select store_id from public.appointment_requests order by preferred_date, preferred_time, id')
    assert.deepEqual(rows.rows, [{ store_id: 'a' }])
    await db.exec("set test.store = 'b'")
    assert.deepEqual((await db.query('select store_id from public.appointment_requests')).rows, [{ store_id: 'b' }])
  } finally { await db.close() }
})
