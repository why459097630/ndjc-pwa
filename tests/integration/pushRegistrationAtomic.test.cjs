const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('push registration resolves scoped token collisions without transferring unrelated devices', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table public.store_memberships(store_id text, auth_user_id uuid, is_active boolean);
      create table public.push_devices(
        id uuid primary key default gen_random_uuid(), store_id text, audience text, token text,
        device_install_id text, conversation_id text,
        conversation_scope text generated always as (coalesce(conversation_id,'__GLOBAL__')) stored,
        client_id text, merchant_id text, platform text, app_version text, app_origin text,
        app_environment text, updated_at timestamptz, last_seen_at timestamptz);
      create unique index on public.push_devices(store_id,token,audience,conversation_scope);
      create unique index on public.push_devices(store_id,device_install_id,audience,conversation_scope);
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261228060907_push_registration_atomic.sql', 'utf8'))
    const register = async (client, install, token, audience = 'appointment_client', store = 'store-a') => {
      const row = { store_id: store, audience, token, client_id: client, device_install_id: `guest:${client}:${install}`,
        conversation_id: '__appointment_client__', app_environment: 'production' }
      return (await db.query('select public.ndjc_register_push_device($1,$2) as r', [row, install])).rows[0].r
    }
    const first = await register('guest-a', 'install-a', 'token-a')
    assert.equal((await register('guest-a', 'install-a', 'token-a')).id, first.id)
    assert.equal((await register('guest-b', 'install-a', 'token-a')).id, first.id)
    await assert.rejects(register('guest-c', 'install-c', 'token-a'), /another installation/)
    const otherRole = await register('guest-b', 'install-a', 'token-a', 'announcement_subscriber')
    const otherStore = await register('guest-b', 'install-a', 'token-a', 'appointment_client', 'store-b')
    assert.notEqual(otherRole.id, first.id)
    assert.notEqual(otherStore.id, first.id)
    assert.equal((await register('guest-b', 'install-a', 'token-b')).id, first.id)
    // A previously registered token is reassigned to the same guest's new install.
    const second = await register('guest-b', 'install-b', 'token-c')
    assert.equal((await register('guest-b', 'install-a', 'token-c')).id, second.id)
    assert.equal((await db.query("select count(*)::int n from public.push_devices where store_id='store-a' and audience='appointment_client'")).rows[0].n, 1)
    await assert.rejects(db.query('select public.ndjc_register_push_device($1,$2)', [
      { store_id: 'store-a', audience: 'chat_merchant', token: 'x', device_install_id: 'device', merchant_id: '00000000-0000-4000-8000-000000000001' }, 'device'
    ]), /Invalid push registration scope/)
  } finally { await db.close() }
})

test('only supported HTTPS browser push endpoints are accepted', async () => {
  const { isAllowedAnnouncementPushToken: valid } = await import('../../supabase/functions/_shared/announcementPushEndpoint.ts')
  const token = endpoint => 'webpush:' + JSON.stringify({ endpoint, keys: { p256dh: 'key', auth: 'auth' } })
  for (const host of ['fcm.googleapis.com', 'web.push.apple.com', 'updates.push.services.mozilla.com', 'example.notify.windows.com'])
    assert.equal(valid(token('https://' + host + '/push')), true, host)
  for (const endpoint of ['http://fcm.googleapis.com/push', 'https://fcm.googleapis.com.evil.test/push',
    'https://127.0.0.1/push', 'https://user@fcm.googleapis.com/push', 'https://fcm.googleapis.com:8443/push'])
    assert.equal(valid(token(endpoint)), false, endpoint)
  assert.equal(valid('webpush:{}'), false)
})
