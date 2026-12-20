const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('notification receipts mark only the current guest and store snapshot', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema ndjc_private;
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql as
        $$ select $1 = 's1' and $2 = current_setting('test.uid',true) $$;
      create table appointment_requests(id uuid,store_id text,client_id text,status text);
      create table announcements(id uuid,store_id text,status text);
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261220152827_notification_read_and_delivery.sql','utf8'))
    await db.exec(`
      set test.uid = '00000000-0000-4000-8000-000000000001';
      insert into appointment_requests values
        ('00000000-0000-4000-8000-000000000011','s1',current_setting('test.uid'),'confirmed'),
        ('00000000-0000-4000-8000-000000000012','s1','other','confirmed');
      insert into announcements values ('00000000-0000-4000-8000-000000000021','s1','published'),
        ('00000000-0000-4000-8000-000000000022','s2','published');
    `)
    const id = '00000000-0000-4000-8000-000000000001'
    const call = async (store, client, kind, mark) => (await db.query(
      'select ndjc_notification_receipts($1,$2,$3,$4,array[]::text[]) as result', [store,client,kind,mark])).rows[0].result
    assert.equal((await call('s1',id,'booking',false)).count,1)
    assert.equal((await call('s1',id,'booking',true)).count,0)
    assert.equal((await call('s1',id,'announcement',true)).count,0)
    await db.exec("insert into announcements values ('00000000-0000-4000-8000-000000000023','s1','published')")
    assert.equal((await call('s1',id,'announcement',false)).count,1)
    await assert.rejects(call('s2',id,'announcement',true))
    await assert.rejects(call('s1','other','booking',true))
    await assert.rejects(call('s1',id,'invalid',true))
  } finally { await db.close() }
})
