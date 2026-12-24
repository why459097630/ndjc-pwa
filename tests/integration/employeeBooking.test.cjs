const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const { btree_gist } = require('@electric-sql/pglite/contrib/btree_gist')
const read = path => readFileSync(path, 'utf8')

test('employee booking slots, assignment and legacy bookings @DETAIL-05 @APPT-03 @EMP-02 @EMP-03 @EMP-04 @BOOKADMIN-03 @BOOKSET-01', async () => {
  const db = new PGlite({ extensions: { btree_gist } })
  const query = async (sql, params = []) => (await db.query(sql, params)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema extensions; create extension btree_gist with schema extensions;
      create schema ndjc_private;
      create table stores(store_id text primary key);
      create table dishes(id uuid primary key, store_id text, hidden boolean, sold_out boolean, booking_duration_minutes integer);
      create table appointment_settings(store_id text primary key, enabled boolean default true,
        booking_window_days integer default 7, available_start_time text default '09:00',
        available_end_time text default '17:00', slot_interval_minutes integer default 30,
        closed_days jsonb default '[]', minimum_notice text default 'No notice',
        default_duration_minutes integer default 30, store_time_zone text default 'UTC');
      create table appointment_requests(id uuid primary key, store_id text not null, client_id text not null,
        customer_name text, customer_contact text, service_title text, preferred_date text, preferred_time text,
        note text, source_dish_id uuid, source_price_snapshot text, source_image_url_snapshot text,
        source_category_snapshot text, source_recommended_snapshot boolean, status text, cancelled_by text,
        cancelled_at timestamptz, updated_at timestamptz default now(), created_at timestamptz default now(),
        booking_start_local timestamp not null, booking_end_local timestamp not null,
        booking_duration_minutes integer not null, booking_time_zone text);
      alter table appointment_requests add constraint appointment_requests_no_overlap exclude using gist
        (store_id extensions.gist_text_ops with =, tsrange(booking_start_local,booking_end_local,'[)') with &&)
        where (status in ('pending','confirmed'));
      create function can_manage_store(text) returns boolean language sql as 'select $1 = ''a''';
      create function can_write_store(text) returns boolean language sql as 'select true';
      create function can_read_public_store(text) returns boolean language sql as 'select true';
      create function can_chat_public_store(text,text) returns boolean language sql as 'select true';
      create function ndjc_private.ndjc_booking_slots(text,uuid) returns jsonb language sql as 'select null::jsonb';
      create function public.ndjc_booking_slots(text,uuid) returns jsonb language sql
        as 'select ndjc_private.ndjc_booking_slots($1,$2)';
      create function public.ndjc_prepare_booking_interval() returns trigger language plpgsql as 'begin return new; end';
      create trigger trg_ndjc_prepare_booking_interval before insert or update on appointment_requests
        for each row execute function ndjc_prepare_booking_interval();
      create function touch_booking() returns trigger language plpgsql as
        'begin new.updated_at := clock_timestamp(); return new; end';
      create trigger trg_touch before update on appointment_requests for each row execute function touch_booking();
      insert into stores values ('a'),('b');
      insert into appointment_settings(store_id) values ('a'),('b');
      insert into dishes values ('00000000-0000-0000-0000-000000000001','a',false,false,30);
    `)
    await db.exec(read('supabase/migrations/20261218_booking_reschedule.sql'))
    await db.exec(read('supabase/migrations/20261218034301_merchant_employee_schedules.sql'))
    await db.exec(read('supabase/migrations/20261218034319_employee_booking_assignment.sql'))
    await db.exec(read('supabase/migrations/20261218034327_employee_services_and_legacy_reschedule.sql'))
    await db.exec("update appointment_settings set employee_booking_enabled = true where store_id = 'a'")
    const shift = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start: '09:00', end: '17:00', breakStart: '12:00', breakEnd: '13:00' }))
    const [a] = await query('insert into store_employees(store_id,name,weekly_schedule) values ($1,$2,$3) returning id', ['a','Alex',JSON.stringify(shift)])
    const [b] = await query('insert into store_employees(store_id,name,weekly_schedule) values ($1,$2,$3) returning id', ['a','Bo',JSON.stringify(shift)])
    const [dateRow] = await query("select ((now() at time zone 'UTC')::date + 1)::text as day")
    const date = dateRow.day
    const dish = '00000000-0000-0000-0000-000000000001'
    const slots = async employee => (await query('select ndjc_employee_booking_slots($1,$2,$3) as slots',['a',dish,employee]))[0].slots
    const available = (s, time) => s.days.find(d => d.date === date).times.find(t => t.time === time)?.available
    const book = async (id, employee, time = '10:00') => query('select * from ndjc_submit_booking($1,$2)', [id, JSON.stringify({
      store_id: 'a', client_id: 'client', customer_name: 'Name', customer_contact: 'Contact',
      service_title: 'Service', preferred_date: date, preferred_time: time, source_dish_id: dish, employee_id: employee
    })])
    await db.exec("update appointment_settings set available_end_time = '11:00' where store_id = 'a'")
    assert.equal(available(await slots(a.id), '10:00'), true)
    assert.notEqual(available(await slots(a.id), '11:00'), true)
    await db.exec("update appointment_settings set available_end_time = '17:00' where store_id = 'a'")
    const id = n => '10000000-0000-0000-0000-' + String(n).padStart(12,'0')
    const stamp = async booking => (await query('select updated_at::text as stamp from appointment_requests where id=$1',[booking]))[0].stamp
    await db.exec("update store_employees set service_ids = '{}' where id = '" + a.id + "'")
    assert.equal(available(await slots(a.id), '10:00'), false)
    const eligible = await query('select * from ndjc_booking_employees($1,$2)', ['a',dish])
    assert.deepEqual(eligible.map(e => e.id),[b.id])
    await assert.rejects(book(id(10),a.id), /no longer available/)
    await assert.rejects(query('update store_employees set service_ids = $1 where id = $2',
      [['00000000-0000-0000-0000-000000000099'],a.id]), /Invalid employee services/)
    await query('update store_employees set service_ids = $1 where id = $2',[[dish],a.id])
    assert.equal(available(await slots(a.id), '12:00'), false)
    assert.equal((await book(id(1),a.id))[0].employee_id,a.id)
    assert.equal((await book(id(1),a.id))[0].employee_id,a.id)
    await assert.rejects(book(id(2),a.id), /no longer available/)
    await query('update store_employees set service_ids = $1 where id = $2',[[],b.id])
    await assert.rejects(query('select * from ndjc_assign_booking_employee($1,$2,$3,$4)',
      ['a',id(1),b.id,await stamp(id(1))]), /no longer available/)
    await query('update store_employees set service_ids = null where id = $1',[b.id])
    assert.equal((await book(id(3),b.id))[0].employee_id,b.id)
    assert.equal(available(await slots(null), '10:00'), false)
    await assert.rejects(book(id(4),null), /no longer available/)
    const [moved] = await query('select * from ndjc_reschedule_booking($1,$2,$3,$4,$5)',
      ['a',id(1),date,'10:30',await stamp(id(1))])
    assert.equal(moved.employee_id,a.id)
    assert.equal(available(await slots(a.id), '10:00'), true)
    assert.equal(available(await slots(a.id), '10:30'), false)
    const [assigned] = await query('select * from ndjc_assign_booking_employee($1,$2,$3,$4)',
      ['a',id(1),b.id,await stamp(id(1))])
    assert.equal(assigned.employee_id,b.id)
    await assert.rejects(query('select * from ndjc_assign_booking_employee($1,$2,$3,$4)',
      ['a',id(1),b.id,'2000-01-01T00:00:00Z']), /changed/)
    const [auto] = await book(id(5),null,'11:00')
    assert.ok([a.id,b.id].includes(auto.employee_id))
    await db.exec("update store_employees set active = false where id = '" + b.id + "'")
    await assert.rejects(book(id(6),b.id,'14:00'), /no longer available/)
    const afterDeactivate = await query('select * from ndjc_booking_employees($1,$2)', ['a',dish])
    assert.ok(afterDeactivate.every(employee => employee.id !== b.id))
    await db.exec("update store_employees set date_exceptions = '[{\"date\":\"" + date + "\",\"kind\":\"off\"}]' where id = '" + a.id + "'")
    assert.equal(available(await slots(a.id),'14:00'), false)
    await assert.rejects(book(id(7),a.id,'14:00'), /no longer available/)
    await assert.rejects(query('select * from ndjc_assign_booking_employee($1,$2,$3,now())',['b',id(1),a.id]))
    await db.exec("update appointment_settings set employee_booking_enabled = false where store_id = 'a'")
    await assert.rejects(query('select ndjc_employee_booking_slots($1,$2,$3)',['a',dish,a.id]))
    const [legacyMove] = await query('select * from ndjc_reschedule_booking($1,$2,$3,$4,$5)',
      ['a',id(1),date,'16:00',await stamp(id(1))])
    assert.equal(legacyMove.employee_id,b.id)
    const [legacy] = await book(id(8),null,'15:00')
    assert.equal(legacy.employee_id,null)
    await query('update dishes set hidden = true where id = $1', [dish])
    await assert.rejects(book(id(11),null,'16:30'), /no longer available|item is unavailable/)
    await query('update dishes set hidden = false, sold_out = true where id = $1', [dish])
    await assert.rejects(book(id(12),null,'16:30'), /no longer available|item is unavailable/)
    await query('update dishes set sold_out = false where id = $1', [dish])
    await db.exec("update appointment_settings set employee_booking_enabled = true where store_id = 'a'; update store_employees set date_exceptions = '[]' where id = '" + a.id + "'")
    assert.equal(available(await slots(a.id),'15:00'),false)
    await assert.rejects(book(id(9),a.id,'15:00'), /no longer available/)

    // The deposit checkout inserts bookings as service_role, which cannot use the private schema.
    await db.exec(`
      create role service_role bypassrls;
      grant usage on schema public to service_role;
      revoke all on schema ndjc_private from service_role;
      set role service_role;
    `)
    await assert.rejects(query('select public.ndjc_booking_slots($1,$2)', ['a',dish]), /permission denied for schema ndjc_private/)
    await db.exec('reset role')
    const permissionMigration = readdirSync('supabase/migrations')
      .find(name => name.endsWith('_fix_booking_slots_service_role.sql'))
    assert.ok(permissionMigration)
    await db.exec(read('supabase/migrations/' + permissionMigration))
    await db.exec(`
      create or replace function public.can_read_public_store(text) returns boolean
        language sql as 'select $1 in (''a'',''b'')';
      set role service_role;
    `)
    const [serviceSlots] = await query('select public.ndjc_booking_slots($1,$2) as slots', ['a',dish])
    assert.ok(Array.isArray(serviceSlots.slots.days))
    await assert.rejects(query('select public.ndjc_booking_slots($1,$2)', ['blocked',dish]), /Booking access denied/)
    const [privateAccess] = await query("select has_schema_privilege(current_user, 'ndjc_private', 'USAGE') as allowed")
    assert.equal(privateAccess.allowed,false)
    await db.exec('reset role')

    const breakMigration = readdirSync('supabase/migrations')
      .find(name => name.endsWith('_store_booking_break.sql'))
    assert.ok(breakMigration)
    await db.exec(read('supabase/migrations/' + breakMigration))
    await db.exec("update appointment_settings set break_start_time = '14:00', break_end_time = '15:00' where store_id = 'a'")
    const [ordinary] = await query("select ndjc_private.booking_slots_for_duration($1,$2,null,60) as slots", ['a',dish])
    const ordinaryDay = ordinary.slots.days.find(d => d.date === date)
    assert.ok(ordinaryDay.times.some(t => t.time === '13:00'))
    assert.ok(!ordinaryDay.times.some(t => ['13:30','14:00','14:30'].includes(t.time)))
    assert.ok(ordinaryDay.times.some(t => t.time === '15:00'))
    const employeeSlots = await slots(a.id)
    assert.equal(available(employeeSlots, '14:00'), undefined)
    assert.equal(available(employeeSlots, '12:00'), false)
    await assert.rejects(book(id(20),a.id,'14:00'), /no longer available/)
    await assert.rejects(query('select * from ndjc_reschedule_booking($1,$2,$3,$4,$5)',
      ['a',id(1),date,'14:00',await stamp(id(1))]), /no longer available/)
    await db.exec("update appointment_settings set employee_booking_enabled = false where store_id = 'a'")
    await assert.rejects(book(id(21),null,'14:00'), /no longer available/)
    const [other] = await query("select ndjc_private.booking_slots_for_duration($1,$2,null,30) as slots", ['b',null])
    assert.ok(other.slots.days.find(d => d.date === date).times.some(t => t.time === '14:00'))
    await db.exec("update appointment_settings set break_start_time = null, break_end_time = null where store_id = 'a'")
    assert.equal((await book(id(22),null,'14:00'))[0].employee_id,null)

    await db.exec(read('supabase/migrations/20261223131221_save_booking_changes.sql'))
    await db.exec("update appointment_settings set employee_booking_enabled = true where store_id = 'a'")
    await query('update store_employees set active = true where id = $1',[b.id])
    const save = (booking, employee, status, version, store = 'a') =>
      query('select * from ndjc_save_booking_changes($1,$2,$3,$4,$5)', [store,booking,employee,status,version])
    const [both] = await save(id(22),a.id,'confirmed',await stamp(id(22)))
    assert.equal(both.employee_id,a.id)
    assert.equal(both.status,'confirmed')
    const beforeNoop = await stamp(id(22))
    await save(id(22),a.id,'confirmed',beforeNoop)
    assert.equal(await stamp(id(22)),beforeNoop)
    await assert.rejects(save(id(22),a.id,'pending','2000-01-01T00:00:00Z'), /changed/)
    await assert.rejects(save(id(22),a.id,'pending',await stamp(id(22)),'b'), /access denied/)
    await assert.rejects(save(id(22),b.id,'cancelled',await stamp(id(22))), /terminal/)
    const [statusOnly] = await save(id(22),null,'pending',await stamp(id(22)))
    assert.equal(statusOnly.employee_id,a.id)
    const [otherBooking] = await book(id(30),b.id,'14:00')
    assert.equal(otherBooking.employee_id,b.id)
    await assert.rejects(save(id(22),b.id,'confirmed',await stamp(id(22))), /no longer available/)
    const [afterConflict] = await query('select * from appointment_requests where id=$1',[id(22)])
    assert.equal(afterConflict.employee_id,a.id)
    assert.equal(afterConflict.status,'pending')
    const [third] = await query('insert into store_employees(store_id,name,weekly_schedule) values ($1,$2,$3) returning id',
      ['a','Cy',JSON.stringify(shift)])
    await db.exec("alter table appointment_requests add constraint test_reject_confirm check (status <> 'confirmed') not valid")
    await assert.rejects(save(id(22),third.id,'confirmed',await stamp(id(22))), /test_reject_confirm/)
    const [afterRollback] = await query('select * from appointment_requests where id=$1',[id(22)])
    assert.equal(afterRollback.employee_id,a.id)
    assert.equal(afterRollback.status,'pending')
    await db.exec('alter table appointment_requests drop constraint test_reject_confirm')
    const [employeeOnly] = await save(id(22),third.id,'pending',await stamp(id(22)))
    assert.equal(employeeOnly.employee_id,third.id)
    const [cancelled] = await save(id(22),null,'cancelled',await stamp(id(22)))
    assert.equal(cancelled.cancelled_by,'merchant')
    assert.equal(cancelled.employee_id,third.id)
    const [permissions] = await query("select has_function_privilege('anon','public.ndjc_save_booking_changes(text,uuid,uuid,text,timestamptz)','execute') as anon, has_function_privilege('authenticated','public.ndjc_save_booking_changes(text,uuid,uuid,text,timestamptz)','execute') as authenticated")
    assert.equal(permissions.anon,false)
    assert.equal(permissions.authenticated,true)

    // New guest bookings ignore supplied employee IDs, including direct inserts.
    await db.exec(read('supabase/migrations/20261224145322_automatic_guest_employee_assignment.sql'))
    await query('update store_employees set service_ids = $1, active = true where id = $2',[[dish],a.id])
    await query('update store_employees set service_ids = $1 where id = $2',[[],b.id])
    await query('update store_employees set active = false where id = $1',[third.id])
    const [automatic] = await book(id(40),b.id,'13:00')
    assert.equal(automatic.employee_id,a.id)
    assert.equal((await book(id(40),b.id,'13:00'))[0].employee_id,a.id)
    await assert.rejects(book(id(40),null,'13:30'), /cannot be reused/)
    await assert.rejects(book(id(41),b.id,'13:00'), /no longer available/)
    const [direct] = await query(`insert into appointment_requests
      (id,store_id,client_id,customer_name,customer_contact,service_title,preferred_date,preferred_time,
       note,source_dish_id,status,employee_id) values ($1,'a','client','Name','Contact','Service',$2,'13:30',
       '',$3,'pending',$4) returning employee_id`,[id(42),date,dish,b.id])
    assert.equal(direct.employee_id,a.id)
    await query('update store_employees set service_ids = $1 where id = $2',[[dish],b.id])
    const [reassigned] = await save(id(40),b.id,'confirmed',await stamp(id(40)))
    assert.equal(reassigned.employee_id,b.id)
    assert.equal(reassigned.status,'confirmed')
    await query('update store_employees set active = false where store_id = $1',['a'])
    await assert.rejects(book(id(43),null,'15:30'), /no longer available/)
  } finally { await db.close() }
})
