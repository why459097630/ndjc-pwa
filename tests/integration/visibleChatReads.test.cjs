const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('visible reads only update authorized incoming messages in the requested conversation @THREADS-05 @CHAT-06', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table chat_conversations(store_id text, conversation_id text, client_id text);
      create table chat_messages(id text, store_id text, conversation_id text, client_id text, role text, is_read boolean, read_at timestamptz);
      create function public.can_write_store(text) returns boolean language sql as $$ select $1 = 'active' $$;
      create function public.can_manage_store(text) returns boolean language sql as $$ select current_setting('test.actor', true) = 'merchant' $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql as $$ select $2 = current_setting('test.actor', true) $$;
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261219073827_visible_chat_reads.sql','utf8'))
    await db.exec(`
      insert into chat_conversations values ('active','t1','c1'),('active','t2','c2');
      insert into chat_messages values
        ('m1','active','t1','c1','client',false,null),
        ('m2','active','t1','c1','merchant',false,null),
        ('m3','active','t2','c2','merchant',false,null);
      set role authenticated; set test.actor = 'c1';
    `)
    const call = async (client, merchant, ids) => (await db.query(
      'select ndjc_mark_visible_chat_messages_read($1,$2,$3,$4,$5::text[]) as n',
      ['active','t1',client,merchant,ids])).rows[0].n
    assert.equal(await call('c2',false,['m3']),-1)
    assert.equal(await call('c1',true,['m1']),-1)
    assert.equal(await call('c1',false,['m1','m2','m3']),1)
    assert.equal(await call('c1',false,['m2']),0)
    await db.exec("set test.actor = 'merchant'")
    assert.equal(await call('c1',true,['m1','m3']),1)
    await db.exec('reset role')
    assert.deepEqual((await db.query('select id,is_read from chat_messages order by id')).rows,
      [{id:'m1',is_read:true},{id:'m2',is_read:true},{id:'m3',is_read:false}])
  } finally { await db.close() }
})
