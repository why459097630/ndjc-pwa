const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('employee archive preserves bookings and enforces merchant permissions', async () => {
  const db = new PGlite()
  const query = async (sql, params = []) => (await db.query(sql, params)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema ndjc_private;
      create table stores(store_id text primary key);
      insert into stores values ('a'), ('b');
      create function can_manage_store(text) returns boolean language sql
        as 'select $1 = current_setting(''test.store'', true)';
      create function can_write_store(text) returns boolean language sql
        as 'select $1 = current_setting(''test.store'', true)';
    `)
    await db.exec(readFileSync('supabase/migrations/20261218034301_merchant_employee_schedules.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261221045822_employee_archive.sql', 'utf8'))
    await db.exec(`create table bookings(store_id text, employee_id uuid,
      foreign key (store_id,employee_id) references store_employees(store_id,id));`)
    const [employee] = await query("insert into store_employees(store_id,name) values ('a','Alex') returning id")
    await query('insert into bookings values ($1,$2)', ['a', employee.id])
    await db.exec("set role authenticated; set test.store = 'b'")
    assert.equal((await query('update store_employees set active=false,is_archived=true where id=$1 returning id', [employee.id])).length, 0)
    await db.exec("set test.store = 'a'")
    await assert.rejects(query('update store_employees set is_archived=true where id=$1', [employee.id]))
    assert.equal((await query('update store_employees set active=false,is_archived=true where id=$1 returning id', [employee.id])).length, 1)
    assert.equal((await query('select * from store_employees where not is_archived')).length, 0)
    await assert.rejects(query('update store_employees set is_archived=false where id=$1', [employee.id]))
    await db.exec('reset role')
    assert.equal((await query('select * from bookings where employee_id=$1', [employee.id])).length, 1)
  } finally { await db.close() }
})
