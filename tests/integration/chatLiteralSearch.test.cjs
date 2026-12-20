const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('chat searches match literal characters, exclude hidden local ids and respect store scope', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select current_user='authenticated' and $1='a' $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql as $$ select $1='a' and $2='guest' $$;
      create table chat_messages(id text primary key,store_id text,client_id text,conversation_id text,plain_text text,time_ms bigint,has_images boolean default false);
      create table chat_thread_summaries(conversation_id text,store_id text,client_id text,customer_seq integer,
        merchant_alias text,display_name text,last_message_at timestamptz);
      grant select on chat_messages,chat_thread_summaries to anon,authenticated;
      insert into chat_messages values ('1','a','guest','c','Discount 50%',3),('2','a','guest','c','Hello world',2),
        ('3','a','guest','c','A_B *',1),('4','b','other','d','50%',4);
      insert into chat_thread_summaries values ('c','a','guest',1,'A_B','A_B',now()),('d','a','other',2,'Alice','Alice',now());
    `)
    const file = readdirSync('supabase/migrations').find(f => f.endsWith('_literal_chat_search.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    const media = readdirSync('supabase/migrations').find(f => f.endsWith('_chat_media_paging_exclusions.sql'))
    await db.exec(readFileSync('supabase/migrations/' + media, 'utf8'))
    await db.exec("update chat_messages set has_images=true where id in ('1','2')")
    await db.exec('set role authenticated')
    const search = (term, excluded=[]) => db.query(
      "select id from ndjc_chat_message_search_page('a',null,null,true,$1,$2::text[],20,0)", [term,excluded])
    assert.deepEqual((await search('%')).rows.map(r=>r.id), ['1'])
    assert.deepEqual((await search('_')).rows.map(r=>r.id), ['3'])
    assert.deepEqual((await search('*')).rows.map(r=>r.id), ['3'])
    assert.deepEqual((await search('A_B',['3'])).rows, [])
    assert.deepEqual((await db.query("select conversation_id from ndjc_chat_thread_search_page('a','_',null,20,0)")).rows.map(r=>r.conversation_id), ['c'])
    assert.deepEqual((await db.query("select id from ndjc_chat_media_page('a',null,'c',true,ARRAY['1'],20,0)")).rows.map(r=>r.id), ['2'])
    await db.exec('reset role; set role anon')
    await assert.rejects(db.query("select * from ndjc_chat_thread_search_page('a','A',null,20,0)"), /permission denied/)
    await assert.rejects(db.query("select * from ndjc_chat_message_search_page('b','other',null,false,'x',null,20,0)"), /denied/)
  } finally { await db.close() }
})
