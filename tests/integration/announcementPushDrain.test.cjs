const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('publishing wakes once and claims bounded announcement batches', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private; create schema net;
      create table public.announcements(id uuid primary key, store_id text, status text);
      create table public.push_devices(id uuid primary key default gen_random_uuid(), store_id text,
        audience text, token text, app_environment text, app_origin text, last_seen_at timestamptz);
      create table net.requests(id bigint generated always as identity);
      create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer)
      returns bigint language sql as $$ insert into net.requests default values returning id $$;
    `)
    let initial = fs.readFileSync('supabase/migrations/20261219084857_announcement_push_delivery.sql', 'utf8')
    initial = initial.replace(/select cron\.schedule\('ndjc_announcement_push'[^\n]*\);/, '')
    await db.exec(initial)
    await db.exec(fs.readFileSync('supabase/migrations/20261219091151_announcement_push_scope_guard.sql', 'utf8'))
    await db.exec(fs.readFileSync('supabase/migrations/20261228061404_announcement_push_drain.sql', 'utf8'))
    await db.exec(`
      update ndjc_private.announcement_push_config set endpoint='https://test.supabase.co/functions/v1/announcement_push_worker';
      insert into public.announcements values ('11111111-1111-4111-8111-111111111111','s','published');
      insert into public.push_devices(store_id,audience,token,app_environment,app_origin)
      select 's','announcement_subscriber','token-'||i,'production','https://a.test' from generate_series(1,70) i;
    `)
    const enqueue = () => db.query(`select ndjc_private.enqueue_announcement_push('s',
      '11111111-1111-4111-8111-111111111111','https://a.test','production') as id`)
    const first = (await enqueue()).rows[0].id
    assert.equal((await enqueue()).rows[0].id, first)
    assert.equal((await db.query('select count(*)::int n from net.requests')).rows[0].n, 1)
    const secret = (await db.query('select secret from ndjc_private.announcement_push_config')).rows[0].secret
    await assert.rejects(db.query("select public.ndjc_wake_announcement_push('wrong')"))
    const claim = async () => (await db.query('select * from public.ndjc_claim_announcement_push($1)', [secret])).rows.length
    assert.deepEqual([await claim(), await claim(), await claim(), await claim()], [32,32,6,0])
    await db.query('select public.ndjc_wake_announcement_push($1)', [secret])
    assert.equal((await db.query('select count(*)::int n from net.requests')).rows[0].n, 1)
  } finally { await db.close() }
})
