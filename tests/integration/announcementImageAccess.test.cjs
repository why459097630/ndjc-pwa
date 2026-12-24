const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('announcement image policy separates drafts, published assets and stores', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema storage;
      create table storage.buckets(id text primary key, public boolean);
      insert into storage.buckets values ('announcement-images',true);
      create table storage.objects(name text, bucket_id text);
      alter table storage.objects enable row level security;
      create function storage.foldername(text) returns text[] language sql immutable as
        $$ select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'),1)-1] $$;
      create table public.announcements(store_id text,status text,cover_url text,cover_image_variants jsonb);
      create function public.can_manage_store(s text) returns boolean language sql stable as
        $$ select coalesce(current_setting('test.store',true) = s, false) $$;
      create function public.can_read_public_store(s text) returns boolean language sql stable as
        $$ select s = 'store-a' $$;
      grant usage on schema storage to anon, authenticated;
      grant select, update, delete on storage.objects to authenticated;
      grant select on storage.objects, public.announcements to anon, authenticated;
      create policy test_merchant_update on storage.objects for update to authenticated using (true) with check (true);
      create policy test_merchant_delete on storage.objects for delete to authenticated using (true);
      create policy announcement_images_public_read on storage.objects for select using (true);
    `)
    const path = fs.readdirSync('supabase/migrations').find(p => p.endsWith('_announcement_private_image_access.sql'))
    await db.exec(fs.readFileSync('supabase/migrations/' + path, 'utf8'))
    const updatePath = fs.readdirSync('supabase/migrations').find(p => p.endsWith('_protect_referenced_announcement_images.sql'))
    await db.exec(fs.readFileSync('supabase/migrations/' + updatePath, 'utf8'))
    assert.equal((await db.query("select public from storage.buckets")).rows[0].public, false)
    await db.exec(`
      insert into storage.objects values ('store-a/published.jpg','announcement-images'),
        ('store-a/draft.jpg','announcement-images'),('store-b/private.jpg','announcement-images'),('store-a/orphan.jpg','announcement-images');
      insert into public.announcements values
        ('store-a','published','https://example/storage/v1/object/public/announcement-images/store-a/published.jpg','{}'),
        ('store-a','draft','https://example/storage/v1/object/public/announcement-images/store-a/draft.jpg','{}');
      set role anon;
    `)
    assert.deepEqual((await db.query('select name from storage.objects order by name')).rows.map(r => r.name), ['store-a/published.jpg'])
    await db.exec("reset role; set role authenticated; select set_config('test.store','store-a',false)")
    assert.deepEqual((await db.query('select name from storage.objects order by name')).rows.map(r => r.name), ['store-a/draft.jpg','store-a/orphan.jpg','store-a/published.jpg'])
    assert.equal((await db.query("with changed as (update storage.objects set name='store-a/changed.jpg' where name='store-a/published.jpg' returning name) select count(*)::int n from changed")).rows[0].n, 0)
    assert.equal((await db.query("with removed as (delete from storage.objects where name='store-a/draft.jpg' returning name) select count(*)::int n from removed")).rows[0].n, 0)
    assert.equal((await db.query("with removed as (delete from storage.objects where name='store-a/orphan.jpg' returning name) select count(*)::int n from removed")).rows[0].n, 1)
  } finally { await db.close() }
})
