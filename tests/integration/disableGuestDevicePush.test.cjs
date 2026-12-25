const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('disable guest push only removes the caller and current store installation', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql as $$ select coalesce(nullif(current_setting('test.jwt',true),''),'{}')::jsonb $$;
      grant usage on schema auth to authenticated,anon;
      create table public.push_devices(store_id text,client_id text,audience text,device_install_id text);
      insert into push_devices values
        ('a','00000000-0000-4000-8000-000000000001','chat_client','guest:00000000-0000-4000-8000-000000000001:web_1'),
        ('a','00000000-0000-4000-8000-000000000001','appointment_client','guest:00000000-0000-4000-8000-000000000001:web_1'),
        ('a','00000000-0000-4000-8000-000000000001','announcement_subscriber','guest:00000000-0000-4000-8000-000000000001:web_1'),
        ('a','00000000-0000-4000-8000-000000000001','chat_client','guest:00000000-0000-4000-8000-000000000001:web_2'),
        ('b','00000000-0000-4000-8000-000000000001','chat_client','guest:00000000-0000-4000-8000-000000000001:web_1'),
        ('a','00000000-0000-4000-8000-000000000002','chat_client','guest:00000000-0000-4000-8000-000000000002:web_1'),
        ('a','00000000-0000-4000-8000-000000000001','chat_merchant','web_1');
    `)
    const file = readdirSync('supabase/migrations').find(f => f.endsWith('_disable_guest_device_push.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    const call = (store='a', device='web_1') => db.query('select ndjc_disable_guest_device_push($1,$2) as n', [store,device])
    await db.exec('set role anon')
    await assert.rejects(call(), /permission denied/)
    await db.exec("reset role; set role authenticated; set test.uid='00000000-0000-4000-8000-000000000001'")
    await assert.rejects(call(), /authorization required/)
    await db.exec(`set test.jwt='{"is_anonymous":true}'`)
    await assert.rejects(call('a',''), /Invalid device scope/)
    assert.equal((await call()).rows[0].n, 3)
    assert.equal((await call()).rows[0].n, 0)
    await db.exec('reset role')
    assert.equal((await db.query('select count(*)::int as n from push_devices')).rows[0].n, 4)
    const announcementFile = readdirSync('supabase/migrations').find(f => f.endsWith('_disable_guest_announcement_push.sql'))
    await db.exec(readFileSync('supabase/migrations/' + announcementFile, 'utf8'))
    await db.exec(`insert into push_devices values
      ('a','00000000-0000-4000-8000-000000000001','announcement_subscriber','web_1'),
      ('a','00000000-0000-4000-8000-000000000001','announcement_subscriber','guest:00000000-0000-4000-8000-000000000001:web_1'),
      ('a','00000000-0000-4000-8000-000000000001','appointment_client','web_1'),
      ('b','00000000-0000-4000-8000-000000000001','announcement_subscriber','web_1'),
      ('a','00000000-0000-4000-8000-000000000002','announcement_subscriber','web_1');`)
    const announcement = () => db.query('select ndjc_disable_guest_announcement_push($1,$2) as n', ['a','web_1'])
    await db.exec('set role anon')
    await assert.rejects(announcement(), /permission denied/)
    await db.exec('reset role; set role authenticated')
    assert.equal((await announcement()).rows[0].n, 2)
    assert.equal((await announcement()).rows[0].n, 0)
    await db.exec('reset role')
    assert.equal((await db.query('select count(*)::int as n from push_devices')).rows[0].n, 7)
  } finally { await db.close() }
})
