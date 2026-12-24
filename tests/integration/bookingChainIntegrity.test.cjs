const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
test('booking source and trusted cancellation use the deployed trigger combination', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema ndjc_private;
      create table public.dishes(id uuid primary key,store_id text,name text,category_id uuid,price numeric,
        discount_price numeric,recommended boolean,image_url text,hidden boolean,sold_out boolean,booking_duration_minutes int);
      create table public.categories(id uuid,store_id text,name text);
      create table public.dish_images(id uuid,dish_id uuid,store_id text,image_url text,sort_order int);
      create table public.appointment_settings(store_id text,default_duration_minutes int,store_time_zone text,enabled boolean);
      create table public.appointment_requests(id uuid primary key,store_id text,client_id text,customer_name text,
        customer_contact text,service_title text,preferred_date text,preferred_time text,note text,source_dish_id uuid,
        source_price_snapshot text,source_image_url_snapshot text,source_category_snapshot text,source_recommended_snapshot boolean,
        status text,employee_id uuid,cancelled_by text,cancelled_at timestamptz,updated_at timestamptz,
        booking_start_local timestamp,booking_end_local timestamp,booking_duration_minutes int,booking_time_zone text);
      create function public.can_manage_store(text) returns boolean language sql as 'select false';
      create function public.can_write_store(text) returns boolean language sql as 'select true';
      create function public.can_chat_public_store(text,text) returns boolean language sql as 'select true';
      create function public.ndjc_booking_slots(text,uuid) returns jsonb language sql as
        $$ select '{"time_zone":"UTC","days":[{"date":"2030-01-01","times":[{"time":"10:00","available":true}]}]}'::jsonb $$;
      grant usage on schema public,ndjc_private to anon,authenticated,service_role;
      grant all on all tables in schema public to anon,authenticated,service_role;
    `)
    const file = fs.readdirSync('supabase/migrations').find(x => x.endsWith('_booking_chain_integrity.sql'))
    await db.exec(fs.readFileSync('supabase/migrations/' + file, 'utf8'))
    await db.exec(`
      create trigger trg_ndjc_prepare_booking_interval before insert or update on appointment_requests
        for each row execute function public.ndjc_prepare_booking_interval();
      insert into dishes values ('00000000-0000-4000-8000-000000000001','a','Real service',null,25,20,true,'https://example.test/image',false,false,30);
      insert into dishes values ('00000000-0000-4000-8000-000000000002','b','Other service',null,30,null,false,null,false,false,30);
      set role anon;
    `)
    const id = '00000000-0000-4000-8000-000000000010'
    const payload = {store_id:'a',client_id:'c',customer_name:'Guest',customer_contact:'guest@example.test',
      service_title:'Forged',source_dish_id:'00000000-0000-4000-8000-000000000001',
      preferred_date:'2030-01-01',preferred_time:'10:00',source_price_snapshot:'forged'}
    const q = async (sql,args=[]) => (await db.query(sql,args)).rows
    await assert.rejects(q('select * from ndjc_submit_booking($1,$2)',[id,JSON.stringify({...payload,source_dish_id:null})]),/Missing booking details/)
    await assert.rejects(q('select * from ndjc_submit_booking($1,$2)',
      [id,JSON.stringify({...payload,source_dish_id:'00000000-0000-4000-8000-000000000002'})]),/unavailable/)
    const row = (await q('select * from ndjc_submit_booking($1,$2)',[id,JSON.stringify(payload)]))[0]
    assert.equal(row.service_title,'Real service')
    assert.equal(JSON.parse(row.source_price_snapshot).priceText,'$20.00')
    assert.equal(row.source_image_url_snapshot,'https://example.test/image')
    await assert.rejects(q("update appointment_requests set status='cancelled',cancelled_by='system' where id=$1",[id]),/Customer may only cancel/)
    await db.exec('reset role; set role service_role')
    await q("update appointment_requests set status='cancelled',cancelled_by='system' where id=$1",[id])
    assert.equal((await q('select status from appointment_requests where id=$1',[id]))[0].status,'cancelled')
    await db.exec("reset role; update dishes set hidden=true; set role anon")
    await assert.rejects(q('select * from ndjc_submit_booking($1,$2)',
      ['00000000-0000-4000-8000-000000000011',JSON.stringify(payload)]),/unavailable/)
    await db.exec(`
      reset role;
      update dishes set hidden=false;
      create table public.stores(store_id text primary key);
      insert into stores values ('a');
      create schema cron;
      create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
      create function public.can_read_public_store(text) returns boolean language sql as 'select true';
    `)
    const migration = suffix => fs.readFileSync('supabase/migrations/' +
      fs.readdirSync('supabase/migrations').find(x => x.endsWith(suffix)), 'utf8')
    await db.exec(migration('_booking_deposits_connect.sql'))
    await db.exec(migration('_booking_deposit_checkout.sql'))
    await db.exec(`
      grant all on all tables in schema public to service_role;
      insert into store_payment_accounts values ('a','acct_a','test',true,true,true,now());
      select ndjc_save_deposit_settings('a',true,'usd',24,
        '[{"dish_id":"00000000-0000-4000-8000-000000000001","amount_minor":1000}]');
      set role service_role;
    `)
    const paidPayload = { ...payload, deposit_expected_minor: 1000, deposit_expected_currency: 'usd' }
    await db.exec('reset role; set role anon')
    await assert.rejects(q('select * from ndjc_submit_booking($1,$2)',
      ['10000000-0000-4000-8000-000000000009', JSON.stringify(paidPayload)]), /Deposit payment required/)
    await db.exec('reset role; set role service_role')
    const bookingId = n => '10000000-0000-4000-8000-' + String(n).padStart(12,'0')
    const reserve = n => q('select ndjc_deposit_reserve($1,$2,$3)', [bookingId(n), JSON.stringify(paidPayload), 'test'])
    await reserve(1)
    assert.equal((await q('select ndjc_deposit_cancel_unpaid($1) as state',[bookingId(1)]))[0].state,'expired')
    assert.equal((await q('select status from appointment_requests where id=$1',[bookingId(1)]))[0].status,'cancelled')
    assert.equal((await q('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6) as state',
      [bookingId(1),'acct_a','cs_1','pi_1',1000,'usd']))[0].state,'refund_pending')
    await reserve(2)
    await q("update booking_deposit_payments set expires_at=now()-interval '1 minute' where booking_id=$1",[bookingId(2)])
    assert.equal((await q('select ndjc_expire_booking_deposits() as n'))[0].n,1)
    assert.equal((await q('select status from appointment_requests where id=$1',[bookingId(2)]))[0].status,'cancelled')
    await reserve(3)
    await q("update booking_deposit_payments set expires_at=now()-interval '1 minute' where booking_id=$1",[bookingId(3)])
    assert.equal((await q('select ndjc_deposit_apply_payment($1,$2,$3,$4,$5,$6) as state',
      [bookingId(3),'acct_a','cs_3','pi_3',1000,'usd']))[0].state,'refund_pending')
    assert.equal((await q('select status from appointment_requests where id=$1',[bookingId(3)]))[0].status,'cancelled')
    const beforeDelete = (await q('select source_price_snapshot,source_image_url_snapshot from appointment_requests where id=$1',[bookingId(3)]))[0]
    await db.exec(`
      reset role;
      alter table appointment_requests add constraint test_source_dish_fk
        foreign key (source_dish_id) references dishes(id) on delete set null;
      delete from dishes where id='00000000-0000-4000-8000-000000000001';
    `)
    const afterDelete = (await q('select source_dish_id,source_price_snapshot,source_image_url_snapshot from appointment_requests where id=$1',[bookingId(3)]))[0]
    assert.equal(afterDelete.source_dish_id,null)
    assert.equal(afterDelete.source_price_snapshot,beforeDelete.source_price_snapshot)
    assert.equal(afterDelete.source_image_url_snapshot,beforeDelete.source_image_url_snapshot)

  } finally { await db.close() }
})
