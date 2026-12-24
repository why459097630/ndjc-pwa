const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('chat upload cleanup protects referenced and other users images', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role authenticated;
      create schema auth; create schema storage;
      create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
      create function storage.foldername(text) returns text[] language sql as
        $$ select (string_to_array($1, '/'))[1:2] $$;
      create function public.can_write_store(text) returns boolean language sql as $$ select $1='store' $$;
      create function public.can_manage_store(text) returns boolean language sql as $$ select $1='merchant' $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql as $$ select $1='store' and $2='guest' $$;
      create table storage.objects(bucket_id text, name text, owner_id text, created_at timestamptz);
      create table public.chat_messages(store_id text, image_urls jsonb, content jsonb, text text, body text);
      grant usage on schema auth,storage to authenticated;
      grant select,delete on storage.objects to authenticated;
      grant select on chat_messages to authenticated;
      alter table storage.objects enable row level security;
      create policy read_objects on storage.objects for select to authenticated using (true);
      create policy merchant_delete on storage.objects for delete to authenticated
        using (bucket_id='chat-images' and can_manage_store((storage.foldername(name))[1]));
    `)
    const file = readdirSync('supabase/migrations').find(x => x.endsWith('_protect_and_cleanup_chat_uploads.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    await db.exec(`
      insert into storage.objects values
        ('chat-images','store/guest/unused','00000000-0000-0000-0000-000000000001',now()),
        ('chat-images','store/guest/used','00000000-0000-0000-0000-000000000001',now()),
        ('chat-images','store/guest/other','00000000-0000-0000-0000-000000000002',now()),
        ('chat-images','store/guest/old','00000000-0000-0000-0000-000000000001',now()-interval '1 hour');
      insert into chat_messages values ('store','["https://example/storage/store/guest/used"]',null,null,null);
      set role authenticated; set test.uid='00000000-0000-0000-0000-000000000001';
    `)
    const deleted = (await db.query("delete from storage.objects returning name")).rows.map(x => x.name)
    assert.deepEqual(deleted, ['store/guest/unused'])
    await db.exec("reset role")
    assert.equal((await db.query("select * from storage.objects")).rows.length, 3)
  } finally { await db.close() }
})
