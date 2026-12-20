const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('category ordering is atomic, scoped and rejects stale or invalid orders', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql as
        $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select $1 = current_setting('test.store', true) $$;
      create function public.can_write_store(text) returns boolean language sql as
        $$ select $1 = current_setting('test.store', true) $$;
      create table public.categories(id uuid primary key,store_id text,sort_order int,created_at timestamptz);
      grant usage on schema auth to authenticated;
      grant select, update on public.categories to authenticated;
      alter table public.categories enable row level security;
      create policy read_categories on public.categories for select to authenticated using (true);
      create policy update_categories on public.categories for update to authenticated
        using (public.can_manage_store(store_id) and public.can_write_store(store_id));
    `)
    const file = readdirSync('supabase/migrations').find(x => x.endsWith('_reorder_categories.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    const a = '00000000-0000-4000-8000-000000000001'
    const b = '00000000-0000-4000-8000-000000000002'
    const other = '00000000-0000-4000-8000-000000000003'
    await db.query('insert into categories values ($1, $2, 0, now()), ($3, $2, 0, now()), ($4, $5, 1, now())', [a, 'a', b, other, 'b'])
    await db.exec(`set role authenticated; set test.store='a'; set test.uid='${a}'`)
    const reorder = (store, expected, ordered) => db.query(
      'select public.ndjc_reorder_categories($1, $2::uuid[], $3::uuid[])', [store, expected, ordered])
    await reorder('a', [a, b], [b, a])
    assert.deepEqual((await db.query("select id from categories where store_id='a' order by sort_order")).rows.map(r => r.id), [b, a])
    await assert.rejects(reorder('a', [a, b], [b, a]), /changed/)
    await assert.rejects(reorder('a', [b, a], [b, b]), /Invalid/)
    await assert.rejects(reorder('a', [b, a], [b, other]), /Invalid/)
    await assert.rejects(reorder('b', [other], [other]), /denied/)
    assert.equal((await db.query("select sort_order from categories where store_id='b'")).rows[0].sort_order, 1)
    await db.exec("set test.uid=''")
    await assert.rejects(reorder('a', [b, a], [a, b]), /denied/)
    await db.exec('set role anon')
    await assert.rejects(reorder('a', [b, a], [a, b]), /permission denied/)
  } finally { await db.close() }
})
