const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

test('free generation, renewal, cleanup and permissions follow the cloud lifecycle @CLOUD-05', async () => {
  const db = new PGlite()
  const query = async (sql, args = []) => (await db.query(sql, args)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema storage;
      create table storage.objects(bucket_id text, name text);
      create table public.stores (
        store_id text primary key, module_type text not null,
        plan_type text not null constraint stores_plan_type_check check(plan_type in ('trial','paid')),
        service_status text not null default 'active', is_write_allowed boolean not null default true,
        service_start_at timestamptz not null default now(), service_end_at timestamptz,
        delete_at timestamptz, created_at timestamptz not null default now()
      );
      create table public.store_memberships(id uuid, store_id text, auth_user_id uuid);
      alter table public.store_memberships enable row level security;
      create policy store_memberships_update_self on public.store_memberships for update using (true);
      create table public.cloud_renewal_applications (
        order_id text primary key, store_id text, renew_id text, service_end_at timestamptz, delete_at timestamptz
      );
      create function public.allocate_store_id(p_module_type text,p_plan_type text) returns json
        language sql as $$select '{}'::json$$;
      create function public.sync_store_lifecycle() returns void language sql as $$select$$;
      create function public.apply_cloud_renewal(p_order_id text,p_store_id text,p_renew_id text)
        returns table(service_end_at timestamptz,delete_at timestamptz)
        language sql as $$select null::timestamptz,null::timestamptz$$;
    `)
    for (const table of ['booking_deposit_payments','appointment_requests','appointment_settings',
      'booking_deposit_services','booking_deposit_settings','store_employees','push_devices','chat_relay',
      'chat_messages','chat_thread_meta','chat_conversations','leads','announcements','dish_images',
      'dishes','categories','store_profiles','store_pwa_profiles','store_payment_accounts','store_usage_stats']) {
      await db.exec('create table public.' + table + '(store_id text)')
    }
    const migration = path.join(__dirname, '../../supabase/migrations/20261219045050_free_cloud_lifecycle.sql')
    await db.exec(fs.readFileSync(migration, 'utf8'))
    const user = '11111111-1111-4111-8111-111111111111'
    const ids = [1,2,3].map(n => '22222222-2222-4222-8222-22222222222' + n)
    const reserve = (id, unlimited, legacy = []) => query('select ndjc_reserve_generation($1,$2,$3,$4) v', [user,id,unlimited,legacy])
    assert.equal((await reserve(ids[0], false, ['old-store']))[0].v, true)
    assert.equal((await reserve(ids[1], false, ['old-store']))[0].v, true)
    assert.equal((await reserve(ids[2], false, ['old-store']))[0].v, false)
    assert.equal((await reserve(ids[2], true))[0].v, true)
    const store = (await query("select allocate_store_id('showcase','standard') v"))[0].v.store_id
    assert.equal(store, 'store_000001')
    await query("insert into stores(store_id,module_type,plan_type,service_status,is_write_allowed) values($1,'showcase','standard','read_only',false)", [store])
    await query('select ndjc_attach_generation($1,$2)', [ids[0],store])
    await query('select ndjc_activate_store($1,$2)', [store,ids[0]])
    let row = (await query("select extract(epoch from service_end_at-service_start_at)/86400 days, extract(epoch from delete_at-service_end_at)/86400 grace from stores where store_id=$1", [store]))[0]
    assert.equal(Number(row.days), 14)
    assert.equal(Number(row.grace), 14)
    await query("select ndjc_begin_cloud_renewal('order1',$1)", [store])
    await query("update stores set service_end_at=now()-interval '15 days', delete_at=now()-interval '1 day' where store_id=$1", [store])
    assert.equal((await query('select * from ndjc_claim_cleanup(10)')).length, 0)
    const first = await query("select * from apply_cloud_renewal('order1',$1,'30d')", [store])
    assert.deepEqual(await query("select * from apply_cloud_renewal('order1',$1,'30d')", [store]), first)
    await query("update stores set service_end_at=now()-interval '15 days', delete_at=now()-interval '1 day' where store_id=$1", [store])
    assert.equal((await query('select * from ndjc_claim_cleanup(10)')).length, 1)
    await assert.rejects(query("select ndjc_begin_cloud_renewal('order2',$1)", [store]))
    await query("insert into storage.objects values('store-images',$1)", [store + '/logo.png'])
    await assert.rejects(query('select ndjc_finish_cleanup($1)', [store]), /Storage cleanup/)
    await query('delete from storage.objects')
    await query('select ndjc_finish_cleanup($1)', [store])
    assert.equal((await query('select service_status from stores where store_id=$1', [store]))[0].service_status, 'deleted')
    assert.equal((await query("select allocate_store_id('showcase','standard') v"))[0].v.store_id, 'store_000002')
    assert.equal((await query("select has_function_privilege('authenticated','public.allocate_store_id(text,text)','execute') v"))[0].v, false)
    assert.equal((await query("select has_function_privilege('anon','public.sync_store_lifecycle()','execute') v"))[0].v, false)
  } finally { await db.close() }
})
