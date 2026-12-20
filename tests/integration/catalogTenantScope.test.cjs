const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('catalog category uniqueness, tenant references and hidden image reads', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql as
        $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select current_user='authenticated' and $1=current_setting('test.store', true) $$;
      create function public.can_write_store(text) returns boolean language sql as
        $$ select public.can_manage_store($1) $$;
      create function public.can_read_public_store(text) returns boolean language sql as
        $$ select $1 in ('a','b') $$;
      create table categories(id uuid primary key, store_id text not null, name text not null,
        name_i18n jsonb not null default '{}', sort_order int, created_at timestamptz default now());
      create table dishes(id uuid primary key, store_id text not null, name text not null, name_i18n jsonb,
        description text, description_i18n jsonb, category_id uuid references categories(id) on delete set null,
        price numeric, discount_price numeric, booking_duration_minutes int, recommended boolean, sold_out boolean,
        hidden boolean, image_url text, image_variants jsonb, tags jsonb, click_count int, updated_at bigint,
        constraint uq_dishes_store_id_id unique(store_id,id));
      create table dish_images(id uuid primary key default gen_random_uuid(), store_id text not null,
        dish_id uuid references dishes(id) on delete cascade, image_url text, sort_order int);
      grant usage on schema auth to authenticated, anon;
      grant select on categories,dishes,dish_images to anon, authenticated;
      grant insert,update,delete on categories,dishes,dish_images to authenticated;
      alter table dishes enable row level security;
      alter table dish_images enable row level security;
      create policy dish_read on dishes for select using
        (can_manage_store(store_id) or (can_read_public_store(store_id) and not coalesce(hidden,false)));
      create policy "pwa scoped read dish_images" on dish_images for select using (true);
      create policy category_write on categories to authenticated using (can_manage_store(store_id)) with check (can_manage_store(store_id));
      create policy dish_write on dishes for all to authenticated using (can_manage_store(store_id)) with check (can_manage_store(store_id));
      create policy image_write on dish_images for all to authenticated using (can_manage_store(store_id)) with check (can_manage_store(store_id));
    `)
    const migrations = readdirSync('supabase/migrations')
    for (const suffix of ['_catalog_atomic_save_and_tenant_integrity.sql', '_catalog_category_and_image_scope.sql']) {
      await db.exec(readFileSync('supabase/migrations/' + migrations.find(x => x.endsWith(suffix)), 'utf8'))
    }
    const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002'
    const visible='00000000-0000-4000-8000-000000000003', hidden='00000000-0000-4000-8000-000000000004'
    await db.query('insert into categories(id,store_id,name) values ($1,$2,$3),($4,$5,$6)', [a,'a','Hair',b,'b','Hair'])
    await assert.rejects(db.query('insert into categories(id,store_id,name) values (gen_random_uuid(),$1,$2)', ['a',' hair ']), /duplicate/)
    await assert.rejects(db.query('insert into dishes(id,store_id,name,category_id) values ($1,$2,$3,$4)', [visible,'a','Bad',b]), /foreign key/)
    await db.query('insert into dishes(id,store_id,name,category_id,hidden) values ($1,$2,$3,$4,false),($5,$2,$6,$4,true)', [visible,'a','Visible',a,hidden,'Hidden'])
    await assert.rejects(db.query('insert into dish_images(store_id,dish_id,image_url) values ($1,$2,$3)', ['b',visible,'bad']), /foreign key/)
    await db.query('insert into dish_images(store_id,dish_id,image_url) values ($1,$2,$3),($1,$4,$5)', ['a',visible,'public',hidden,'secret'])
    await db.exec('set role anon')
    assert.deepEqual((await db.query('select image_url from dish_images')).rows.map(x => x.image_url), ['public'])
    await db.exec(`reset role; set role authenticated; set test.store='a'; set test.uid='${a}'`)
    assert.equal((await db.query('select image_url from dish_images')).rows.length, 2)
    const saved = await db.query('select ndjc_save_catalog_item($1,$2::jsonb,$3,$4::text[]) as ok',
      ['a', JSON.stringify({ id: hidden, name: 'Hidden', description: 'Description', price: 10, hidden: true }), ' hair ', ['secret']])
    assert.equal(saved.rows[0].ok, true)
    await db.exec('reset role')
    await db.query('delete from categories where id=$1', [a])
    assert.equal((await db.query('select category_id from dishes where id=$1', [visible])).rows[0].category_id, null)
    await db.query('delete from dishes where id=$1', [visible])
    assert.equal((await db.query('select count(*)::int n from dish_images')).rows[0].n, 1)
    await db.exec('set role authenticated')
    const fresh = '00000000-0000-4000-8000-000000000005'
    const created = await db.query('select ndjc_save_catalog_item($1,$2::jsonb,$3,$4::text[]) as ok',
      ['a', JSON.stringify({ id: fresh, name: 'New', description: 'Description', price: 12 }), 'Care', ['fresh']])
    assert.equal(created.rows[0].ok, true)
    assert.equal((await db.query('select c.name from dishes d join categories c on c.id=d.category_id where d.id=$1', [fresh])).rows[0].name, 'Care')
  } finally { await db.close() }
})
