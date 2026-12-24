const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('catalog storage protects shared references and other stores', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role authenticated; create role anon;
      create schema auth; create schema storage;
      create function auth.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
      create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1, '/') $$;
      create function public.can_manage_store(text) returns boolean language sql as $$ select $1='store' $$;
      create function public.can_write_store(text) returns boolean language sql as $$ select $1='store' $$;
      create table storage.objects(bucket_id text, name text);
      create table dishes(image_url text, image_variants jsonb);
      create table dish_images(image_url text);
      create table chat_messages(image_urls jsonb, content jsonb, text text, plain_text text, body text);
      create table appointment_requests(source_image_url_snapshot text);
      create table announcements(cover_url text, cover_image_variants jsonb);
      create table store_profiles(logo_url text, cover_url text, logo_image_variants jsonb, cover_image_variants jsonb);
      create table store_pwa_profiles(display_logo_url text);
      grant usage on schema storage to authenticated;
      grant select,delete,update on storage.objects to authenticated;
      alter table storage.objects enable row level security;
      create policy allowed on storage.objects to authenticated using (true) with check (true);
    `)
    await db.exec(readFileSync('supabase/migrations/20261220113409_protect_catalog_image_references.sql', 'utf8'))
    await db.exec(`
      insert into storage.objects values ('dish-images','store/free'),('dish-images','store/dish'),
        ('dish-images','store/chat'),('dish-images','store/booking'),('dish-images','other/free'),
        ('other-bucket','store/unrelated');
      insert into dishes values ('https://host/store/dish',null);
      insert into chat_messages values ('["https://host/store/chat"]',null,null,null,null);
      insert into appointment_requests values ('https://host/store/booking');
      set role authenticated;
    `)
    const rows = (await db.query('delete from storage.objects returning name')).rows
    assert.deepEqual(rows.map(r => r.name).sort(), ['store/free','store/unrelated'])
    assert.equal((await db.query("update storage.objects set name='store/replaced' where name='store/chat' returning name")).rows.length, 0)
  } finally { await db.close() }
})
