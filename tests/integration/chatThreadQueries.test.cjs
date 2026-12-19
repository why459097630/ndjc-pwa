const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
test('chat numbering, archive revival and unread counts are scoped @THREADS-02', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table chat_conversations(store_id text,conversation_id text,customer_seq integer);
      create unique index seq_unique on chat_conversations(store_id,customer_seq) where customer_seq is not null;
      create table chat_messages(store_id text,conversation_id text,id text,role text,is_read boolean,time_ms bigint);
      create table chat_thread_meta(store_id text,conversation_id text,merchant_archived boolean,merchant_archived_at_ms bigint,updated_at timestamptz);
      create function can_manage_store(text) returns boolean language sql as $$ select $1 = current_setting('test.store',true) $$;
      create function can_write_store(text) returns boolean language sql as $$ select $1 = 's1' $$;
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261219074336_chat_sequence_and_thread_queries.sql','utf8'))
    await db.exec(`
      create trigger assign before insert on chat_conversations for each row execute function ndjc_assign_chat_customer_seq();
      insert into chat_conversations values ('s1','t1',99),('s1','t2',99),('s2','t3',99);
      update chat_conversations set customer_seq=88 where conversation_id='t1';
      insert into chat_thread_meta values ('s1','t1',true,100,now()),('s1','t2',true,100,now());
      insert into chat_messages values ('s1','t1','m1','client',false,101),
        ('s1','t1','m2','merchant',false,102),('s1','t2','m3','merchant',false,103),
        ('s2','t3','m4','client',false,104);
      grant select on chat_conversations to authenticated; set test.store='s1'; set role authenticated;
    `)
    assert.deepEqual((await db.query('select customer_seq from chat_conversations order by conversation_id')).rows,
      [{customer_seq:1},{customer_seq:2},{customer_seq:1}])
    assert.equal((await db.query("select ndjc_refresh_archived_chat_threads('s2') n")).rows[0].n,0)
    assert.equal((await db.query("select ndjc_refresh_archived_chat_threads('s1') n")).rows[0].n,1)
    assert.deepEqual((await db.query("select conversation_id,unread_count::int n from ndjc_chat_unread_counts('s1',array['t1','t2','t3'])")).rows,
      [{conversation_id:'t1',n:1}])
    assert.deepEqual((await db.query("select * from ndjc_chat_unread_counts('s2',array['t3'])")).rows,[])
    await db.exec('reset role')
    assert.deepEqual((await db.query('select conversation_id,merchant_archived from chat_thread_meta order by conversation_id')).rows,
      [{conversation_id:'t1',merchant_archived:false},{conversation_id:'t2',merchant_archived:true}])
  } finally { await db.close() }
})
