const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('public catalog filters and sorts before pagination without the old row cap', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create function public.can_read_public_store(text) returns boolean language sql as $$ select $1 = 'a' $$;
      create table categories(id uuid primary key,store_id text,name text,name_i18n jsonb);
      create table dishes(id uuid primary key,store_id text,name text,category_id uuid,price numeric,
        discount_price numeric,hidden boolean,recommended boolean,tags jsonb,created_at timestamptz);
      grant select on categories,dishes to anon,authenticated;
      insert into categories values ('00000000-0000-4000-8000-000000000001','a','Hair','{"zh":"头发"}');
      insert into dishes select md5(i::text)::uuid,'a','Item ' || i,
        '00000000-0000-4000-8000-000000000001',6002-i,null,false,true,'["tag"]',now()
        from generate_series(1,6001) i;
      insert into dishes values (md5('hidden')::uuid,'a','Secret',null,0.1,null,true,false,'[]',now()),
        (md5('other')::uuid,'b','Other',null,0.1,null,false,false,'[]',now());
    `)
    await db.exec(readFileSync('supabase/migrations/20261220112915_public_catalog_page.sql', 'utf8'))
    await db.exec(readFileSync(require('node:fs').readdirSync('supabase/migrations')
      .filter(name => name.endsWith('_home_public_catalog_guard.sql'))
      .map(name => 'supabase/migrations/' + name)[0], 'utf8'))
    await db.exec('set role anon')
    const page = (store, category, search, tags, sort, limit, offset) => db.query(
      'select name from ndjc_public_catalog_page($1,$2,$3,$4::text[],false,false,null,null,$5,$6,$7)',
      [store,category,search,tags,sort,limit,offset])
    assert.equal((await page('a','头发',null,['tag'],'PriceAsc',1,0)).rows[0].name, 'Item 6001')
    assert.equal((await page('a','Missing',null,[],'Default',20,0)).rows.length, 0)
    assert.equal((await page('a',null,'%',[],'Default',20,0)).rows.length, 0)
    assert.equal((await page('a',null,'Secret',[],'Default',20,0)).rows.length, 0)
    assert.equal((await page('a',null,null,[],'PriceAsc',1,6000)).rows[0].name, 'Item 1')
    await assert.rejects(page('b',null,null,[],'Default',20,0), /unavailable/)
    await assert.rejects(page('a',null,null,[],'Default',201,0), /Invalid/)
    await assert.rejects(page('a',null,null,[],null,20,0), /Invalid/)
    const priced = await db.query(
      'select price from ndjc_public_catalog_page($1,null,null,null,false,false,$2,$3,$4,20,0)',
      ['a', 12.5, 13.5, 'PriceAsc'])
    assert.equal(Number(priced.rows[0].price), 13)
    assert.equal(priced.rows.length, 1)
    const filters = (await db.query('select * from ndjc_public_catalog_filters($1)', ['a'])).rows
    assert.ok(filters.some(row => row.tags.includes('tag')))
  } finally { await db.close() }
})
