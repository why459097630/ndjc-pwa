const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const migration = fs.readdirSync('supabase/migrations').find(n => n.endsWith('_booking_deposits_connect.sql'))
test('deposit foundation isolates stores and validates settings @BOOKSET-04', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public.stores(store_id text primary key);
      create table public.dishes(id uuid primary key, store_id text references public.stores);
      create table public.appointment_requests(id uuid primary key);
      create function public.can_read_public_store(text) returns boolean language sql stable
        as 'select $1 = ''store-a''';
      insert into stores values ('store-a'),('store-b');
      insert into dishes values ('00000000-0000-4000-8000-000000000001','store-a'),
        ('00000000-0000-4000-8000-000000000002','store-b');
    `)
    await db.exec(fs.readFileSync('supabase/migrations/' + migration, 'utf8'))
    const q = async (sql, args=[]) => (await db.query(sql, args)).rows
    assert.equal((await q("select public.ndjc_booking_deposit_quote('store-a','00000000-0000-4000-8000-000000000001') as v"))[0].v.required, false)
    await assert.rejects(q("select public.ndjc_save_deposit_settings('store-a',true,'usd',24,'[]')"), /not ready/)
    await q("insert into store_payment_accounts values ('store-a','acct_test','test',true,true,true,now())")
    await assert.rejects(q("select public.ndjc_save_deposit_settings('store-a',true,'usd',24,'[{\"dish_id\":\"00000000-0000-4000-8000-000000000002\",\"amount_minor\":1000}]')"), /Invalid deposit service/)
    await q("select public.ndjc_save_deposit_settings('store-a',true,'usd',24,'[{\"dish_id\":\"00000000-0000-4000-8000-000000000001\",\"amount_minor\":1000}]')")
    assert.deepEqual((await q("select public.ndjc_booking_deposit_quote('store-a','00000000-0000-4000-8000-000000000001') as v"))[0].v,
      {required:true, amount_minor:1000, currency:'usd', cancel_notice_hours:24, available:true})
    await assert.rejects(q("select public.ndjc_save_deposit_settings('store-a',true,'usd',169,'[{\"dish_id\":\"00000000-0000-4000-8000-000000000001\",\"amount_minor\":1000}]')"))
    await q("select public.ndjc_save_deposit_settings('store-a',true,'usd',48,'[{\"dish_id\":\"00000000-0000-4000-8000-000000000001\",\"amount_minor\":1000}]')")
    assert.equal((await q("select ndjc_booking_deposit_quote('store-a','00000000-0000-4000-8000-000000000001') as v"))[0].v.cancel_notice_hours, 48)
    assert.equal((await q("select has_table_privilege('anon','public.booking_deposit_payments','SELECT') as v"))[0].v, false)
    assert.equal((await q("select has_function_privilege('authenticated','public.ndjc_save_deposit_settings(text,boolean,text,integer,jsonb)','EXECUTE') as v"))[0].v, false)
    await assert.rejects(q("select public.ndjc_booking_deposit_quote('store-b','00000000-0000-4000-8000-000000000002')"), /unavailable/)
  } finally { await db.close() }
})
