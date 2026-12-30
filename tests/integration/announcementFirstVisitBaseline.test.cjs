const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('new guests ignore historical announcements without changing booking receipts', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema ndjc_private;
      create function auth.uid() returns uuid language sql as
        $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql as
        $$ select $1 in ('s1','s2') and $2 = current_setting('test.uid',true) $$;
      create table ndjc_private.notification_receipts (
        store_id text, client_id text, kind text, item_key text,
        primary key(store_id,client_id,kind,item_key)
      );
      create table ndjc_private.booking_notification_events (
        event_key text, store_id text, client_id text
      );
      create table public.announcements (
        id uuid primary key, store_id text, status text, created_at timestamptz
      );
      create table ndjc_private.announcement_push_events (
        announcement_id uuid primary key, store_id text, created_at timestamptz
      );
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261230100733_announcement_first_visit_read_baseline.sql','utf8'))
    const guest = '00000000-0000-4000-8000-000000000001'
    const previousGuest = '00000000-0000-4000-8000-000000000002'
    await db.exec(`
      set test.uid = '${guest}';
      insert into announcements values
        ('00000000-0000-4000-8000-000000000011','s1','published','2020-01-01'),
        ('00000000-0000-4000-8000-000000000012','s1','draft','2020-01-01'),
        ('00000000-0000-4000-8000-000000000013','s2','published','2020-01-01');
      insert into ndjc_private.booking_notification_events values ('booking-1','s1','${guest}');
      insert into ndjc_private.notification_receipts values
        ('s1','${previousGuest}','announcement','00000000-0000-4000-8000-000000000011');
    `)
    const call = async (store, client, kind, mark, keys = []) => (await db.query(
      'select ndjc_notification_receipts($1,$2,$3,$4,$5::text[]) as result',
      [store,client,kind,mark,keys])).rows[0].result
    assert.equal((await call('s1',guest,'announcement',false)).count, 0)
    assert.equal((await call('s2',guest,'announcement',false)).count, 0)
    assert.equal((await call('s1',guest,'booking',false)).count, 1)
    await db.exec(`
      update announcements set status='published' where id='00000000-0000-4000-8000-000000000012';
      insert into ndjc_private.announcement_push_events values
        ('00000000-0000-4000-8000-000000000012','s1',clock_timestamp() + interval '1 minute');
    `)
    assert.equal((await call('s1',guest,'announcement',false)).count, 1)
    assert.equal((await call('s2',guest,'announcement',false)).count, 0)
    assert.equal((await call('s1',guest,'announcement',false,
      ['00000000-0000-4000-8000-000000000012'])).count, 0)
    assert.equal((await call('s1',guest,'announcement',true)).count, 0)
    assert.equal((await call('s1',guest,'announcement',false)).count, 0)
    await assert.rejects(call('s1',previousGuest,'announcement',false))
    await db.exec(`set test.uid = '${previousGuest}'`)
    assert.equal((await call('s1',previousGuest,'announcement',false)).count, 1)
  } finally {
    await db.close()
  }
})
