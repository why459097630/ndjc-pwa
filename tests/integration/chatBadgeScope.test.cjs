const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('merchant badge counts distinct unread conversations across pages and enforces scope', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select current_user = 'authenticated' and $1 = 'a' $$;
      create table chat_messages(store_id text, conversation_id text, role text, is_read boolean);
      grant select on chat_messages to authenticated;
      insert into chat_messages values ('a','c1','client',false),('a','c1','client',false),
        ('a','c2','client',false),('a','c3','client',true),('a','c4','merchant',false),('b','c5','client',false);
    `)
    await db.exec(readFileSync('supabase/migrations/20261220141000_chat_badge_scope.sql', 'utf8'))
    await db.exec('set role authenticated')
    assert.equal(Number((await db.query("select ndjc_merchant_chat_badge('a') as n")).rows[0].n), 2)
    await assert.rejects(db.query("select ndjc_merchant_chat_badge('b')"), /denied/)
    await db.exec('reset role; set role anon')
    await assert.rejects(db.query("select ndjc_merchant_chat_badge('a')"), /permission denied/)
  } finally { await db.close() }
})
