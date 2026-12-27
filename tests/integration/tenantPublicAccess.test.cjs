const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('public storefront scope, employee access and hidden counters stay isolated', async () => {
  const db = new PGlite()
  const query = async (sql, params = []) => (await db.query(sql, params)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table stores(store_id text primary key, service_status text, delete_at timestamptz);
      create table appointment_settings(store_id text, employee_booking_enabled boolean);
      create table store_employees(id uuid, store_id text, name text, active boolean, is_archived boolean, service_ids uuid[]);
      create table dishes(id uuid, store_id text, hidden boolean, sold_out boolean, click_count int, view_count int);
      create function ndjc_current_store_id() returns text language sql as
        $$select current_setting('test.store',true)$$;
      create function can_manage_store(text) returns boolean language sql as
        $$select coalesce($1 = current_setting('test.member',true),false)$$;
      create function can_read_public_store(text) returns boolean language sql as 'select true';
      insert into stores values ('a','active',null),('b','read_only',null),('c','deleted',null),
        ('d','read_only',now()-interval '1 hour');
      insert into appointment_settings values ('a',true),('b',true);
      insert into store_employees values
        ('00000000-0000-0000-0000-000000000001','a','A',true,false,null),
        ('00000000-0000-0000-0000-000000000002','b','B',true,false,null),
        ('00000000-0000-0000-0000-000000000003','a','Archived',true,true,null);
      insert into dishes values
        ('00000000-0000-0000-0000-000000000011','a',false,false,0,0),
        ('00000000-0000-0000-0000-000000000012','a',true,false,0,0),
        ('00000000-0000-0000-0000-000000000013','b',false,false,0,0);
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261227092636_tenant_public_access_boundaries.sql','utf8'))
    await query("select set_config('test.store','a',false),set_config('test.member','a',false)")
    const value = async sql => Object.values((await query(sql))[0])[0]
    assert.equal(await value("select can_read_public_store('a')"),true)
    assert.equal(await value("select can_read_public_store('b')"),false)
    await query("select set_config('test.store','c',false)")
    assert.equal(await value("select can_read_public_store('c')"),false)
    await query("select set_config('test.store','d',false)")
    assert.equal(await value("select can_read_public_store('d')"),false)
    await query("select set_config('test.store','b',false)")
    assert.equal(await value("select can_read_public_store('b')"),true)
    await db.exec('set role anon')
    await assert.rejects(query("select * from ndjc_booking_employees('a')"),/permission denied/)
    await query("select set_config('test.store','a',false)")
    await query("select ndjc_inc_dish_click_count('a','00000000-0000-0000-0000-000000000011')")
    await query("select ndjc_inc_dish_view_count('a','00000000-0000-0000-0000-000000000012')")
    await query("select ndjc_inc_dish_click_count('a','00000000-0000-0000-0000-000000000013')")
    await db.exec('reset role; set role authenticated')
    assert.deepEqual((await query("select name from ndjc_booking_employees('a')")).map(x=>x.name),['A'])
    await assert.rejects(query("select * from ndjc_booking_employees('b')"),/Employee access denied/)
    await db.exec('reset role')
    assert.deepEqual((await query('select click_count,view_count from dishes order by id')),
      [{click_count:1,view_count:0},{click_count:0,view_count:0},{click_count:0,view_count:0}])
  } finally { await db.close() }
})
