const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('chat push claims are unique, private and removed with their message', async () => {
  const db = new PGlite()
  try {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create table public.chat_messages(id text primary key);')
    await db.exec(fs.readFileSync('supabase/migrations/20261219063956_secure_chat_delivery.sql', 'utf8'))
    await db.exec("insert into chat_messages values ('m1'); set role service_role; insert into chat_push_deliveries(message_id) values ('m1');")
    await assert.rejects(db.exec("insert into chat_push_deliveries(message_id) values ('m1')"))
    await db.exec('reset role; set role authenticated;')
    await assert.rejects(db.query('select * from chat_push_deliveries'))
    await db.exec('reset role; delete from chat_messages where id = \'m1\';')
    assert.equal((await db.query('select * from chat_push_deliveries')).rows.length, 0)
  } finally { await db.close() }
})
