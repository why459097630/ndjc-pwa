const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('customer start cutoff and immutable published content @MYBOOK-03 @EDITNEWS-02 @EDITNEWS-03', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private;
      create table appointment_requests(id uuid primary key,status text,cancelled_by text,
        booking_start_local timestamp, preferred_date text, preferred_time text, booking_time_zone text);
      create table announcements(id uuid primary key,store_id text,status text,cover_url text,
        cover_image_variants jsonb,title text,title_i18n jsonb,body text,body_i18n jsonb,view_count int);
      create table booking_deposit_payments(booking_id uuid,store_id text,cancel_notice_hours int);
      create function public.ndjc_booking_deposit_summary(text,uuid[])
      returns table(booking_id uuid,state text,amount_minor int,currency text,refunded_minor int)
      language sql as $$ select null::uuid,null::text,null::int,null::text,null::int where false $$;
    `)
    const file = fs.readdirSync('supabase/migrations').find(x => x.endsWith('_enforce_booking_cancel_and_announcement_rules.sql'))
    await db.exec(fs.readFileSync('supabase/migrations/' + file, 'utf8'))
    const q = async sql => db.query(sql)
    await db.exec(`
      insert into appointment_requests values
      ('00000000-0000-4000-8000-000000000001','confirmed',null,(now() at time zone 'UTC') + interval '1 hour',null,null,'UTC'),
      ('00000000-0000-4000-8000-000000000002','confirmed',null,(now() at time zone 'UTC') - interval '1 hour',null,null,'UTC');
    `)
    await q("update appointment_requests set status='cancelled',cancelled_by='customer' where id='00000000-0000-4000-8000-000000000001'")
    await assert.rejects(q("update appointment_requests set status='cancelled',cancelled_by='customer' where id='00000000-0000-4000-8000-000000000002'"), /already started/)
    await q("update appointment_requests set status='cancelled',cancelled_by='merchant' where id='00000000-0000-4000-8000-000000000002'")
    await assert.rejects(q("insert into announcements(id,store_id,status,body) values ('00000000-0000-4000-8000-000000000001','a','published','')"), /Cover image/)
    await q("insert into announcements(id,store_id,status,cover_url,body) values ('00000000-0000-4000-8000-000000000001','a','draft','cover','')")
    await q("update announcements set status='published' where store_id='a'")
    await assert.rejects(q("update announcements set body='changed' where store_id='a'"), /cannot be edited/)
    await assert.rejects(q("update announcements set status='draft' where store_id='a'"), /cannot be edited/)
    await q("update announcements set view_count=1 where store_id='a'")
    assert.equal((await q("select body,view_count from announcements")).rows[0].body, '')
  } finally { await db.close() }
})
