const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('employee schedules validate and isolate merchant data @EMP-01 @EMP-05 @EMP-04', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema ndjc_private;
      create table public.stores(store_id text primary key);
      insert into stores values ('a'), ('b');
      create function public.can_manage_store(text) returns boolean language sql
        as 'select $1 = current_setting(''test.store'', true)';
      create function public.can_write_store(text) returns boolean language sql
        as 'select $1 = current_setting(''test.store'', true)';
    `)
    await db.exec(readFileSync('supabase/migrations/20261218034301_merchant_employee_schedules.sql', 'utf8'))
    await db.exec("set role authenticated; set test.store = 'a'")
    const query = async (sql, params = []) => (await db.query(sql, params)).rows
    const insert = (store, weekly, exceptions = []) => query(
      'insert into public.store_employees(store_id,name,weekly_schedule,date_exceptions) values ($1,$2,$3,$4) returning id',
      [store, 'Alex', JSON.stringify(weekly), JSON.stringify(exceptions)])
    const shift = { weekday: 0, start: '09:00', end: '17:00', breakStart: '12:00', breakEnd: '13:00' }
    await insert('a', [shift], [{ date: '2027-01-01', kind: 'off' }])
    await assert.rejects(insert('b', [shift]))
    await assert.rejects(insert('a', [shift, shift]))
    await assert.rejects(insert('a', [{ ...shift, end: '08:00' }]))
    await assert.rejects(insert('a', [shift], [{ date: '2027-02-30', kind: 'off' }]))
    assert.equal((await query('select * from public.store_employees')).length, 1)
    await db.exec("set test.store = 'b'")
    assert.equal((await query('select * from public.store_employees')).length, 0)
    await db.exec('set role anon')
    await assert.rejects(query('select * from public.store_employees'))
  } finally { await db.close() }
})
