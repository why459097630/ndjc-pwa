const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

test('announcement transaction, isolation and delivery leases @EDITNEWS-04 @EDITNEWS-05', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema ndjc_private;
      create function auth.uid() returns uuid language sql as $$ select
        nullif(current_setting('test.user', true), '')::uuid $$;
      create function public.can_manage_store(s text) returns boolean language sql as $$
        select auth.uid() is not null and s = 'store-a' $$;
      create function public.can_write_store(s text) returns boolean language sql as $$
        select s = 'store-a' $$;
      create table public.announcements (
        id uuid primary key default gen_random_uuid(), store_id text not null, cover_url text,
        cover_image_variants jsonb, title text, title_i18n jsonb not null default '{}',
        body text, body_i18n jsonb not null default '{}', status text,
        updated_at timestamptz, created_at timestamptz default now(), view_count integer default 0);
      create table public.push_devices (id uuid primary key default gen_random_uuid(),
        store_id text, audience text, token text, app_environment text, app_origin text,
        last_seen_at timestamptz);
      insert into public.push_devices(store_id,audience,token,app_environment,app_origin)
      values ('store-a','announcement_subscriber','one','production','https://a.example'),
       ('store-a','announcement_subscriber','two','production','https://b.example'),
       ('store-a','announcement_subscriber','preview','preview','https://preview.vercel.app'),
       ('store-b','announcement_subscriber','other','production','https://a.example'),
       ('store-a','chat_client','chat','production','https://a.example');
    `)
    const file = fs.readdirSync('supabase/migrations').find(x => x.endsWith('_announcement_push_delivery.sql'))
    let sql = fs.readFileSync(path.join('supabase/migrations', file), 'utf8')
    sql = sql.replace(/select cron\.schedule\('ndjc_announcement_push'[^\n]*\);/, '')
    await db.exec(sql)
    const guard = fs.readdirSync('supabase/migrations').find(x => x.endsWith('_announcement_push_scope_guard.sql'))
    await db.exec(fs.readFileSync(path.join('supabase/migrations', guard), 'utf8'))
    const conflicts = fs.readdirSync('supabase/migrations').find(x => x.endsWith('_announcement_write_conflicts.sql'))
    await db.exec(fs.readFileSync(path.join('supabase/migrations', conflicts), 'utf8'))
    const id = '11111111-1111-4111-8111-111111111111'
    const publish = () => db.query(`select public.ndjc_publish_announcement(
      'store-a', $1, 'https://example.com/cover', '{}'::jsonb, 'hello',
      'https://a.example', 'production') as result`, [id])
    await assert.rejects(publish)
    await db.exec("select set_config('test.user','22222222-2222-4222-8222-222222222222',false)")
    const first = (await publish()).rows[0].result
    assert.equal(first.total, 2)
    const second = (await publish()).rows[0].result
    assert.equal(second.event_id, first.event_id)
    assert.equal((await db.query("select count(*)::int as n from public.announcements where id=$1", [id])).rows[0].n, 1)
    assert.equal((await db.query("select count(*)::int as n from ndjc_private.announcement_push_deliveries")).rows[0].n, 2)
    await assert.rejects(db.query(`select public.ndjc_publish_announcement(
      'store-b', $1, 'cover', null, '', 'https://a.example', 'production')`, [id]))
    await assert.rejects(db.query("select * from public.ndjc_claim_announcement_push('wrong')"))
    const secret = (await db.query('select secret from ndjc_private.announcement_push_config')).rows[0].secret
    const leases = (await db.query('select * from public.ndjc_claim_announcement_push($1)', [secret])).rows
    assert.equal(leases.length, 2)
    assert.equal((await db.query('select * from public.ndjc_claim_announcement_push($1)', [secret])).rows.length, 0)
    const lease = leases[0]
    const device = (await db.query('select device_id from public.ndjc_get_announcement_push($1,$2)',
      [lease.delivery_id, lease.lease_id])).rows[0].device_id
    await db.query("update public.push_devices set app_environment='preview' where id=$1", [device])
    assert.equal((await db.query('select * from public.ndjc_get_announcement_push($1,$2)',
      [lease.delivery_id, lease.lease_id])).rows.length, 0)
    await db.query("update public.push_devices set app_environment='production' where id=$1", [device])
    assert.equal((await db.query('select * from public.ndjc_get_announcement_push($1,$2)',
      [lease.delivery_id, lease.lease_id])).rows.length, 1)
    await db.query("select public.ndjc_finish_announcement_push($1,$2,'retry',503)",
      [lease.delivery_id, lease.lease_id])
    assert.equal((await db.query('select state from ndjc_private.announcement_push_deliveries where id=$1',
      [lease.delivery_id])).rows[0].state, 'pending')
    await db.query("select public.ndjc_finish_announcement_push($1,$2,'sent',201)",
      [leases[1].delivery_id, leases[1].lease_id])
    assert.equal((await db.query('select * from public.ndjc_get_announcement_push($1,$2)',
      [leases[1].delivery_id, leases[1].lease_id])).rows.length, 0)
    // Preview subscriptions are isolated by origin, including on delivery.
    await db.exec(`insert into public.push_devices(store_id,audience,token,app_environment,app_origin)
      values ('store-a','announcement_subscriber','wrong-preview','preview','https://other.vercel.app'),
       ('store-a','announcement_subscriber','preview','preview','https://preview.vercel.app')`)
    const previewId = '33333333-3333-4333-8333-333333333333'
    const checkedPublish = (body) => db.query(`select public.ndjc_publish_announcement_checked(
      'store-a', $1, 'cover', '{}'::jsonb, $2, 'https://preview.vercel.app', 'preview', null) as result`, [previewId, body])
    const preview = (await checkedPublish('preview')).rows[0].result
    assert.equal(preview.total, 1)
    assert.equal((await checkedPublish('preview')).rows[0].result.event_id, preview.event_id)
    await assert.rejects(checkedPublish('changed'))
    const [previewLease] = (await db.query('select * from public.ndjc_claim_announcement_push($1)', [secret])).rows
    assert.ok(previewLease)
    await db.query("update ndjc_private.announcement_push_deliveries set lease_until=now()-interval '1 second' where id=$1", [previewLease.delivery_id])
    const [renewed] = (await db.query('select * from public.ndjc_claim_announcement_push($1)', [secret])).rows
    assert.equal(renewed.delivery_id, previewLease.delivery_id)
    assert.notEqual(renewed.lease_id, previewLease.lease_id)
    await db.query("select public.ndjc_finish_announcement_push($1,$2,'sent',201)", [previewLease.delivery_id, previewLease.lease_id])
    assert.equal((await db.query('select state from ndjc_private.announcement_push_deliveries where id=$1',
      [renewed.delivery_id])).rows[0].state, 'leased')
    await db.query("update ndjc_private.announcement_push_deliveries set attempts=5 where id=$1", [renewed.delivery_id])
    await db.query("select public.ndjc_finish_announcement_push($1,$2,'retry',503)", [renewed.delivery_id, renewed.lease_id])
    assert.equal((await db.query('select state from ndjc_private.announcement_push_deliveries where id=$1',
      [renewed.delivery_id])).rows[0].state, 'dead')
    await db.exec("update public.announcements set status='draft'")
    assert.equal((await db.query('select * from public.ndjc_get_announcement_push($1,$2)',
      [lease.delivery_id, lease.lease_id])).rows.length, 0)
  } finally { await db.close() }
})

test('announcement endpoints accept only supported HTTPS services', async () => {
  const { isAllowedAnnouncementPushToken: allowed } =
    await import('../../supabase/functions/_shared/announcementPushEndpoint.ts')
  const token = endpoint => 'webpush:' + JSON.stringify({ endpoint, keys: { p256dh: 'a', auth: 'b' } })
  assert.equal(allowed(token('https://fcm.googleapis.com/fcm/send/example')), true)
  assert.equal(allowed(token('https://web.push.apple.com/example')), true)
  for (const url of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x',
    'https://fcm.googleapis.com.example.org/x', 'https://user@fcm.googleapis.com/x']) {
    assert.equal(allowed(token(url)), false)
  }
  assert.equal(allowed('webpush:invalid'), false)
})
