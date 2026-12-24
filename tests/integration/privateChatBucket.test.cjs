const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
test('chat bucket becomes private without changing other buckets', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema storage;
      create table storage.buckets(id text primary key, public boolean);
      create table storage.objects(bucket_id text);
      create policy chat_images_public_read on storage.objects for select to anon,authenticated using (bucket_id='chat-images');
      create function ndjc_assign_chat_customer_seq() returns trigger language plpgsql as $$ begin return new; end $$;
      create function ndjc_preserve_chat_customer_seq() returns trigger language plpgsql as $$ begin return new; end $$;
      insert into storage.buckets values ('chat-images',true),('dish-images',true);
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261219075019_make_chat_images_private.sql','utf8'))
    assert.deepEqual((await db.query('select * from storage.buckets order by id')).rows,
      [{id:'chat-images',public:false},{id:'dish-images',public:true}])
    assert.equal((await db.query("select has_function_privilege('anon','public.ndjc_assign_chat_customer_seq()','execute') allowed")).rows[0].allowed,false)
    assert.deepEqual((await db.query("select roles from pg_policies where policyname='chat_images_public_read'")).rows[0].roles,['authenticated'])
  } finally { await db.close() }
})
