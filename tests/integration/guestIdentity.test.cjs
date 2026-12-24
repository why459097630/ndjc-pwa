const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

test('guest sessions are reused and scoped requests never use an unverified ID', async t => {
  process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.invalid'
  process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY = 'test-anon-key'
  const id = '11111111-1111-4111-8111-111111111111'
  const expires = Math.floor(Date.now() / 1000) + 3600
  const payload = Buffer.from(JSON.stringify({ sub: id, role: 'authenticated', is_anonymous: true, exp: expires })).toString('base64url')
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (input) => {
    assert.match(String(input), /\/auth\/v1\/signup/)
    calls++
    return Response.json({
      access_token: 'e30.' + payload + '.signature', refresh_token: 'refresh',
      token_type: 'bearer', expires_in: 3600, expires_at: expires,
      user: { id, is_anonymous: true, aud: 'authenticated', role: 'authenticated',
        app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
    })
  })
  const identity = require('../../.cache/ndjc-catalog-tests/src/features/feature-showcase-web/auth/showcaseGuestIdentity.js')
  const [a, b] = await Promise.all([identity.ensureShowcaseGuestSession(), identity.ensureShowcaseGuestSession()])
  assert.equal(a.user.id, id)
  assert.equal(b.user.id, id)
  assert.equal(calls, 1)
  assert.equal(await identity.getShowcaseScopedAuthorization(id), 'Bearer ' + a.access_token)
  await assert.rejects(identity.getShowcaseScopedAuthorization('someone-else'))
  assert.equal((await identity.ensureShowcaseGuestSession()).user.id, id)
  assert.equal(calls, 1)
})

test('database enforces guest ownership, store scope, sender and immutable fields @PRIV-02 @CHAT-06 @SYNC-03', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create role service_role bypassrls;
      create schema auth;
      create function auth.jwt() returns jsonb language sql stable as
        $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(auth.jwt()->>'sub', '')::uuid $$;
      create function auth.role() returns text language sql stable as
        $$ select auth.jwt()->>'role' $$;
      create function public.ndjc_current_client_id() returns text language sql stable as
        $$ select current_setting('test.client', true) $$;
      create function public.can_read_public_store(s text) returns boolean language sql stable as
        $$ select s = current_setting('test.store', true) $$;
      create function public.can_manage_store(s text) returns boolean language sql stable as
        $$ select auth.uid() = '33333333-3333-4333-8333-333333333333'::uuid and s = 'store-a' $$;
      create function public.can_write_store(s text) returns boolean language sql stable as $$ select true $$;
      create function public.can_chat_public_store(p_store_id text, p_client_id text) returns boolean language sql stable as
        $$ select false $$;
      create function public.cleanup_push_devices(integer) returns integer language sql as $$ select 0 $$;
      create function public.refresh_store_usage_stats() returns void language sql as $$ select $$;
      create table public.chat_conversations (
        store_id text, client_id text, conversation_id text primary key,
        customer_name text, customer_contact text, updated_at timestamptz, pinned boolean);
      create table public.chat_messages (
        id text primary key, store_id text, client_id text, conversation_id text,
        sender_role text, role text, sender_id text, body text, read_at timestamptz);
      create table public.chat_relay (
        id text primary key, store_id text, client_id text, conversation_id text, from_role text);
      create table public.appointment_requests (
        id text primary key, store_id text, client_id text, status text, cancelled_by text,
        cancelled_at timestamptz, updated_at timestamptz, customer_contact text);
      create table public.push_devices (id text);
      alter table public.chat_conversations enable row level security;
      alter table public.chat_messages enable row level security;
      alter table public.chat_relay enable row level security;
      alter table public.appointment_requests enable row level security;
      alter table public.push_devices enable row level security;
      create policy conversations_access on public.chat_conversations for all to authenticated
        using (public.can_manage_store(store_id) or public.can_chat_public_store(store_id, client_id))
        with check (public.can_manage_store(store_id) or public.can_chat_public_store(store_id, client_id));
      create policy messages_access on public.chat_messages for all to authenticated
        using (public.can_manage_store(store_id) or public.can_chat_public_store(store_id, client_id))
        with check (public.can_manage_store(store_id) or public.can_chat_public_store(store_id, client_id));
      create policy bookings_access on public.appointment_requests for all to authenticated
        using (public.can_manage_store(store_id) or public.can_chat_public_store(store_id, client_id))
        with check (public.can_manage_store(store_id) or public.can_chat_public_store(store_id, client_id));
      grant usage on schema public, auth to authenticated, anon, service_role;
      grant select, insert, update, delete on all tables in schema public to authenticated, anon, service_role;
    `)
    const migration = fs.readFileSync(path.join(__dirname, '../../supabase/migrations/20261219060146_guest_anonymous_identity.sql'), 'utf8')
    await db.exec(migration)
    const a = '11111111-1111-4111-8111-111111111111'
    const b = '22222222-2222-4222-8222-222222222222'
    const merchant = '33333333-3333-4333-8333-333333333333'
    await db.exec(`
      insert into chat_conversations(store_id,client_id,conversation_id) values
        ('store-a','${a}','cloud:store-a:${a}'), ('store-a','${b}','cloud:store-a:${b}');
      insert into chat_messages(id,store_id,client_id,conversation_id,sender_role,body) values
        ('ma','store-a','${a}','cloud:store-a:${a}','user','A'),
        ('mb','store-a','${b}','cloud:store-a:${b}','user','B'),
        ('other','store-b','${b}','cloud:store-b:${b}','user','Other store');
      insert into appointment_requests(id,store_id,client_id,status,customer_contact) values
        ('ba','store-a','${a}','pending','A'), ('bb','store-a','${b}','pending','B');
      set role authenticated;
    `)
    async function claims(id, anonymous, client = id, store = 'store-a') {
      await db.query("select set_config('request.jwt.claims',$1,false),set_config('test.client',$2,false),set_config('test.store',$3,false)",
        [JSON.stringify({ sub: id, role: 'authenticated', is_anonymous: anonymous }), client, store])
    }
    await claims(a, true)
    assert.deepEqual((await db.query('select id from chat_messages order by id')).rows.map(x => x.id), ['ma'])
    assert.deepEqual((await db.query('select id from appointment_requests order by id')).rows.map(x => x.id), ['ba'])
    await claims(b, true)
    assert.deepEqual((await db.query('select id from chat_messages order by id')).rows.map(x => x.id), ['mb'])
    assert.deepEqual((await db.query('select id from appointment_requests order by id')).rows.map(x => x.id), ['bb'])
    await claims(a, true, b)
    assert.equal((await db.query('select * from chat_messages')).rows.length, 0)
    assert.equal((await db.query('select * from appointment_requests')).rows.length, 0)
    await claims(a, true, a, 'store-b')
    assert.equal((await db.query('select * from chat_messages')).rows.length, 0)
    await claims(a, true)
    await assert.rejects(db.exec(`insert into chat_messages(id,store_id,client_id,conversation_id,sender_role)
      values ('spoof','store-a','${a}','cloud:store-a:${b}','user')`))
    await assert.rejects(db.exec(`insert into chat_messages(id,store_id,client_id,conversation_id,sender_role)
      values ('spoof','store-a','${a}','cloud:store-a:${a}','merchant')`))
    await assert.rejects(db.exec("update appointment_requests set customer_contact='changed' where id='ba'"))
    await db.exec("update appointment_requests set status='cancelled',cancelled_by='customer' where id='ba'")
    await db.exec("update chat_messages set read_at=now() where id='ma'")
    await assert.rejects(db.exec("update chat_messages set body='changed' where id='ma'"))
    await claims(merchant, false, '')
    assert.equal((await db.query('select * from chat_messages')).rows.length, 2)
    assert.equal((await db.query("update chat_messages set read_at=now() where id='other' returning id")).rows.length, 0)
    await db.exec('reset role')
    assert.equal((await db.query("select read_at from chat_messages where id='other'")).rows[0].read_at, null)
    await db.exec('set role anon')
    assert.equal((await db.query('select * from chat_messages')).rows.length, 0)
  } finally {
    await db.close()
  }
})
