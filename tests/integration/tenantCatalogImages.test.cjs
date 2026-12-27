const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('catalog objects require store membership, public visibility or the guest booking owner', async () => {
  const db = new PGlite()
  const query = async (sql, args = []) => (await db.query(sql, args)).rows
  const value = async sql => Object.values((await query(sql))[0])[0]
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema storage;
      create table storage.buckets(id text primary key, public boolean);
      create table storage.objects(bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon, authenticated;
      grant select on storage.objects to anon, authenticated;
      create policy dish_images_public_read on storage.objects for select using (true);
      create table stores(store_id text primary key);
      create table dishes(id uuid, store_id text, hidden boolean, image_url text, image_variants jsonb);
      create table dish_images(dish_id uuid, store_id text, image_url text);
      create table appointment_requests(store_id text, client_id text, source_image_url_snapshot text);
      create function can_manage_store(text) returns boolean language sql as
        $$select coalesce($1 = current_setting('test.member',true),false)$$;
      create function can_read_public_store(text) returns boolean language sql as
        $$select coalesce($1 = current_setting('test.store',true),false)$$;
      create function can_chat_public_store(text,text) returns boolean language sql as
        $$select public.can_read_public_store($1) and coalesce($2 = current_setting('test.guest',true),false)$$;
      insert into stores values ('a'),('b');
      insert into storage.buckets values ('dish-images',true),('store-images',true);
      insert into storage.objects values ('dish-images','a/public.jpg'),('dish-images','a/variant.jpg'),
        ('dish-images','a/extra.jpg'),('dish-images','a/hidden.jpg'),('dish-images','a/unlinked.jpg'),
        ('dish-images','b/public.jpg');
      insert into dishes values
        ('00000000-0000-0000-0000-000000000001','a',false,'https://example/a/public.jpg','{"nested":{"thumb":"https://example/a/variant.jpg"}}'),
        ('00000000-0000-0000-0000-000000000002','a',true,'https://example/a/hidden.jpg','{}'),
        ('00000000-0000-0000-0000-000000000003','b',false,'https://example/b/public.jpg','{}');
      insert into dish_images values ('00000000-0000-0000-0000-000000000001','a','https://example/a/extra.jpg');
      insert into appointment_requests values ('a','guest-a','https://example/a/hidden.jpg');
    `)
    const migration = fs.readdirSync('supabase/migrations').find(x => x.endsWith('_tenant_catalog_image_access.sql'))
    await db.exec(fs.readFileSync('supabase/migrations/' + migration, 'utf8'))
    assert.equal(await value("select public from storage.buckets where id='dish-images'"), false)
    assert.equal(await value("select public from storage.buckets where id='store-images'"), true)
    await query("select set_config('test.store','a',false),set_config('test.guest','guest-b',false),set_config('test.member','',false)")
    await db.exec('set role anon')
    const names = async () => (await query('select name from storage.objects order by name')).map(r => r.name)
    assert.deepEqual(await names(), ['a/extra.jpg','a/public.jpg','a/variant.jpg'])
    await query("select set_config('test.guest','guest-a',false)")
    assert.deepEqual(await names(), ['a/extra.jpg','a/hidden.jpg','a/public.jpg','a/variant.jpg'])
    await query("select set_config('test.store','b',false)")
    assert.deepEqual(await names(), ['b/public.jpg'])
    await db.exec('reset role; set role authenticated')
    await query("select set_config('test.member','a',false)")
    assert.deepEqual(await names(), ['a/extra.jpg','a/hidden.jpg','a/public.jpg','a/unlinked.jpg','a/variant.jpg','b/public.jpg'])
  } finally { await db.close() }
})
