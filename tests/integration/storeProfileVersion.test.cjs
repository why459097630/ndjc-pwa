const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('profile versions advance and translations survive default text edits', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create table public.store_profiles (
        store_id text primary key, title text, subtitle text, description text, address text,
        hours text, business_status text, title_i18n jsonb not null default '{}',
        subtitle_i18n jsonb not null default '{}', description_i18n jsonb not null default '{}',
        address_i18n jsonb not null default '{}', hours_i18n jsonb not null default '{}',
        business_status_i18n jsonb not null default '{}', updated_at timestamptz
      );
      insert into store_profiles(store_id,title,title_i18n) values ('a','Old','{"default":"Old","zh":"旧"}');
    `)
    await db.exec(readFileSync('supabase/migrations/20261220061838_protect_store_profile_versions.sql', 'utf8'))
    const initial = (await db.query("select updated_at::text as version from store_profiles where store_id='a'")).rows[0].version
    const saved = (await db.query("update store_profiles set title='New' where store_id='a' and updated_at=$1::timestamptz returning updated_at::text as version,title_i18n", [initial])).rows[0]
    assert.notEqual(saved.version, initial)
    assert.deepEqual(saved.title_i18n, { default: 'New', zh: '旧' })
    const stale = await db.query("update store_profiles set title='Stale' where store_id='a' and updated_at=$1::timestamptz returning store_id", [initial])
    assert.equal(stale.rows.length, 0)
    const inserted = (await db.query("insert into store_profiles(store_id,title) values ('b','Second') returning title_i18n,updated_at")).rows[0]
    assert.equal(inserted.title_i18n.default, 'Second')
    assert.ok(inserted.updated_at)
  } finally { await db.close() }
})
