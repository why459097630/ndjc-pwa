const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('appointment list and filter options are scoped, stable and ordered before paging', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select current_user='authenticated' and $1='a' $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql as
        $$ select $1='a' and $2='guest' $$;
      create table appointment_requests(id uuid primary key,store_id text,client_id text,status text,
        cancelled_by text,preferred_date text,preferred_time text,service_title text,created_at timestamptz);
      grant select on appointment_requests to anon,authenticated;
      insert into appointment_requests select md5(i::text)::uuid,'a','guest','pending',null,
        '2027-01-' || lpad(i::text,2,'0'),'10:00','Service ' || i,now() + i * interval '1 second'
        from generate_series(1,25) i;
      insert into appointment_requests values (md5('other')::uuid,'a','other','confirmed',null,'2027-01-01','09:00','Other',now());
    `)
    await db.exec(`
      alter table appointment_requests add column employee_id uuid;
      create table store_employees(id uuid primary key, store_id text, name text);
      grant select on store_employees to authenticated;
      insert into store_employees values (md5('employee')::uuid,'a','Max'), (md5('foreign')::uuid,'b','Other');
      update appointment_requests set employee_id=md5('employee')::uuid where service_title='Service 1';
      update appointment_requests set employee_id=md5('foreign')::uuid where service_title='Service 2';
    `)
    const file = readdirSync('supabase/migrations').find(f => f.endsWith('_appointment_query_order_and_filters.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    const employeeFile = readdirSync('supabase/migrations').find(f => f.endsWith('_merchant_appointment_employee_names.sql'))
    await db.exec(readFileSync('supabase/migrations/' + employeeFile, 'utf8'))
    const employeeFilter = readdirSync('supabase/migrations').find(f => f.endsWith('_merchant_appointment_employee_filter.sql'))
    await db.exec(readFileSync('supabase/migrations/' + employeeFilter, 'utf8'))
    await db.exec('set role authenticated')
    const page = offset => db.query("select preferred_date from ndjc_appointment_list_page('a',null,true,null,null,null,null,null,null,null,false,10,$1)", [offset])
    assert.equal((await page(0)).rows[0].preferred_date, '2027-01-01')
    assert.equal((await page(10)).rows[0].preferred_date, '2027-01-11')
    const named = await db.query("select * from ndjc_merchant_appointment_list_page('a',null,null,null,null,null,null,null,false,10,0)")
    const items = named.rows.map(r => r.ndjc_merchant_appointment_list_page)
    assert.deepEqual(items.map(r => r.preferred_date), (await page(0)).rows.map(r => r.preferred_date))
    assert.equal(items.find(r => r.service_title === 'Service 1').employee_name, 'Max')
    assert.equal(items.find(r => r.service_title === 'Service 2').employee_name, null)
    assert.equal(items.find(r => r.service_title === 'Service 3').employee_name, null)
    const employeePage = await db.query("select * from ndjc_merchant_appointment_employee_page('a',null,null,null,null,null,null,null,false,10,0,md5('employee')::uuid::text)")
    assert.equal(employeePage.rows.length, 1)
    assert.equal(employeePage.rows[0].ndjc_merchant_appointment_employee_page.employee_name, 'Max')
    const unassigned = await db.query("select * from ndjc_merchant_appointment_employee_page('a',null,null,null,null,null,null,null,false,10,10,'unassigned')")
    assert.equal(unassigned.rows.length, 10)
    assert.ok(unassigned.rows.every(r => r.ndjc_merchant_appointment_employee_page.employee_id === null))
    await assert.rejects(db.query("select * from ndjc_merchant_appointment_employee_page('b',null,null,null,null,null,null,null,false,10,0,'unassigned')"), /denied/)
    await assert.rejects(db.query("select * from ndjc_merchant_appointment_list_page('b',null,null,null,null,null,null,null,false,10,0)"), /denied/)
    const guest = await db.query("select service_title from ndjc_appointment_list_page('a','guest',false,null,null,null,null,null,null,'Service 2',false,20,0)")
    assert.deepEqual(guest.rows.map(r => r.service_title), ['Service 2'])
    await assert.rejects(db.query("select * from ndjc_appointment_list_page('b',null,true,null,null,null,null,null,null,null,false,10,0)"), /denied/)
    await db.exec('reset role; set role anon')
    await assert.rejects(db.query("select * from ndjc_merchant_appointment_list_page('a',null,null,null,null,null,null,null,false,10,0)"), /permission denied/)
    await assert.rejects(db.query("select * from ndjc_merchant_appointment_employee_page('a',null,null,null,null,null,null,null,false,10,0,'unassigned')"), /permission denied/)
    await assert.rejects(db.query("select * from ndjc_appointment_filter_options('a','other',false,20,0)"), /denied/)
    assert.equal((await db.query("select * from ndjc_appointment_filter_options('a','guest',false,10,10)")).rows.length, 10)
  } finally { await db.close() }
})
