const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('storage policy blocks deletion of referenced profile images', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role authenticated;
      create schema storage;
      create function storage.foldername(name text) returns text[] language sql immutable
        as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1)-1] $$;
      create table storage.objects (bucket_id text, name text);
      create table public.store_profiles (store_id text, logo_url text, cover_url text,
        logo_image_variants jsonb, cover_image_variants jsonb);
      insert into public.store_profiles values ('a', 'https://host/a/logo/used.jpg', null,
        '{"thumbUrl":"https://host/a/logo/thumb.jpg"}', null);
      insert into storage.objects values ('store-images','a/logo/used.jpg'),
        ('store-images','a/logo/thumb.jpg'), ('store-images','a/cover/unused.jpg'), ('other','a/logo/used.jpg');
      alter table storage.objects enable row level security;
      create policy allow_test on storage.objects for all to authenticated using (true) with check (true);
      grant usage on schema storage, public to authenticated;
      grant select, delete on storage.objects to authenticated;
      grant select on public.store_profiles to authenticated;
    `)
    await db.exec(readFileSync('supabase/migrations/20261220062312_protect_referenced_store_images.sql', 'utf8'))
    await db.exec('set role authenticated')
    const removed = await db.query('delete from storage.objects returning bucket_id,name')
    assert.deepEqual(removed.rows.map(r => r.name).sort(), ['a/cover/unused.jpg', 'a/logo/used.jpg'])
    const kept = await db.query('select name from storage.objects order by name')
    assert.deepEqual(kept.rows.map(r => r.name), ['a/logo/thumb.jpg', 'a/logo/used.jpg'])
  } finally { await db.close() }
})
