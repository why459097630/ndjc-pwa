const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('announcement draft versions, publication retries and atomic deletion @EDITNEWS-03 @EDITNEWS-05 @EDITNEWS-06', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema ndjc_private;
      create function auth.uid() returns uuid language sql as $$
        select nullif(current_setting('test.user', true),'')::uuid $$;
      create function public.can_manage_store(s text) returns boolean language sql as $$
        select auth.uid() is not null and s = 'store-a' $$;
      create function public.can_write_store(s text) returns boolean language sql as $$ select s = 'store-a' $$;
      create table public.announcements (
        id uuid primary key, store_id text not null, cover_url text, cover_image_variants jsonb,
        title text, title_i18n jsonb not null default '{}', body text, body_i18n jsonb not null default '{}',
        status text, updated_at timestamptz, created_at timestamptz default now(), view_count int default 0);
      create table public.push_devices (id uuid primary key default gen_random_uuid(),
        store_id text,audience text,token text,app_environment text,app_origin text,last_seen_at timestamptz);
    `)
    const migrations = fs.readdirSync('supabase/migrations')
    const load = suffix => fs.readFileSync('supabase/migrations/' + migrations.find(x => x.endsWith(suffix)), 'utf8')
    await db.exec(load('_announcement_push_delivery.sql').replace(/select cron\.schedule\('ndjc_announcement_push'[^\n]*\);/, ''))
    await db.exec(load('_announcement_push_scope_guard.sql'))
    await db.exec(load('_announcement_write_conflicts.sql'))
    const id = '11111111-1111-4111-8111-111111111111'
    const id2 = '33333333-3333-4333-8333-333333333333'
    const save = (id, body, revision) => db.query("select public.ndjc_save_announcement_draft('store-a',$1,'cover','{}',$2,$3) as a", [id,body,revision])
    const publish = (body, revision) => db.query("select public.ndjc_publish_announcement_checked('store-a',$1,'cover','{}',$2,'https://a.example','production',$3) as a", [id,body,revision])
    await assert.rejects(save(id,'first',null))
    await db.exec("select set_config('test.user','22222222-2222-4222-8222-222222222222',false)")
    assert.equal((await save(id,'first',null)).rows[0].a.revision, 1)
    assert.equal((await save(id,'second',1)).rows[0].a.revision, 2)
    await assert.rejects(save(id,'stale',1), /changed/)
    assert.equal((await save(id,'second',1)).rows[0].a.revision, 2)
    await assert.rejects(publish('stale',1), /changed/)
    const result = (await publish('second',2)).rows[0].a
    assert.equal(result.announcement.status, 'published')
    assert.equal((await publish('second',2)).rows[0].a.event_id, result.event_id)
    await assert.rejects(publish('different',2), /different content/)
    await assert.rejects(save(id,'changed after publication',3), /published/)
    await save(id2,'other draft',null)
    await assert.rejects(db.query("select public.ndjc_delete_announcement_drafts('store-a',$1)", [JSON.stringify([{id:id2,revision:1},{id,revision:2}])]))
    assert.equal((await db.query('select count(*)::int as n from public.announcements where id=$1',[id2])).rows[0].n, 1)
    await db.query("select public.ndjc_delete_announcement_drafts('store-a',$1)", [JSON.stringify([{id:id2,revision:1}])])
    assert.equal((await db.query('select count(*)::int as n from public.announcements where id=$1',[id2])).rows[0].n, 0)
  } finally { await db.close() }
})
