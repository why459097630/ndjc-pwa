const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('employee removal checks permissions, current bookings and changes after preview', async () => {
  const db = new PGlite()
  const query = async (sql, args = []) => (await db.query(sql, args)).rows
  const ids = [1, 2, 3, 4].map(n => '00000000-0000-4000-8000-00000000000' + n)
  const version = '2026-01-01T00:00:00Z'
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema ndjc_private;
      create function public.can_manage_store(text) returns boolean language sql
        as 'select $1 = current_setting(''test.store'', true)';
      create function public.can_write_store(text) returns boolean language sql
        as 'select $1 = current_setting(''test.store'', true)';
      create table public.store_employees (
        store_id text not null, id uuid primary key, name text not null, active boolean not null,
        is_archived boolean not null default false, updated_at timestamptz not null,
        unique(store_id,id), check (not is_archived or not active)
      );
      create table public.appointment_settings (store_id text primary key, store_time_zone text);
      create table public.appointment_requests (
        store_id text, employee_id uuid, status text, preferred_date text,
        booking_end_local timestamp, booking_time_zone text,
        foreign key (store_id, employee_id) references public.store_employees(store_id,id)
      );
      insert into appointment_settings values ('a','America/New_York');
      grant select, update on store_employees to authenticated;
      set test.store = 'a';
    `)
    await db.exec(readFileSync('supabase/migrations/20261226050159_employee_removal_rules.sql', 'utf8'))
    for (const id of ids) await query('insert into store_employees values ($1,$2,$3,true,false,$4)', ['a', id, 'Alex', version])
    await query("insert into appointment_requests values ('a',$1,'confirmed','2026-01-01',now()::timestamp - interval '2 days','UTC')", [ids[0]])
    await query("insert into appointment_requests values ('a',$1,'pending','2026-01-01',now()::timestamp + interval '2 days','UTC')", [ids[1]])
    const plan = async id => (await query('select public.ndjc_employee_removal_plan($1,$2,$3) as action', ['a', id, version]))[0].action
    const remove = async id => (await query('select public.ndjc_remove_employee($1,$2,$3) as action', ['a', id, version]))[0].action
    assert.equal(await plan(ids[0]), 'archive')
    assert.equal(await plan(ids[1]), 'blocked')
    assert.equal(await plan(ids[2]), 'delete')
    await assert.rejects(remove(ids[1]), /upcoming appointments/)
    await db.exec('set role authenticated')
    await assert.rejects(query('update store_employees set active=false,is_archived=true where id=$1', [ids[1]]), /upcoming appointments/)
    await db.exec("set test.store = 'b'")
    await assert.rejects(plan(ids[0]), /access denied/)
    await assert.rejects(remove(ids[0]), /access denied/)
    await db.exec("set test.store = 'a'; reset role")
    assert.equal(await remove(ids[0]), 'archive')
    assert.deepEqual((await query('select name,active,is_archived from store_employees where id=$1', [ids[0]]))[0],
      { name: 'Alex', active: false, is_archived: true })
    assert.equal((await query('select count(*)::int as n from appointment_requests where employee_id=$1', [ids[0]]))[0].n, 1)
    await assert.rejects(remove(ids[0]), /has changed/)
    await query("insert into appointment_requests values ('a',$1,'confirmed','2099-01-01',null,null)", [ids[2]])
    await assert.rejects(remove(ids[2]), /upcoming appointments/)
    await query("update appointment_requests set status='cancelled' where employee_id=$1", [ids[2]])
    assert.equal(await remove(ids[2]), 'archive')
    assert.equal(await remove(ids[3]), 'delete')
    assert.equal((await query('select count(*)::int as n from store_employees where id=$1', [ids[3]]))[0].n, 0)
  } finally { await db.close() }
})
