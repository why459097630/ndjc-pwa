const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('deposit preferences, amounts, quotes and permissions stay isolated', async () => {
  const db = new PGlite()
  const q = async (sql, args = []) => (await db.query(sql, args)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private; create schema auth;
      create function auth.uid() returns uuid language sql as 'select null::uuid';
      create function public.can_read_public_store(text) returns boolean language sql as 'select true';
      create function public.can_manage_store(text) returns boolean language sql as 'select true';
      create function public.can_write_store(text) returns boolean language sql as 'select true';
      create function public.can_chat_public_store(text,text) returns boolean language sql as 'select true';
      create table stores(store_id text primary key);
      insert into stores values ('a'),('b');
      create table categories(id uuid primary key,store_id text,name text,name_i18n jsonb);
      create table dishes(id uuid primary key,store_id text,name text,name_i18n jsonb,description text,
        description_i18n jsonb,category_id uuid,price numeric,discount_price numeric,booking_duration_minutes integer,
        recommended boolean,sold_out boolean,hidden boolean,image_url text,image_variants jsonb,tags jsonb,
        click_count integer,updated_at bigint);
      create table dish_images(store_id text,dish_id uuid,image_url text,sort_order integer);
      create table store_payment_accounts(store_id text primary key, stripe_account_id text,stripe_mode text,
        charges_enabled boolean,payouts_enabled boolean,details_submitted boolean);
      create table booking_deposit_settings(store_id text primary key,enabled boolean,currency text,
        cancel_notice_hours integer,updated_at timestamptz default now());
      create table booking_deposit_services(store_id text,dish_id uuid references dishes(id) on delete cascade,
        amount_minor integer,primary key(store_id,dish_id));
      create table appointment_requests(id uuid primary key,store_id text,source_dish_id uuid,status text,cancelled_by text);
      create function public.ndjc_submit_booking(uuid,jsonb) returns appointment_requests language sql as $$
        insert into public.appointment_requests(id,store_id,source_dish_id,status)
        values ($1,$2->>'store_id',($2->>'source_dish_id')::uuid,'pending') returning *
      $$;
      create table booking_deposit_payments(booking_id uuid,store_id text,stripe_account_id text,stripe_mode text,
        amount_minor integer,currency text,cancel_notice_hours integer,state text,expires_at timestamptz);
    `)
    // The original quote exists before the replacement migration.
    await db.exec("create function public.ndjc_booking_deposit_quote(text,uuid) returns jsonb language sql as 'select null::jsonb'")
    const migration = readdirSync('supabase/migrations').find(x => x.endsWith('_booking_deposit_item_settings.sql'))
    await db.exec(readFileSync('supabase/migrations/' + migration, 'utf8'))
    const cleanup = readdirSync('supabase/migrations').find(x => x.endsWith('_deposit_amount_cleanup.sql'))
    await db.exec(readFileSync('supabase/migrations/' + cleanup, 'utf8'))
    const locks = readdirSync('supabase/migrations').find(x => x.endsWith('_serialize_deposit_booking_changes.sql'))
    await db.exec(readFileSync('supabase/migrations/' + locks, 'utf8'))
    await db.exec('create trigger guard_deposit before insert or update on appointment_requests for each row execute function ndjc_private.guard_booking_deposit(); grant insert on appointment_requests to authenticated')
    const id = '00000000-0000-4000-8000-000000000001'
    await q("insert into dishes(id,store_id,name) values ($1,'a','Cut')", [id])
    await assert.rejects(q('update dishes set booking_deposit_required=true where id=$1', [id]))
    await q("insert into store_payment_accounts values ('a','acct','test',true,true,true)")
    await q("select ndjc_save_deposit_globals('a',true,'usd',24,null)")
    await q('update dishes set booking_deposit_required=true where id=$1', [id])
    await db.exec('set role authenticated')
    await assert.rejects(q("insert into appointment_requests(id,store_id,source_dish_id,status) values (gen_random_uuid(),'a',$1,'pending')", [id]))
    await db.exec('reset role')
    const version = async () => (await q("select updated_at::text v from booking_deposit_settings where store_id='a'"))[0].v
    const quote = async () => (await q("select ndjc_booking_deposit_quote('a',$1) q", [id]))[0].q
    await q('update dishes set hidden=true where id=$1', [id])
    await assert.rejects(quote())
    await q('update dishes set hidden=false where id=$1', [id])
    assert.deepEqual(await quote(), { required: true, amount_minor: null, currency: 'usd', cancel_notice_hours: 24, available: false })
    await assert.rejects(q("select ndjc_save_deposit_amount('b',$1,500,null)", [id]))
    const before = await version()
    await q("select ndjc_save_deposit_amount('a',$1,500,$2)", [id,before])
    assert.equal((await quote()).amount_minor, 500)
    assert.equal((await q('select booking_deposit_amount_set from dishes where id=$1',[id]))[0].booking_deposit_amount_set,true)
    await assert.rejects(q("select ndjc_save_deposit_amount('a',$1,600,$2)", [id,before]))
    const bookingId = '00000000-0000-4000-8000-000000000002'
    const payload = { store_id:'a', source_dish_id:id, client_id:'guest', deposit_expected_minor:499, deposit_expected_currency:'usd' }
    await assert.rejects(q("select ndjc_deposit_reserve($1,$2,'test')", [bookingId, payload]))
    payload.deposit_expected_minor = 500
    const [reservation] = await q("select ndjc_deposit_reserve($1,$2,'test') as payment", [bookingId, payload])
    assert.equal(reservation.payment.amount_minor, 500)
    assert.equal(reservation.payment.currency, 'usd')
    await assert.rejects(q("select ndjc_save_deposit_globals('a',true,'eur',24,$1)", [await version()]))
    await q("update dishes set booking_deposit_required=false where id=$1", [id])
    assert.equal((await q("select * from ndjc_deposit_items('a','',0,50)"))[0].required,false)
    await q("select ndjc_save_deposit_amount('a',$1,null,$2)", [id,await version()])
    assert.deepEqual(await quote(),{ required:false })
    assert.equal((await q('select amount_minor from booking_deposit_payments where booking_id=$1',[bookingId]))[0].amount_minor,500)
    await q("select ndjc_save_deposit_globals('a',false,'eur',24,$1)", [await version()])
    assert.deepEqual(await quote(),{ required:false })
    await db.exec('set role authenticated')
    await assert.rejects(q("select ndjc_save_deposit_globals('a',true,'usd',24,null)"))
    await db.exec('reset role')
  } finally { await db.close() }
})
