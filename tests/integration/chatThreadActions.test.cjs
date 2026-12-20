const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('merchant archive and rename preserve history and isolate stores', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select $1 = current_setting('test.store', true) $$;
      create function public.can_write_store(text) returns boolean language sql as
        $$ select $1 = current_setting('test.store', true) $$;
      create table chat_conversations(store_id text, conversation_id text, primary key(store_id,conversation_id));
      create table chat_thread_meta(store_id text, conversation_id text, merchant_alias text,
        merchant_archived boolean not null default false, merchant_archived_at_ms bigint not null default 0,
        updated_at timestamptz default now(), primary key(store_id,conversation_id));
      create table chat_messages(store_id text, conversation_id text, role text, time_ms bigint,
        created_at timestamptz default now());
      grant select,insert,update on chat_conversations,chat_thread_meta,chat_messages to authenticated;
      alter table chat_conversations enable row level security;
      alter table chat_thread_meta enable row level security;
      create policy conversations_owner on chat_conversations to authenticated using (can_manage_store(store_id));
      create policy meta_owner on chat_thread_meta to authenticated
        using (can_manage_store(store_id)) with check (can_manage_store(store_id));
      insert into chat_conversations values ('a','one'),('b','two');
    `)
    const file = readdirSync('supabase/migrations').find(x => x.endsWith('_merchant_chat_thread_actions.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    await db.exec("set role authenticated; set test.store='a'")
    const action = async (store, thread, op, alias = null) =>
      (await db.query('select public.ndjc_merchant_chat_thread_action($1,$2,$3,$4) as result',
        [store, thread, op, alias])).rows[0].result
    const rename = await action('a','one','rename','  Regular  ')
    assert.equal(rename.merchant_alias, 'Regular')
    const archived = await action('a','one','archive')
    assert.equal(archived.merchant_alias, 'Regular')
    assert.equal(archived.merchant_archived, true)
    const renamed = await action('a','one','rename','Updated')
    assert.equal(renamed.merchant_archived, true)
    await assert.rejects(action('b','two','archive'), /Merchant access required/)
    await assert.rejects(action('a','missing','archive'), /Conversation unavailable/)
    await assert.rejects(action('a','one','rename',' '), /Name required/)
    await db.exec("reset role; insert into chat_messages values ('a','one','client',1,now() - interval '1 day')")
    await db.exec("set role authenticated")
    const refresh = async () => Number((await db.query("select public.ndjc_refresh_archived_chat_threads('a') as n")).rows[0].n)
    assert.equal(await refresh(), 0)
    await db.exec("reset role; insert into chat_messages values ('a','one','client',1,now() + interval '1 second'); set role authenticated")
    assert.equal(await refresh(), 1)
    const meta = (await db.query("select * from chat_thread_meta where store_id='a'")).rows[0]
    assert.equal(meta.merchant_archived, false)
    assert.equal(meta.merchant_alias, 'Updated')
    await db.exec('set role anon')
    await assert.rejects(action('a','one','archive'), /permission denied/)
  } finally { await db.close() }
})
