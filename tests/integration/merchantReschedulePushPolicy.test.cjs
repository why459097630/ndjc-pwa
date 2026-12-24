const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const migrations = fs.readdirSync('supabase/migrations')
const migration = suffix => fs.readFileSync('supabase/migrations/' + migrations.find(n => n.endsWith(suffix)), 'utf8')

test('merchant rescheduling and booking push policy enforce ownership, freshness and saved notice @MYBOOK-04', async () => {
  const db = new PGlite()
  const q = async (sql, args = []) => (await db.query(sql, args)).rows
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private; create schema cron; create schema net;
      create function cron.schedule(text,text,text) returns int language sql as $$ select 1 $$;
      create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int)
        returns int language sql as $$ select 1 $$;
      create table ndjc_private.announcement_push_config(singleton boolean,secret text,endpoint text);
      insert into ndjc_private.announcement_push_config values(true,'secret','https://abc.supabase.co/functions/v1/announcement_push_worker');
      create table chat_messages(id text,store_id text,conversation_id text,client_id text,role text);
      create table push_devices(id uuid,token text,store_id text,audience text,client_id text,conversation_id text,
        app_environment text,app_origin text,last_seen_at timestamptz);
      create table appointment_settings(store_id text,employee_booking_enabled boolean);
      create table appointment_requests(id uuid primary key,store_id text,client_id text,status text,cancelled_by text,
        preferred_date text,preferred_time text,booking_start_local timestamp,booking_time_zone text,
        employee_id uuid,source_dish_id uuid,booking_duration_minutes integer,updated_at timestamptz default clock_timestamp());
      create table booking_deposit_payments(booking_id uuid primary key,submitted_at timestamptz,state text,cancel_notice_hours int);
      create function can_manage_store(text) returns boolean language sql as $$
        select $1='a' and current_setting('ndjc.test_actor',true)='merchant' $$;
      create function can_write_store(text) returns boolean language sql as $$ select $1='a' $$;
      create function ndjc_private.employee_booking_slots(text,uuid,uuid,int,uuid) returns jsonb language sql
        as $$ select '{"days":[]}'::jsonb $$;
      create function ndjc_private.booking_slots_for_duration(text,uuid,uuid,int) returns jsonb language sql
        as $$ select '{"days":[]}'::jsonb $$;
      create function prepare_test_interval() returns trigger language plpgsql as $$ begin
        if new.preferred_time='13:00' and new.preferred_time is distinct from old.preferred_time then
          raise exception 'Booking time is no longer available' using errcode='23P01'; end if;
        new.booking_start_local := (new.preferred_date || ' ' || new.preferred_time)::timestamp;
        new.updated_at := clock_timestamp(); return new; end $$;
      create trigger z_prepare before update on appointment_requests for each row execute function prepare_test_interval();
    `)
    await db.exec(migration('_durable_chat_booking_push.sql'))
    await db.exec(migration('_merchant_reschedule_and_booking_push_policy.sql'))
    await db.exec(migration('_reschedule_submitted_bookings_only.sql'))
    await db.exec(`set request.headers='{"origin":"https://store.example"}'; set ndjc.test_actor='merchant';
      insert into appointment_requests(id,store_id,client_id,status,preferred_date,preferred_time,booking_start_local,booking_time_zone,booking_duration_minutes)
        values ('${id(1)}','a','guest','confirmed','2030-01-05','10:00','2030-01-05 10:00','Asia/Shanghai',30),
          ('${id(2)}','a','guest','pending','2030-01-06','10:00','2030-01-06 10:00','Asia/Shanghai',30),
          ('${id(3)}','a','guest','confirmed','2030-01-07','10:00','2030-01-07 10:00','Asia/Shanghai',30);
      insert into booking_deposit_payments values ('${id(1)}',now(),'paid',24),('${id(3)}',null,'awaiting',24);
      insert into push_devices values
        ('${id(101)}','merchant','a','appointment_merchant',null,null,'production',null,now()),
        ('${id(102)}','guest','a','appointment_client','guest',null,'production',null,now()),
        ('${id(103)}','other','a','appointment_client','other',null,'production',null,now());
      update ndjc_private.activity_push_config set enabled=true;
    `)
    const stamp = async n => (await q('select updated_at::text v from appointment_requests where id=$1',[id(n)]))[0].v
    const move = async (n, date, time, version) => q('select * from ndjc_reschedule_booking($1,$2,$3,$4,$5)',
      ['a',id(n),date,time,version || await stamp(n)])
    const events = async () => q('select event_key,payload from ndjc_private.activity_push_events order by created_at,event_key')
    await db.exec("set ndjc.test_actor='guest'")
    await assert.rejects(q('select ndjc_reschedule_slots($1,$2)',['a',id(1)]), /access denied/)
    await assert.rejects(move(1,'2030-01-04','11:00'), /access denied/)
    await assert.rejects(q('update appointment_requests set preferred_time=$1 where id=$2',['11:00',id(1)]), /access denied/)
    await db.exec("set ndjc.test_actor='merchant'")
    await assert.rejects(q('select ndjc_reschedule_slots($1,$2)',['b',id(1)]), /access denied/)
    const original = await stamp(1)
    await assert.rejects(move(1,'2030-01-04','11:00','2000-01-01T00:00:00Z'), /changed/)
    await assert.rejects(move(1,'2030-01-04','13:00'), /no longer available/)
    assert.equal(await stamp(1),original)
    await move(1,'2030-01-04','11:00')
    let e = await events()
    assert.equal(e.length,1)
    assert.equal(e[0].payload.event_type,'appointment_rescheduled')
    assert.equal(e[0].payload.refund_deadline_local,'2030-01-03 11:00')
    assert.equal(e[0].payload.target_client_id,'guest')
    assert.equal((await q('select count(*)::int n from ndjc_private.activity_push_deliveries'))[0].n,1)
    await move(1,'2030-01-04','11:00')
    assert.equal((await events()).length,1)
    await move(1,'2030-01-08','12:00')
    e = await events()
    assert.equal(e.length,2)
    assert.ok(e.some(x => x.payload.refund_deadline_local === '2030-01-07 12:00'))
    const leases = await q("select * from ndjc_claim_activity_push('secret')")
    const readable = await Promise.all(leases.map(l => q('select * from ndjc_get_activity_push($1,$2)',[l.delivery_id,l.lease_id])))
    assert.equal(readable.filter(r => r.length).length,1, 'older reschedule is discarded')
    await move(2,'2030-01-06','11:00')
    assert.equal((await events()).find(x => x.payload.appointment_id === id(2)).payload.refund_deadline_local,undefined)
    await assert.rejects(q('select ndjc_reschedule_slots($1,$2)',['a',id(3)]), /not reschedulable/)
    await assert.rejects(move(3,'2030-01-07','11:00'), /not reschedulable/)
    await assert.rejects(q("update appointment_requests set preferred_time='11:00' where id=$1",[id(3)]), /not reschedulable/)
    assert.equal((await events()).filter(x => x.payload.appointment_id === id(3)).length,0, 'unpaid hold is silent')
    await q("update appointment_requests set status='confirmed' where id=$1",[id(2)])
    await q("update appointment_requests set status='cancelled',cancelled_by='customer' where id=$1",[id(2)])
    await q("update appointment_requests set status='cancelled',cancelled_by='merchant' where id=$1",[id(1)])
    const before = (await events()).length
    await q("update appointment_requests set status='completed' where id=$1",[id(3)])
    await q("update appointment_requests set status='no_show' where id=$1",[id(3)])
    await q('update appointment_requests set employee_id=$1 where id=$2',[id(50),id(3)])
    assert.equal((await events()).length,before)
    e = await events()
    assert.ok(e.some(x => x.payload.type === 'appointment_cancelled' && x.payload.open_as === 'merchant'))
    assert.ok(e.some(x => x.payload.appointment_status === 'confirmed' && x.payload.open_as === 'client'))
    assert.ok(e.some(x => x.payload.appointment_status === 'cancelled' && x.payload.open_as === 'client'))
    await assert.rejects(move(1,'2030-01-09','10:00'), /not reschedulable/)
  } finally { await db.close() }
})
