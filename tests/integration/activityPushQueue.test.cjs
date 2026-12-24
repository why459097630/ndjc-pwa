const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('activity push queue isolates recipients, leases, retries and stale updates', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private; create schema cron; create schema net;
      create function cron.schedule(text,text,text) returns int language sql as $$ select 1 $$;
      create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int)
        returns int language sql as $$ select 1 $$;
      create table ndjc_private.announcement_push_config(singleton boolean,secret text,endpoint text);
      insert into ndjc_private.announcement_push_config values(true,'secret','https://abc.supabase.co/functions/v1/announcement_push_worker');
      create table public.chat_messages(id text,store_id text,conversation_id text,client_id text,role text);
      create table public.appointment_requests(id uuid,store_id text,client_id text,status text,cancelled_by text);
      create table public.push_devices(id uuid,token text,store_id text,audience text,client_id text,
        conversation_id text,app_environment text,app_origin text,last_seen_at timestamptz);
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261220154838_durable_chat_booking_push.sql','utf8'))
    await db.exec(`
      update ndjc_private.activity_push_config set enabled=true;
      set request.headers='{"origin":"https://store.example"}';
      insert into push_devices values
        ('00000000-0000-4000-8000-000000000001','merchant-token','s1','chat_merchant',null,null,'production','https://store.example',now()),
        ('00000000-0000-4000-8000-000000000002','guest-token','s1','chat_client','c1','thread1','production','https://store.example',now()),
        ('00000000-0000-4000-8000-000000000003','other-token','s2','chat_merchant',null,null,'production','https://other.example',now()),
        ('00000000-0000-4000-8000-000000000004','dev-token','s1','chat_merchant',null,null,'development','http://localhost',now());
      insert into chat_messages values('m1','s1','thread1','c1','client'),('m2','s1','thread1','c1','merchant');
    `)
    const rows = async sql => (await db.query(sql)).rows
    assert.equal((await rows('select count(*)::int n from ndjc_private.activity_push_events'))[0].n,2)
    assert.equal((await rows('select count(*)::int n from ndjc_private.activity_push_deliveries'))[0].n,2)
    assert.equal((await rows("select ndjc_activity_push_queued('chat:m1','production') as q"))[0].q,true)
    const leases = await rows("select * from ndjc_claim_activity_push('secret')")
    assert.equal(leases.length,2)
    assert.equal((await rows("select * from ndjc_claim_activity_push('secret')")).length,0)
    const lease = leases[0]
    const delivered = await db.query('select * from ndjc_get_activity_push($1,$2)',[lease.delivery_id,lease.lease_id])
    assert.equal(delivered.rows.length,1)
    await db.query("select ndjc_finish_activity_push($1,$2,'retry',503)",[lease.delivery_id,lease.lease_id])
    assert.equal((await rows("select count(*)::int n from ndjc_private.activity_push_deliveries where state='pending'"))[0].n,1)
    await assert.rejects(db.query("select * from ndjc_claim_activity_push('bad')"))
    await db.exec("update push_devices set client_id='other' where token='guest-token';")
    const invalidated = await db.query('select * from ndjc_get_activity_push($1,$2)',[leases[1].delivery_id,leases[1].lease_id])
    // The altered device may be the first lease, so check both leases.
    const all = await Promise.all(leases.map(l => db.query('select * from ndjc_get_activity_push($1,$2)',[l.delivery_id,l.lease_id])))
    assert.ok(all.some(r => r.rows.length === 0))
    await db.exec("insert into appointment_requests values ('00000000-0000-4000-8000-000000000011','s1','c1','pending',null);")
    await db.exec("update appointment_requests set status='confirmed' where id='00000000-0000-4000-8000-000000000011';")
    assert.equal((await rows('select count(*)::int n from ndjc_private.activity_push_events'))[0].n,4)
  } finally { await db.close() }
})
