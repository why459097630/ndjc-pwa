const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
test('booking source and trusted cancellation use the deployed trigger combination', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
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
      set role anon;
    `)
    const id = '00000000-0000-4000-8000-000000000010'
    const payload = {store_id:'a',client_id:'c',customer_name:'Guest',customer_contact:'guest@example.test',
      service_title:'Forged',source_dish_id:'00000000-0000-4000-8000-000000000001',
      preferred_date:'2030-01-01',preferred_time:'10:00',source_price_snapshot:'forged'}
    const q = async (sql,args=[]) => (await db.query(sql,args)).rows
    await assert.rejects(q('select * from ndjc_submit_booking($1,$2)',[id,JSON.stringify({...payload,source_dish_id:null})]),/Missing booking details/)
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
  } finally { await db.close() }
})
