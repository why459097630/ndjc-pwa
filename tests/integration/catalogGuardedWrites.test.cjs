const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('catalog writes guard versions, category identity, translations and deletion', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql as
        $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select $1 = current_setting('test.store', true) $$;
      create function public.can_write_store(text) returns boolean language sql as
        $$ select $1 = current_setting('test.store', true) and current_setting('test.writable', true) = 'yes' $$;
      create table categories(id uuid primary key,store_id text not null,name text not null,
        name_i18n jsonb not null default '{}',sort_order int,created_at timestamptz default now());
      create table dishes(id uuid primary key,store_id text not null,name text not null,name_i18n jsonb not null,
        description text,description_i18n jsonb not null,category_id uuid references categories(id),
        price numeric,discount_price numeric,booking_duration_minutes int,recommended boolean,sold_out boolean,
        hidden boolean,image_url text,image_variants jsonb,tags jsonb,click_count int,updated_at bigint);
      create table dish_images(id uuid primary key default gen_random_uuid(),store_id text not null,
        dish_id uuid references dishes(id) on delete cascade,image_url text,sort_order int);
      grant usage on schema auth to authenticated;
      grant select,insert,update,delete on categories,dishes,dish_images to authenticated;
      alter table categories enable row level security;
      alter table dishes enable row level security;
      alter table dish_images enable row level security;
      create policy cat on categories to authenticated using (can_manage_store(store_id)) with check (can_manage_store(store_id));
      create policy dish on dishes to authenticated using (can_manage_store(store_id) and can_write_store(store_id))
        with check (can_manage_store(store_id) and can_write_store(store_id));
      create policy img on dish_images to authenticated using (can_manage_store(store_id)) with check (can_manage_store(store_id));
    `)
    await db.exec(readFileSync('supabase/migrations/20261220112123_guarded_catalog_writes.sql', 'utf8'))
    const id = '00000000-0000-4000-8000-000000000001'
    const cat = '00000000-0000-4000-8000-000000000002'
    await db.exec(`insert into categories values ('${cat}','a','Hair','{"default":"Hair","zh":"头发"}',1,now());
      set role authenticated; set test.store='a'; set test.uid='${id}'; set test.writable='yes'`)
    const save = (store, data, category = 'Hair') => db.query(
      'select ndjc_save_catalog_item($1,$2::jsonb,$3,$4::text[])', [store, JSON.stringify(data), category, ['https://example.test/a.png']])
    const item = { id, category_id: cat, expected_updated_at: null, name: 'Cut', description: 'Service',
      price: 30, updated_at: 100, edit_language: 'en' }
    await save('a', item)
    await db.exec(`update dishes set name_i18n=name_i18n || '{"zh":"剪发"}'::jsonb,
      description_i18n=description_i18n || '{"zh":"服务"}'::jsonb where id='${id}'`)
    await save('a', { ...item, expected_updated_at: 100, updated_at: 101, name: 'New cut',
      name_changed: true, description_changed: false })
    const row = (await db.query('select * from dishes where id=$1', [id])).rows[0]
    assert.equal(row.name_i18n.zh, '剪发')
    assert.equal(row.name_i18n.en, 'New cut')
    assert.equal(row.description_i18n.zh, '服务')
    await assert.rejects(save('a', { ...item, expected_updated_at: 100 }), /another device/)
    await assert.rejects(save('b', item), /denied/)
    await db.exec("set test.writable='no'")
    await assert.rejects(save('a', { ...item, expected_updated_at: 101 }), /denied/)
    await db.exec("set test.writable='yes'")
    await db.query('select ndjc_mutate_category($1,$2,$3,$4,$5)', ['a','rename',cat,'Hair','Cuts'])
    const category = (await db.query('select * from categories where id=$1',[cat])).rows[0]
    assert.equal(category.name_i18n.zh, '头发')
    await assert.rejects(save('a', { ...item, expected_updated_at: 101 }), /Category changed/)
    await assert.rejects(db.query('select ndjc_delete_catalog_item($1,$2,$3)', ['a',id,100]), /changed/)
    await db.query('select ndjc_delete_catalog_item($1,$2,$3)', ['a',id,101])
    await assert.rejects(db.query('select ndjc_delete_catalog_item($1,$2,$3)', ['a',id,101]), /changed/)
    assert.equal((await db.query('select count(*)::int n from dishes')).rows[0].n, 0)
    await db.exec('set role anon')
    await assert.rejects(save('a', item), /permission denied/)
  } finally { await db.close() }
})
