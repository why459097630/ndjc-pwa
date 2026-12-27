const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('submission policies narrow booking ownership for reads and updates', async () => {
  const db = new PGlite()
  const query = async sql => (await db.query(sql)).rows
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema ndjc_private;
      grant usage on schema ndjc_private to anon, authenticated;
      create table appointment_requests(id uuid primary key, store_id text, client_id text, status text);
      create table holds(id uuid primary key, active boolean);
      create function can_manage_store(text) returns boolean language sql as
        $$select coalesce($1 = current_setting('test.member',true),false)$$;
      create function can_chat_public_store(text,text) returns boolean language sql as
        $$select coalesce($1 = current_setting('test.store',true) and $2 = current_setting('test.guest',true),false)$$;
      create function ndjc_private.booking_is_submitted(uuid) returns boolean language sql stable security definer as
        $$select not exists(select 1 from public.holds where id=$1)$$;
      create function ndjc_private.booking_is_active_hold(uuid) returns boolean language sql stable security definer as
        $$select exists(select 1 from public.holds where id=$1 and active)$$;
      alter table appointment_requests enable row level security;
      grant select, update on appointment_requests to anon, authenticated;
      create policy owner_read on appointment_requests for select to anon, authenticated
        using (can_manage_store(store_id) or can_chat_public_store(store_id,client_id));
      create policy owner_update on appointment_requests for update to anon, authenticated
        using (can_manage_store(store_id) or can_chat_public_store(store_id,client_id))
        with check (can_manage_store(store_id) or (can_chat_public_store(store_id,client_id) and status='cancelled'));
      create policy ndjc_submitted_bookings_only on appointment_requests for select to anon, authenticated
        using (ndjc_private.booking_is_submitted(id));
      create policy ndjc_submitted_bookings_update on appointment_requests for update to anon, authenticated
        using (ndjc_private.booking_is_submitted(id)) with check (ndjc_private.booking_is_submitted(id));
      insert into appointment_requests values
        ('00000000-0000-0000-0000-000000000001','a','guest-a','pending'),
        ('00000000-0000-0000-0000-000000000002','a','guest-b','pending'),
        ('00000000-0000-0000-0000-000000000003','b','guest-c','pending'),
        ('00000000-0000-0000-0000-000000000004','a','guest-a','pending');
      insert into holds values ('00000000-0000-0000-0000-000000000004',true);
    `)
    await db.exec(fs.readFileSync('supabase/migrations/20261227095447_restrict_booking_submission_policies.sql', 'utf8'))
    await query("select set_config('test.store','a',false),set_config('test.guest','guest-a',false),set_config('test.member','',false)")
    await db.exec('set role anon')
    const ids = async () => (await query('select id from appointment_requests order by id')).map(r => r.id.slice(-1))
    assert.deepEqual(await ids(), ['1','4'])
    assert.deepEqual((await query("update appointment_requests set status='cancelled' returning id")).map(r => r.id.slice(-1)), ['1'])
    await query("select set_config('test.guest','',false)")
    assert.deepEqual(await ids(), [])
    assert.deepEqual(await query("update appointment_requests set status='cancelled' returning id"), [])
    await db.exec('reset role; set role authenticated')
    await query("select set_config('test.member','b',false)")
    assert.deepEqual(await ids(), ['3'])
    assert.deepEqual((await query("update appointment_requests set status='confirmed' returning id")).map(r => r.id.slice(-1)), ['3'])
    await db.exec('reset role')
    assert.equal((await query("select status from appointment_requests where id='00000000-0000-0000-0000-000000000002'"))[0].status, 'pending')
  } finally { await db.close() }
})
