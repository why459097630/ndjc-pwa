const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

test('同一订阅的双角色队列在商家或游客身份变化后隔离', async () => {
  const { PGlite } = await import('@electric-sql/pglite')
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema ndjc_private;
      create table public.push_devices (
        id uuid primary key, store_id text, audience text, token text,
        client_id text, merchant_id text, conversation_id text, app_environment text, app_origin text
      );
      create table ndjc_private.activity_push_events (
        id uuid primary key, store_id text, payload jsonb, environment text, origin text
      );
      create table ndjc_private.activity_push_deliveries (
        id uuid primary key, event_id uuid, device_id uuid, audience text, client_id text,
        conversation_id text, lease_id uuid, state text, lease_until timestamptz
      );
      create table public.chat_messages (id text, store_id text, conversation_id text);
      create table public.appointment_requests (
        id uuid, store_id text, status text, preferred_date text, preferred_time text
      );
    `)
    const migrations = fs.readdirSync(path.join(__dirname, '../../supabase/migrations'))
    const migration = migrations.find(name => name.endsWith('_dual_role_push_recipient_snapshot.sql'))
    assert.ok(migration)
    await db.exec(fs.readFileSync(path.join(__dirname, '../../supabase/migrations', migration), 'utf8'))
    const ids = Array.from({ length: 9 }, (_, i) => '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'))
    const [merchantDevice, guestDevice, event, merchantDelivery, guestDelivery, lease, newDelivery] = ids
    await db.query(`insert into public.push_devices values
      ($1,'store','chat_merchant','shared-token',null,'merchant-a','__merchant__','production',null),
      ($2,'store','chat_client','shared-token','guest-a',null,'conversation','production',null)`,
      [merchantDevice, guestDevice])
    await db.query(`insert into ndjc_private.activity_push_events values
      ($1,'store','{"type":"chat_message","message_id":"message","conversation_id":"conversation"}',
      'production',null)`, [event])
    await db.exec("insert into public.chat_messages values ('message','store','conversation')")
    await db.query(`insert into ndjc_private.activity_push_deliveries
      (id,event_id,device_id,audience,client_id,conversation_id,lease_id,state,lease_until)
      values ($1,$2,$3,'chat_merchant',null,'__merchant__',$4,'leased',now()+interval '1 hour'),
             ($5,$2,$6,'chat_client','guest-a','conversation',$4,'leased',now()+interval '1 hour')`,
      [merchantDelivery,event,merchantDevice,lease,guestDelivery,guestDevice])
    const read = async id => (await db.query('select * from public.ndjc_get_activity_push($1,$2)', [id, lease])).rows
    assert.equal((await read(merchantDelivery)).length, 1)
    assert.equal((await read(guestDelivery)).length, 1)
    await db.query("update public.push_devices set merchant_id='merchant-b' where id=$1", [merchantDevice])
    assert.equal((await read(merchantDelivery)).length, 0)
    assert.equal((await read(guestDelivery)).length, 1)
    await db.query(`insert into ndjc_private.activity_push_deliveries
      (id,event_id,device_id,audience,conversation_id,lease_id,state,lease_until)
      values ($1,$2,$3,'chat_merchant','__merchant__',$4,'leased',now()+interval '1 hour')`,
      [newDelivery,event,merchantDevice,lease])
    assert.equal((await read(newDelivery)).length, 1)
    await db.query("update public.push_devices set client_id='guest-b' where id=$1", [guestDevice])
    assert.equal((await read(guestDelivery)).length, 0)
    assert.equal((await read(newDelivery)).length, 1)
  } finally {
    await db.close()
  }
})
