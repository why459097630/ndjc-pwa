const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('localized public and merchant names are searched and ordered before paging', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
      create function public.can_read_public_store(text) returns boolean language sql as $$ select $1='a' $$;
      create function public.can_manage_store(text) returns boolean language sql as $$ select current_user='authenticated' and $1='a' $$;
      create table categories(id uuid primary key,store_id text,name text,name_i18n jsonb);
      create table dishes(id uuid primary key,store_id text,name text,name_i18n jsonb,category_id uuid,
        price numeric,discount_price numeric,hidden boolean,recommended boolean,tags jsonb,created_at timestamptz);
      grant usage on schema auth to authenticated;
      grant select on categories,dishes to anon,authenticated;
      insert into dishes values
      ('00000000-0000-4000-8000-000000000001','a','First','{"en":"Zebra","zh":"剪发"}',null,10,null,false,false,'[]',now()),
      ('00000000-0000-4000-8000-000000000002','a','Second','{"en":"Apple"}',null,20,null,false,false,'[]',now()),
      ('00000000-0000-4000-8000-000000000003','a','Hidden','{"en":"Secret"}',null,30,null,true,false,'[]',now()),
      ('00000000-0000-4000-8000-000000000004','b','Other','{"en":"Other"}',null,30,null,false,false,'[]',now());
    `)
    const file = readdirSync('supabase/migrations').find(f => f.endsWith('_catalog_query_display_language.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    await db.exec('set role anon')
    const pub = (search, sort, offset=0) => db.query(
      "select name from ndjc_public_catalog_page('a',null,$1,null,false,false,null,null,$2,1,$3,'en')", [search,sort,offset])
    assert.deepEqual((await pub('Zebra','Default')).rows.map(r=>r.name), ['First'])
    assert.deepEqual((await pub(null,'NameAsc')).rows.map(r=>r.name), ['Second'])
    assert.deepEqual((await pub(null,'NameAsc',1)).rows.map(r=>r.name), ['First'])
    assert.deepEqual((await pub(null,'NameDesc')).rows.map(r=>r.name), ['First'])
    assert.deepEqual((await pub(null,'NameDesc',1)).rows.map(r=>r.name), ['Second'])
    assert.deepEqual((await pub('Secret','Default')).rows, [])
    await db.exec('reset role; set role authenticated; set test.uid=\'00000000-0000-4000-8000-000000000001\'')
    const admin = await db.query("select name from ndjc_admin_catalog_page('a',null,'Zebra',false,false,false,null,null,'NameAsc',20,0,'en')")
    assert.deepEqual(admin.rows.map(r=>r.name), ['First'])
    const adminPage = (sort, offset) => db.query(
      "select name from ndjc_admin_catalog_page('a',null,null,false,false,false,null,null,$1,1,$2,'en')", [sort, offset])
    assert.deepEqual((await adminPage('NameAsc', 0)).rows.map(r=>r.name), ['Second'])
    assert.deepEqual((await adminPage('NameDesc', 0)).rows.map(r=>r.name), ['First'])
    assert.deepEqual((await adminPage('NameDesc', 2)).rows.map(r=>r.name), ['Second'])
    await assert.rejects(db.query("select * from ndjc_admin_catalog_page('b',null,null,false,false,false,null,null,'Default',20,0,'en')"), /denied/)
  } finally { await db.close() }
})
