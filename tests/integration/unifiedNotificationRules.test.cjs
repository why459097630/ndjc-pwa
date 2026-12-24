const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('notification events, scoped conversation reads and archived badge', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema ndjc_private;
      create function auth.uid() returns uuid language sql as
        $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql as
        $$ select $1='s1' and $2=auth.uid()::text $$;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select $1='s1' and current_setting('test.merchant',true)='yes' $$;
      create table public.appointment_requests(id uuid primary key,store_id text,client_id text,
        status text,cancelled_by text,preferred_date text,preferred_time text);
      create table public.announcements(id uuid,store_id text,status text);
      create table public.chat_conversations(store_id text,conversation_id text,client_id text);
      create table public.chat_messages(id text,store_id text,conversation_id text,client_id text,
        role text,is_read boolean,read_at timestamptz);
      create table public.chat_thread_meta(store_id text,conversation_id text,merchant_archived boolean);
      create table ndjc_private.notification_receipts(store_id text,client_id text,kind text,item_key text,
        viewed_at timestamptz default now(),primary key(store_id,client_id,kind,item_key));
      create function ndjc_private.booking_is_submitted(uuid) returns boolean language sql as $$ select true $$;
      set test.uid='00000000-0000-4000-8000-000000000001'; set test.merchant='yes';
      insert into public.appointment_requests values
        ('00000000-0000-4000-8000-000000000011','s1',current_setting('test.uid'),'confirmed',null,'2026-12-25','10:00');
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261224113748_unified_notification_read_rules.sql','utf8'))
    const scalar = async (sql, params = []) => (await db.query(sql, params)).rows[0].v
    const uid = '00000000-0000-4000-8000-000000000001'
    const receipts = mark => scalar("select ndjc_notification_receipts('s1',$1,'booking',$2,array[]::text[]) v",[uid,mark])
    assert.equal((await receipts(true)).count,0)
    await db.exec("update appointment_requests set preferred_time='11:00'")
    assert.equal((await receipts(false)).count,1)
    await receipts(true)
    await db.exec("update appointment_requests set status='cancelled',cancelled_by='customer'")
    assert.equal((await receipts(false)).count,0)
    await assert.rejects(scalar("select ndjc_notification_receipts('s2',$1,'booking',true,array[]::text[]) v",[uid]))
    await db.exec(`
      insert into chat_conversations values ('s1','a',current_setting('test.uid')),('s1','b',current_setting('test.uid'));
      insert into chat_messages values ('1','s1','a',current_setting('test.uid'),'client',false,null),
        ('2','s1','a',current_setting('test.uid'),'client',false,null),
        ('3','s1','b',current_setting('test.uid'),'client',false,null);
    `)
    assert.equal(await scalar("select ndjc_merchant_chat_badge('s1') v"),2)
    assert.equal(await scalar("select ndjc_mark_conversation_read('s1','a',$1,true) v",[uid]),2)
    assert.equal(await scalar("select ndjc_merchant_chat_badge('s1') v"),1)
    await db.exec("insert into chat_thread_meta values ('s1','b',true)")
    assert.equal(await scalar("select ndjc_merchant_chat_badge('s1') v"),0)
    await assert.rejects(scalar("select ndjc_mark_conversation_read('s2','a',$1,true) v",[uid]))
    await db.exec("set test.merchant='no'")
    await assert.rejects(scalar("select ndjc_mark_conversation_read('s1','a',$1,true) v",[uid]))
  } finally { await db.close() }
})
