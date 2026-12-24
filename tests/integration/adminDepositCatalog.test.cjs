const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('merchant deposit catalog filters before paging and retains access controls', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
      create function public.can_manage_store(text) returns boolean language sql as $$ select current_user='authenticated' and $1='a' $$;
      create table categories(id uuid primary key,store_id text,name text);
      create table dishes(id integer primary key,store_id text,name text,name_i18n jsonb,category_id uuid,
        price numeric,discount_price numeric,hidden boolean,recommended boolean,booking_deposit_required boolean,created_at timestamptz);
      grant usage on schema auth to authenticated,anon;
      grant select on categories,dishes to authenticated,anon;
      insert into categories values ('00000000-0000-4000-8000-000000000001','a','Hair');
      insert into dishes values
      (1,'a','A','{"en":"Apple"}',null,10,null,false,false,false,now()),
      (2,'a','B','{"en":"Blossom"}','00000000-0000-4000-8000-000000000001',20,15,false,true,true,now()),
      (3,'a','C','{"en":"Cherry"}',null,30,null,true,false,true,now()),
      (4,'b','D','{"en":"Date"}',null,40,null,false,true,true,now()),
      (5,'a','E','{"en":"Elm"}',null,50,null,false,false,true,now());
    `)
    const file = readdirSync('supabase/migrations').find(f => f.endsWith('_admin_deposit_catalog_page.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    const query = (store='a', category=null, search=null, recommended=false, sale=false, hidden=false, sort='NameAsc', limit=20, offset=0) =>
      db.query('select id from ndjc_admin_deposit_catalog_page($1,$2,$3,$4,$5,$6,null,null,$7,$8,$9,$10)',
        [store,category,search,recommended,sale,hidden,sort,limit,offset,'en'])
    await db.exec('set role anon')
    await assert.rejects(query(), /permission denied/)
    await db.exec("reset role; set role authenticated")
    await assert.rejects(query(), /denied/)
    await db.exec("set test.uid='00000000-0000-4000-8000-000000000001'")
    assert.deepEqual((await query()).rows.map(r=>r.id), [2,3,5])
    assert.deepEqual((await query('a',null,null,false,false,false,'NameAsc',1,0)).rows.map(r=>r.id), [2])
    assert.deepEqual((await query('a',null,null,false,false,false,'NameAsc',1,1)).rows.map(r=>r.id), [3])
    assert.deepEqual((await query('a','Hair','Blossom',true,true)).rows.map(r=>r.id), [2])
    assert.deepEqual((await query('a',null,null,false,false,true)).rows.map(r=>r.id), [3])
    await assert.rejects(query('b'), /denied/)
    await assert.rejects(query('a',null,null,false,false,false,'Invalid'), /Invalid catalog query/)
  } finally { await db.close() }
})
