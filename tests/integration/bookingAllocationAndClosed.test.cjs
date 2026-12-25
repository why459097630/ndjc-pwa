const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('closed booking permits merchant edits and allocation prefers the lighter qualified employee', async () => {
  const db = new PGlite()
  const q = async (sql, args = []) => (await db.query(sql, args)).rows
  const a = '00000000-0000-4000-8000-000000000001'
  const b = '00000000-0000-4000-8000-000000000002'
  const dish = '00000000-0000-4000-8000-000000000003'
  const id = '00000000-0000-4000-8000-000000000004'
  try {
    await db.exec(`
      create schema ndjc_private;
      create table stores(store_id text primary key);
      create table dishes(id uuid primary key,store_id text,hidden boolean,sold_out boolean,booking_duration_minutes int);
      create table appointment_settings(store_id text primary key,enabled boolean,employee_booking_enabled boolean,
        booking_window_days int,available_start_time text,available_end_time text,slot_interval_minutes int,
        closed_days jsonb,minimum_notice text,default_duration_minutes int,store_time_zone text,break_start_time text,break_end_time text);
      create table store_employees(id uuid primary key,store_id text,active boolean,service_ids uuid[]);
      create table appointment_requests(id uuid primary key,store_id text,employee_id uuid,source_dish_id uuid,
        status text,preferred_date text,preferred_time text,booking_start_local timestamp,booking_end_local timestamp,
        booking_duration_minutes int,booking_time_zone text);
      create table booking_deposit_payments(booking_id uuid,submitted_at timestamptz);
      create function can_read_public_store(text) returns boolean language sql as $$ select $1='a' $$;
      create function can_manage_store(text) returns boolean language sql as $$
        select $1='a' and current_setting('test.actor',true)='merchant' $$;
      create function can_write_store(text) returns boolean language sql as $$ select $1='a' $$;
      create function ndjc_private.employee_is_available(text,uuid,timestamp,timestamp,uuid)
        returns boolean language sql as $$ select not exists(select 1 from public.appointment_requests b
          where b.store_id=$1 and b.employee_id=$2 and b.status in ('pending','confirmed')
          and ($5 is null or b.id<>$5) and tsrange(b.booking_start_local,b.booking_end_local,'[)') && tsrange($3,$4,'[)')) $$;
      insert into stores values ('a');
      insert into dishes values ('${dish}','a',false,false,30);
      insert into appointment_settings values ('a',true,true,7,'09:00','17:00',30,'[]','No notice',30,'UTC',null,null);
      insert into store_employees values ('${a}','a',true,null),('${b}','a',true,null);
      set test.actor='merchant';
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261225151923_booking_allocation_and_closed_reschedule.sql','utf8'))
    const slotMigration = fs.readdirSync('supabase/migrations').find(name => name.endsWith('_booking_slot_interval_extensions.sql'))
    await db.exec(fs.readFileSync('supabase/migrations/' + slotMigration, 'utf8'))
    await db.exec(`create trigger a_employee before insert or update on appointment_requests for each row
        execute function ndjc_private.guard_employee_booking();`)
    const [{ day }] = await q("select ((now() at time zone 'UTC')::date+1)::text as day")
    for (const step of [30, 60, 90, 120]) {
      await q('update appointment_settings set slot_interval_minutes=$1', [step])
      for (const fn of ['booking_slots_for_duration', 'employee_booking_slots']) {
        const args = fn === 'employee_booking_slots' ? "'a',$1,null,30,null" : "'a',$1,null,30"
        const [{ slots }] = await q('select ndjc_private.' + fn + '(' + args + ') slots', [dish])
        const times = slots.days.find(d => d.date === day).times.map(t => t.time)
        assert.equal(times[0], '09:00')
        assert.equal(times[1], { 30: '09:30', 60: '10:00', 90: '10:30', 120: '11:00' }[step])
      }
    }
    await db.exec('update appointment_settings set slot_interval_minutes=30')
    await q("insert into appointment_requests values ($1,'a',null,$2,'confirmed',$3,'09:00',($3||' 09:00')::timestamp,($3||' 09:30')::timestamp,30,'UTC')",[id,dish,day])
    assert.equal((await q('select employee_id from appointment_requests where id=$1',[id]))[0].employee_id,a)
    const id2 = '00000000-0000-4000-8000-000000000005'
    await q("insert into appointment_requests values ($1,'a',null,$2,'confirmed',$3,'10:00',($3||' 10:00')::timestamp,($3||' 10:30')::timestamp,30,'UTC')",[id2,dish,day])
    assert.equal((await q('select employee_id from appointment_requests where id=$1',[id2]))[0].employee_id,b)
    await db.exec("update appointment_settings set enabled=false;")
    await assert.rejects(q("select ndjc_private.employee_booking_slots('a',$1,null,30,null)",[dish]), /disabled/)
    await assert.rejects(q("select ndjc_private.booking_slots_for_duration('a',$1,null,30)",[dish]), /disabled/)
    const [slots] = await q("select ndjc_private.employee_booking_slots('a',$1,$2,30,$3) slots",[dish,id,a])
    assert.ok(slots.slots.days.find(d => d.date === day).times.some(t => t.available))
    const [plain] = await q("select ndjc_private.booking_slots_for_duration('a',$1,$2,30) slots",[dish,id])
    assert.ok(plain.slots.days.length)
    await db.exec("set test.actor='guest'")
    await assert.rejects(q("select ndjc_private.employee_booking_slots('a',$1,$2,30,$3)",[dish,id,a]), /disabled/)
    await db.exec("set test.actor='merchant'")
    await q("update appointment_requests set preferred_time='11:00' where id=$1",[id])
    await assert.rejects(q("insert into appointment_requests values ('00000000-0000-4000-8000-000000000006','a',null,$1,'confirmed',$2,'12:00',($2||' 12:00')::timestamp,($2||' 12:30')::timestamp,30,'UTC')",[dish,day]), /disabled/)
  } finally { await db.close() }
})
