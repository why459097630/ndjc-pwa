const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('merchant catalog query sorts and filters before pagination with tenant isolation', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql as
        $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select current_user='authenticated' and $1=current_setting('test.store', true) $$;
      create table categories(id uuid primary key, store_id text, name text);
      create table dishes(id uuid primary key, store_id text, name text, category_id uuid,
        price numeric, discount_price numeric, recommended boolean, hidden boolean,
        created_at timestamptz default now());
      grant usage on schema auth to authenticated, anon;
      grant select on categories,dishes to authenticated;
      alter table dishes enable row level security;
      create policy merchant_read on dishes for select using (can_manage_store(store_id));
    `)
    const file = readdirSync('supabase/migrations').find(f => f.endsWith('_admin_catalog_query.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    await db.exec(`
      insert into categories values ('00000000-0000-4000-8000-000000000001','a','Hair');
      insert into dishes values
      ('00000000-0000-4000-8000-000000000002','a','A','00000000-0000-4000-8000-000000000001',10.9,null,true,false,'2026-01-01'),
      ('00000000-0000-4000-8000-000000000003','a','B','00000000-0000-4000-8000-000000000001',20,10.2,true,true,'2026-01-02'),
      ('00000000-0000-4000-8000-000000000004','b','Other',null,100,null,false,false,'2026-01-03');
      set role authenticated; set test.store='a'; set test.uid='00000000-0000-4000-8000-000000000001';
    `)
    const query = 'select name from ndjc_admin_catalog_page($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)'
    const base = ['a','Hair',null,false,false,false,null,null,'PriceDesc',1,0]
    assert.deepEqual((await db.query(query,base)).rows.map(r=>r.name),['A'])
    assert.deepEqual((await db.query(query,[...base.slice(0,10),1])).rows.map(r=>r.name),['B'])
    assert.deepEqual((await db.query(query,['a',null,null,false,false,false,null,10.5,'Default',20,0])).rows.map(r=>r.name),['B'])
    assert.deepEqual((await db.query(query,['a',null,null,false,true,true,null,null,'Default',20,0])).rows.map(r=>r.name),['B'])
    assert.deepEqual((await db.query(query,['a','Missing',null,false,false,false,null,null,'Default',20,0])).rows,[])
    await assert.rejects(db.query(query,['b',null,null,false,false,false,null,null,'Default',20,0]), /access denied/)
    await db.exec('reset role; set role anon')
    await assert.rejects(db.query(query,base), /permission denied/)
  } finally { await db.close() }
})
