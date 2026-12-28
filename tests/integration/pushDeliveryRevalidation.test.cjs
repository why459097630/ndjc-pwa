const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('delivery rechecks read state, merchant membership, recipient and booking status', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private;
      create table public.store_memberships(store_id text, auth_user_id uuid, is_active boolean);
      create table public.push_devices(id uuid primary key, store_id text, audience text, token text,
        client_id text, merchant_id text, conversation_id text, app_environment text, app_origin text);
      create table ndjc_private.activity_push_events(id uuid primary key, store_id text, payload jsonb,
        environment text, origin text);
      create table ndjc_private.activity_push_deliveries(id uuid primary key, event_id uuid, device_id uuid,
        audience text, client_id text, merchant_id text, conversation_id text, lease_id uuid, state text, lease_until timestamptz);
      create table public.chat_messages(id text, store_id text, conversation_id text, client_id text, role text, is_read boolean);
      create table public.appointment_requests(id uuid, store_id text, status text, preferred_date text, preferred_time text);
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261228061116_push_delivery_revalidation.sql', 'utf8'))
    const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
    const [event, device, delivery, lease, merchant, guestDevice, guestDelivery, booking, bookingEvent, bookingDelivery] =
      Array.from({ length: 10 }, (_, i) => id(i + 1))
    await db.query("insert into public.store_memberships values ('s',$1,true)", [merchant])
    await db.query(`insert into public.push_devices values
      ($1,'s','chat_merchant','m',null,$2,'__merchant__','production',null),
      ($3,'s','chat_client','g','guest',null,'c','production',null)`, [device, merchant, guestDevice])
    await db.query(`insert into ndjc_private.activity_push_events values
      ($1,'s','{"type":"chat_message","message_id":"m","conversation_id":"c","target_client_id":"guest"}','production','https://a.test')`, [event])
    await db.exec("insert into public.chat_messages values ('m','s','c','guest','client',false)")
    await db.query(`insert into ndjc_private.activity_push_deliveries values
      ($1,$2,$3,'chat_merchant',null,$4,'__merchant__',$5,'leased',now()+interval '1 hour')`,
      [delivery,event,device,merchant,lease])
    const read = async d => (await db.query('select * from public.ndjc_get_activity_push($1,$2)', [d,lease])).rows
    assert.equal((await read(delivery)).length, 1)
    await db.query('update public.store_memberships set is_active=false')
    assert.equal((await read(delivery)).length, 0)
    await db.query('update public.store_memberships set is_active=true')
    await db.exec('update public.chat_messages set is_read=true')
    assert.equal((await read(delivery)).length, 0)
    await db.exec(`update public.chat_messages set is_read=false,role='merchant'`)
    await db.query(`insert into ndjc_private.activity_push_deliveries values
      ($1,$2,$3,'chat_client','guest',null,'c',$4,'leased',now()+interval '1 hour')`,
      [guestDelivery,event,guestDevice,lease])
    assert.equal((await read(guestDelivery)).length, 1)
    await db.exec("update public.chat_messages set client_id='other'")
    assert.equal((await read(guestDelivery)).length, 0)
    await db.query(`insert into ndjc_private.activity_push_events values
      ($1,'s',jsonb_build_object('type','appointment_status','appointment_id',$2::text,'appointment_status','confirmed'),'production','https://a.test')`,
      [bookingEvent, booking])
    await db.query("insert into public.appointment_requests values ($1,'s','confirmed',null,null)", [booking])
    await db.query(`insert into ndjc_private.activity_push_deliveries values
      ($1,$2,$3,'chat_client','guest',null,'c',$4,'leased',now()+interval '1 hour')`,
      [bookingDelivery,bookingEvent,guestDevice,lease])
    assert.equal((await read(bookingDelivery)).length, 1)
    await db.exec("update public.appointment_requests set status='cancelled'")
    assert.equal((await read(bookingDelivery)).length, 0)
    await db.query("update ndjc_private.activity_push_deliveries set lease_until=now()-interval '1 second'")
    assert.equal((await read(delivery)).length, 0)
  } finally { await db.close() }
})
