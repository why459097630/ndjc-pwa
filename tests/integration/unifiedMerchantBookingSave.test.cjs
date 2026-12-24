const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('combined merchant edits validate the final schedule and roll back together', async () => {
  const db = new PGlite()
  const read = suffix => fs.readFileSync('supabase/migrations/' +
    fs.readdirSync('supabase/migrations').find(name => name.endsWith(suffix)), 'utf8')
  const query = async (sql, args = []) => (await db.query(sql, args)).rows
  const booking = '00000000-0000-4000-8000-000000000001'
  const employeeA = '00000000-0000-4000-8000-000000000002'
  const employeeB = '00000000-0000-4000-8000-000000000003'
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema ndjc_private;
      create table public.appointment_requests(
        id uuid primary key, store_id text, client_id text, customer_name text, customer_contact text,
        service_title text, preferred_date text, preferred_time text, note text, source_dish_id uuid,
        source_price_snapshot text, source_image_url_snapshot text, source_category_snapshot text,
        source_recommended_snapshot boolean, status text, employee_id uuid, cancelled_by text,
        cancelled_at timestamptz, updated_at timestamptz, booking_start_local timestamp,
        booking_end_local timestamp, booking_duration_minutes integer, booking_time_zone text);
      create table public.appointment_settings(store_id text, employee_booking_enabled boolean);
      create table public.store_employees(id uuid, store_id text, active boolean, service_ids uuid[]);
      create table public.booking_deposit_payments(booking_id uuid, submitted_at timestamptz, state text, cancel_notice_hours integer);
      create table public.audit(n int);
      create table public.push_events(key text, payload jsonb);
      create function ndjc_private.enqueue_activity_push(text,text,jsonb,text[],text,text) returns void
        language sql as $$ insert into public.push_events values ($1,$3) $$;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select coalesce(current_setting('test.manage',true),'yes') = 'yes' $$;
      create function public.can_write_store(text) returns boolean language sql as $$ select true $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql as $$ select false $$;
      create function ndjc_private.employee_booking_slots(text,uuid,uuid,integer,uuid) returns jsonb
        language sql as $$ select jsonb_build_object('time_zone','UTC','duration_minutes',30,'days',
        jsonb_build_array(jsonb_build_object('date','2030-01-02','times',
        jsonb_build_array(jsonb_build_object('time','11:00','available',
        $5 = '00000000-0000-4000-8000-000000000003'::uuid),
        jsonb_build_object('time','10:00','available',
        $5 = '00000000-0000-4000-8000-000000000002'::uuid))))) $$;
      create function ndjc_private.booking_slots_for_duration(text,uuid,uuid,integer) returns jsonb
        language sql as $$ select '{}'::jsonb $$;
      create function public.ndjc_reschedule_slots(text,uuid) returns jsonb language plpgsql as $$
        begin
          if exists(select 1 from booking_deposit_payments where booking_id=$2 and
            (submitted_at is null or state <> 'paid')) then raise exception 'Booking is not reschedulable'; end if;
          return ndjc_private.employee_booking_slots($1, null, $2, 30,
            (select employee_id from appointment_requests where id=$2));
        end $$;
      insert into appointment_settings values ('a',true);
      insert into store_employees values ('${employeeA}','a',true,null), ('${employeeB}','a',true,null);
      insert into appointment_requests(id,store_id,preferred_date,preferred_time,status,employee_id,
        updated_at,booking_start_local,booking_end_local,booking_duration_minutes,booking_time_zone)
        values ('${booking}','a','2030-01-02','10:00','pending','${employeeA}',
          '2029-01-01T00:00:00Z','2030-01-02 10:00','2030-01-02 10:30',30,'UTC');
    `)
    await db.exec(read('_unified_booking_details_save.sql'))
    await db.exec(read('_unified_merchant_booking_changes.sql'))
    const pushMigration = read('_merchant_reschedule_and_booking_push_policy.sql')
    const pushFunction = pushMigration.slice(
      pushMigration.indexOf('create or replace function ndjc_private.on_booking_activity_push()'),
      pushMigration.indexOf('\ndrop trigger ndjc_booking_activity_push'))
    await db.exec(pushFunction)
    await db.exec(read('_merchant_booking_editor_employee_slots.sql'))
    const preview = (await query('select ndjc_reschedule_slots($1,$2,$3) as slots', ['a', booking, employeeB]))[0].slots
    assert.equal(preview.days[0].times[0].available, true)
    await assert.rejects(query('select ndjc_reschedule_slots($1,$2,$3)',
      ['a', booking, '00000000-0000-4000-8000-000000000099']), /Employee is unavailable/)
    await db.exec(`
      create trigger a_employee before insert or update on appointment_requests
        for each row execute function ndjc_private.guard_employee_booking();
      create trigger interval_guard before insert or update on appointment_requests
        for each row execute function public.ndjc_prepare_booking_interval();
      create function public.audit_update() returns trigger language plpgsql as $$
      begin insert into public.audit values (1); return new; end $$;
      create trigger audit_update after update on appointment_requests for each row execute function audit_update();
      create trigger booking_push after update of status, preferred_date, preferred_time on appointment_requests
        for each row execute function ndjc_private.on_booking_activity_push();
    `)
    const save = (employee, status, date, time, version) => query(
      'select * from ndjc_save_booking_changes($1,$2,$3,$4,$5,$6,$7)',
      ['a', booking, employee, status, version, date, time])
    const version = '2029-01-01T00:00:00Z'
    await assert.rejects(save(employeeA, 'confirmed', '2030-01-02', '11:00', version), /no longer available/)
    assert.equal((await query('select count(*)::int as n from audit'))[0].n, 0)
    const [saved] = await save(employeeB, 'confirmed', '2030-01-02', '11:00', version)
    assert.equal(saved.employee_id, employeeB)
    assert.equal(saved.preferred_time, '11:00')
    assert.equal(saved.status, 'confirmed')
    assert.equal((await query('select booking_start_local::text as start from appointment_requests'))[0].start, '2030-01-02 11:00:00')
    assert.equal((await query('select count(*)::int as n from audit'))[0].n, 1)
    const events = await query('select payload from push_events')
    assert.equal(events.length, 1)
    assert.equal(events[0].payload.appointment_status, 'confirmed')
    await query("insert into booking_deposit_payments values ($1,now(),'paid',24)", [booking])
    await save(employeeA, 'confirmed', '2030-01-02', '10:00', version)
    const movedEvents = await query("select payload from push_events where payload->>'event_type'='appointment_rescheduled'")
    assert.equal(movedEvents.length, 1)
    assert.equal(movedEvents[0].payload.refund_deadline_local, '2030-01-01 10:00')
    await save(employeeA, 'confirmed', '2030-01-02', '10:00', version)
    assert.equal((await query('select count(*)::int as n from push_events'))[0].n, 2)
    await assert.rejects(save(null, 'pending', null, null, '2028-01-01T00:00:00Z'), /Booking has changed/)
    await assert.rejects(save(null, 'confirmed', '2030-01-02', null, version), /supplied together/)
    await db.exec("set test.manage = 'no'")
    await assert.rejects(save(null, 'confirmed', null, null, version), /access denied/)
    await db.exec("set test.manage = 'yes'")
    await query("update booking_deposit_payments set state='refund_pending' where booking_id=$1", [booking])
    await assert.rejects(save(employeeB, 'confirmed', '2030-01-02', '11:00', version), /no longer available|not reschedulable/)
    assert.equal((await query('select preferred_time from appointment_requests'))[0].preferred_time, '10:00')
  } finally { await db.close() }
})
