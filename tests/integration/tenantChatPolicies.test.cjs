const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('guest identity checks cannot grant cross-store chat access to merchants or guests', async () => {
  const db = new PGlite()
  const query = async sql => (await db.query(sql)).rows
  try {
    await db.exec(`
      create role authenticated;
      create schema auth;
      grant usage on schema auth to authenticated;
      create function auth.jwt() returns jsonb language sql as
        $$select jsonb_build_object('is_anonymous',current_setting('test.anonymous',true))$$;
      create function can_manage_store(text) returns boolean language sql as
        $$select coalesce($1 = current_setting('test.member',true),false)$$;
      create function can_chat_public_store(text,text) returns boolean language sql as
        $$select coalesce($1 = current_setting('test.store',true) and $2 = current_setting('test.guest',true),false)$$;
      create table chat_conversations(store_id text, client_id text, conversation_id text);
      create table chat_messages(store_id text, client_id text, conversation_id text, sender_role text, role text, sender_id text);
      create table chat_relay(store_id text, client_id text, conversation_id text, from_role text);
      alter table chat_conversations enable row level security;
      alter table chat_messages enable row level security;
      alter table chat_relay enable row level security;
      grant select, insert, update, delete on chat_conversations, chat_messages, chat_relay to authenticated;
      create policy guest_conversation_identity on chat_conversations for all to authenticated using (true) with check (true);
      create policy guest_message_identity on chat_messages for all to authenticated using (true) with check (true);
      create policy guest_message_sender on chat_messages for insert to authenticated with check (true);
      create policy guest_relay_identity on chat_relay for all to authenticated using (true) with check (true);
      create policy scoped_conversations on chat_conversations for all to authenticated
        using (can_manage_store(store_id) or can_chat_public_store(store_id,client_id))
        with check (can_manage_store(store_id) or can_chat_public_store(store_id,client_id));
      create policy scoped_messages on chat_messages for all to authenticated
        using (can_manage_store(store_id) or can_chat_public_store(store_id,client_id))
        with check (can_manage_store(store_id) or can_chat_public_store(store_id,client_id));
      create policy scoped_relay on chat_relay for all to authenticated
        using (can_manage_store(store_id) or can_chat_public_store(store_id,client_id))
        with check (can_manage_store(store_id) or can_chat_public_store(store_id,client_id));
      insert into chat_conversations values ('a','g1','cloud:a:g1'),('a','g2','cloud:a:g2'),('b','g3','cloud:b:g3');
      insert into chat_messages values ('a','g1','cloud:a:g1','guest','guest','g1'),
        ('a','g2','cloud:a:g2','guest','guest','g2'),('b','g3','cloud:b:g3','guest','guest','g3');
      insert into chat_relay values ('a','g1','cloud:a:g1','guest'),('b','g3','cloud:b:g3','guest');
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261227100659_restrict_guest_chat_identity_policies.sql', 'utf8'))
    await query("select set_config('test.anonymous','false',false),set_config('test.member','a',false),set_config('test.store','',false),set_config('test.guest','',false)")
    await db.exec('set role authenticated')
    for (const table of ['chat_conversations','chat_messages','chat_relay']) {
      const rows = await query('select distinct store_id from ' + table)
      assert.deepEqual(rows, [{store_id:'a'}])
    }
    assert.deepEqual(await query("update chat_messages set role='merchant' where store_id='b' returning store_id"), [])
    await query("select set_config('test.anonymous','true',false),set_config('test.member','',false),set_config('test.store','a',false),set_config('test.guest','g1',false)")
    for (const table of ['chat_conversations','chat_messages','chat_relay']) {
      assert.deepEqual(await query('select distinct client_id from ' + table), [{ client_id: 'g1' }])
    }
    await assert.rejects(query("insert into chat_messages values ('a','g1','cloud:a:g1','merchant','merchant','g1')"), /row-level security/)
    await query("insert into chat_messages values ('a','g1','cloud:a:g1','guest','guest','g1')")
    await assert.rejects(query("insert into chat_messages values ('a','g2','cloud:a:g2','guest','guest','g2')"), /row-level security/)
  } finally { await db.close() }
})
