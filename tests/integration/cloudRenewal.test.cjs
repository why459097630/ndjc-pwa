const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

test('renewals are atomic, idempotent and restricted @CLOUD-04', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table public.stores (
        store_id text primary key, plan_type text not null, service_status text not null,
        is_write_allowed boolean not null, service_end_at timestamptz, delete_at timestamptz
      );
      insert into public.stores values
        ('paid', 'paid', 'read_only', false, now() - interval '1 day', now() + interval '3 days'),
        ('future', 'paid', 'active', true, now() + interval '10 days', now() + interval '70 days'),
        ('trial', 'trial', 'active', true, now(), now() + interval '3 days'),
        ('deleted', 'paid', 'deleted', false, now(), now() - interval '1 day');
    `)
    const file = fs.readdirSync(path.join(__dirname, '../../supabase/migrations')).find(x => x.endsWith('_cloud_renewal_idempotency.sql'))
    assert.ok(file)
    await db.exec(fs.readFileSync(path.join(__dirname, '../../supabase/migrations', file), 'utf8'))
    const run = (id, store, period) => db.query('select * from public.apply_cloud_renewal($1,$2,$3)', [id, store, period])
    const first = (await run('order1', 'paid', '30d')).rows[0]
    const repeat = (await run('order1', 'paid', '30d')).rows[0]
    assert.deepEqual(repeat, first)
    const store = (await db.query("select * from stores where store_id='paid'")).rows[0]
    assert.equal(store.service_status, 'active')
    assert.equal(store.is_write_allowed, true)
    assert.equal(new Date(first.delete_at) - new Date(first.service_end_at), 60 * 86400000)
    const before = (await db.query("select service_end_at from stores where store_id='future'")).rows[0].service_end_at
    const future = (await run('order2', 'future', '90d')).rows[0]
    assert.equal(new Date(future.service_end_at) - new Date(before), 90 * 86400000)
    await assert.rejects(run('order1', 'future', '30d'), /mismatch/)
    await assert.rejects(run('order3', 'trial', '30d'), /cannot be renewed/)
    await assert.rejects(run('order4', 'deleted', '30d'), /cannot be renewed/)
    await assert.rejects(run('order5', 'paid', '999d'), /Invalid/)
    await db.exec('set role authenticated')
    await assert.rejects(run('order6', 'paid', '30d'), /permission denied/)
  } finally { await db.close() }
})
