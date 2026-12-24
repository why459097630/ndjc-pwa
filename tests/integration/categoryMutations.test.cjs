const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('category mutations protect references, ownership and stale changes', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql as
        $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select $1 = current_setting('test.store', true) $$;
      create function public.can_write_store(text) returns boolean language sql as
        $$ select $1 = current_setting('test.store', true) $$;
      create table stores(id text primary key);
      create table categories(id uuid primary key, store_id text references stores(id) on delete cascade,
        name text not null, name_i18n jsonb, sort_order int, created_at timestamptz default now(),
        unique(store_id,id));
      create unique index uq_categories_store_normalized_name on categories(store_id, lower(btrim(name)));
      create table dishes(id uuid primary key, store_id text references stores(id) on delete cascade,
        category_id uuid, hidden boolean,
        constraint dishes_store_category_fkey foreign key(store_id,category_id)
          references categories(store_id,id) on delete set null (category_id));
      grant usage on schema auth to authenticated;
      grant select, insert, update, delete on categories, dishes to authenticated;
      alter table categories enable row level security;
      alter table dishes enable row level security;
      create policy categories_owner on categories to authenticated
        using (can_manage_store(store_id)) with check (can_manage_store(store_id));
      create policy dishes_owner on dishes to authenticated
        using (can_manage_store(store_id)) with check (can_manage_store(store_id));
      insert into stores values ('a'), ('b');
    `)
    const file = readdirSync('supabase/migrations').find(x => x.endsWith('_category_mutations_guarded.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    const uid = '00000000-0000-4000-8000-000000000001'
    await db.exec(`set role authenticated; set test.store='a'; set test.uid='${uid}'`)
    const mutate = async (store, action, id, expected, name) =>
      (await db.query('select public.ndjc_mutate_category($1,$2,$3::uuid,$4,$5) as row',
        [store, action, id, expected, name])).rows[0].row
    const cat = await mutate('a', 'create', null, null, ' Hair ')
    assert.equal(cat.name, 'Hair')
    await assert.rejects(mutate('a', 'create', null, null, ' hair '), /duplicate key/)
    await db.query('insert into dishes values ($1,$2,$3,true)', [uid, 'a', cat.id])
    await assert.rejects(mutate('a', 'delete', cat.id, 'Hair', null), /in use/)
    await assert.rejects(db.query('delete from categories where id=$1', [cat.id]), /foreign key/)
    await assert.rejects(mutate('b', 'delete', cat.id, 'Hair', null), /denied/)
    const renamed = await mutate('a', 'rename', cat.id, 'Hair', 'Hair Services')
    assert.equal(renamed.id, cat.id)
    await assert.rejects(mutate('a', 'rename', cat.id, 'Hair', 'Old'), /changed/)
    await db.query('delete from dishes where id=$1', [uid])
    await mutate('a', 'delete', cat.id, 'Hair Services', null)
    await assert.rejects(mutate('a', 'delete', cat.id, 'Hair Services', null), /no longer exists/)
    await db.exec("set test.uid=''")
    await assert.rejects(mutate('a', 'create', null, null, 'No'), /denied/)
    await db.exec('set role anon')
    await assert.rejects(mutate('a', 'create', null, null, 'No'), /permission denied/)
    await db.exec('reset role')
    const c = (await db.query("insert into categories(id,store_id,name) values ($1,'b','B') returning id", [uid])).rows[0]
    await db.query("insert into dishes values ($1,'b',$2,false)", ['00000000-0000-4000-8000-000000000002', c.id])
    await db.exec("delete from stores where id='b'")
    assert.equal((await db.query("select count(*)::int as n from dishes where store_id='b'")).rows[0].n, 0)
  } finally { await db.close() }
})
