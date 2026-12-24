const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('chat image writes require an active store and matching guest or merchant @MEDIA-03 @CHAT-03', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role authenticated;
      create schema storage;
      create table storage.objects(bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema storage to authenticated;
      grant select, insert, update on storage.objects to authenticated;
      create function storage.foldername(text) returns text[] language sql immutable
        as $$ select string_to_array($1, '/') $$;
      create function public.can_write_store(text) returns boolean language sql stable
        as $$ select $1 = 'active' $$;
      create function public.can_chat_public_store(text, text) returns boolean language sql stable
        as $$ select $2 = current_setting('test.client', true) $$;
      create function public.can_manage_store(text) returns boolean language sql stable
        as $$ select $1 = 'active' and current_setting('test.merchant', true) = 'yes' $$;
      create policy chat_images_insert_public_or_merchant on storage.objects for insert with check (true);
      create policy chat_images_update_public_or_merchant on storage.objects for update using (true) with check (true);
      create policy test_select on storage.objects for select to authenticated using (true);
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261219072729_restrict_chat_image_writes.sql', 'utf8'))
    await db.exec("set role authenticated; set test.client = 'c1';")
    await db.exec("insert into storage.objects values ('chat-images', 'active/c1/a.jpg')")
    await assert.rejects(db.exec("insert into storage.objects values ('chat-images', 'active/c2/b.jpg')"))
    await assert.rejects(db.exec("insert into storage.objects values ('chat-images', 'expired/c1/b.jpg')"))
    await db.exec("set test.merchant = 'yes'; insert into storage.objects values ('chat-images', 'active/c2/b.jpg')")
    await assert.rejects(db.exec("insert into storage.objects values ('chat-images', 'expired/c2/b.jpg')"))
  } finally { await db.close() }
})

test('chat storage policies cannot bypass bucket or write lifecycle through merchant access @MEDIA-03', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role authenticated;
      create schema storage;
      create table storage.objects(bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema storage to authenticated;
      grant select, insert, update on storage.objects to authenticated;
      create function storage.foldername(text) returns text[] language sql immutable
        as $$ select string_to_array($1, '/') $$;
      create function public.can_write_store(text) returns boolean language sql stable
        as $$ select $1 = 'active' $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql stable
        as $$ select $1 = 'active' and $2 = current_setting('test.client',true) $$;
      create function public.can_manage_store(text) returns boolean language sql stable
        as $$ select $1 in ('active','expired') and current_setting('test.merchant',true) = 'yes' $$;
      create policy chat_images_public_read on storage.objects for select to authenticated using (true);
      create policy chat_images_insert_public_or_merchant on storage.objects for insert to authenticated with check (true);
      create policy chat_images_update_public_or_merchant on storage.objects for update to authenticated using (true) with check (true);
      insert into storage.objects values ('chat-images','active/c1/a.jpg'),
        ('chat-images','active/c2/b.jpg'), ('other-bucket','active/c1/c.jpg'),
        ('chat-images','expired/c1/d.jpg');
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261219130417_restrict_chat_storage_policy_scope.sql','utf8'))
    await db.exec("set role authenticated; set test.client = 'c1'; set test.merchant = 'no'")
    assert.deepEqual((await db.query('select name from storage.objects order by name')).rows.map(r => r.name), ['active/c1/a.jpg'])
    await assert.rejects(db.exec("insert into storage.objects values ('chat-images','active/c2/new.jpg')"))
    await db.exec("set test.merchant = 'yes'")
    assert.deepEqual((await db.query('select name from storage.objects order by name')).rows.map(r => r.name),
      ['active/c1/a.jpg','active/c2/b.jpg','expired/c1/d.jpg'])
    await db.exec("insert into storage.objects values ('chat-images','active/c2/new.jpg')")
    await assert.rejects(db.exec("insert into storage.objects values ('other-bucket','active/c2/new.jpg')"))
    await assert.rejects(db.exec("insert into storage.objects values ('chat-images','expired/c2/new.jpg')"))
    assert.equal((await db.query("update storage.objects set name='expired/c2/changed.jpg' where name='expired/c1/d.jpg' returning name")).rows.length,0)
    await assert.rejects(db.exec("update storage.objects set bucket_id='other-bucket' where name='active/c2/new.jpg'"))
  } finally { await db.close() }
})
