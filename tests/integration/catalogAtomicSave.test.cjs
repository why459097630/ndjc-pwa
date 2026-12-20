const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('catalog save is atomic, validates and enforces merchant access', async () => {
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
        $$ select $1 = current_setting('test.store', true) $$;
      create table categories(id uuid primary key,store_id text not null,name text not null,
        name_i18n jsonb not null default '{}',sort_order int,created_at timestamptz default now());
      create table dishes(id uuid primary key,store_id text not null,name text not null,name_i18n jsonb,
        description text,description_i18n jsonb,category_id uuid references categories(id),price numeric,
        discount_price numeric,booking_duration_minutes int,recommended boolean,sold_out boolean,hidden boolean,
        image_url text,image_variants jsonb,tags jsonb,click_count int,updated_at bigint);
      create table dish_images(id uuid primary key default gen_random_uuid(),store_id text not null,
        dish_id uuid references dishes(id),image_url text,sort_order int);
      grant usage on schema auth to authenticated;
      grant select,insert,update,delete on categories,dishes,dish_images to authenticated;
      alter table categories enable row level security;
      alter table dishes enable row level security;
      alter table dish_images enable row level security;
      create policy cat on categories to authenticated using (can_manage_store(store_id)) with check (can_manage_store(store_id));
      create policy dish on dishes to authenticated using (can_manage_store(store_id)) with check (can_manage_store(store_id));
      create policy img on dish_images to authenticated using (can_manage_store(store_id)) with check (can_manage_store(store_id));
    `)
    const file = readdirSync('supabase/migrations').find(x => x.endsWith('_catalog_atomic_save_and_tenant_integrity.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    const id = '00000000-0000-4000-8000-000000000001'
    await db.exec(`set role authenticated; set test.store='a'; set test.uid='${id}'`)
    const dish = { id, name: 'Service', description: 'Description', price: 30, updated_at: 100 }
    const save = (store, item, category, images) => db.query(
      'select public.ndjc_save_catalog_item($1,$2::jsonb,$3,$4::text[])',
      [store, JSON.stringify(item), category, images])
    await save('a', dish, 'Hair', ['one', 'two'])
    assert.equal((await db.query('select count(*)::int n from dish_images')).rows[0].n, 2)
    await assert.rejects(save('b', dish, 'Hair', ['x']), /denied/)
    await assert.rejects(save('a', { ...dish, price: -1 }, 'Hair', ['x']), /Invalid/)
    await db.exec(`reset role;
      create function fail_image() returns trigger language plpgsql as
        $$ begin if new.image_url='fail' then raise exception 'injected image failure'; end if; return new; end $$;
      create trigger fail_image before insert on dish_images for each row execute function fail_image();
      set role authenticated;`)
    await assert.rejects(save('a', { ...dish, name: 'Changed' }, 'New category', ['fail']), /injected/)
    assert.equal((await db.query('select name from dishes where id=$1', [id])).rows[0].name, 'Service')
    assert.deepEqual((await db.query('select image_url from dish_images order by sort_order')).rows.map(x => x.image_url), ['one', 'two'])
    assert.equal((await db.query("select count(*)::int n from categories where name='New category'")).rows[0].n, 0)
    await save('a', dish, ' hair ', ['two', 'one'])
    assert.equal((await db.query('select count(*)::int n from categories')).rows[0].n, 1)
    await db.exec('set role anon')
    await assert.rejects(save('a', dish, 'Hair', ['x']), /permission denied/)
  } finally { await db.close() }
})
