const { test } = require('node:test')
const assert = require('node:assert/strict')
const { PGlite } = require('@electric-sql/pglite')

test('profile RLS denies other merchants and expired or read-only stores', async () => {
  const db = new PGlite()
  try {
    // Reproduce the production policies and permission functions with isolated identities.
    await db.exec(`
      create role authenticated;
      create schema auth;
      create function auth.uid() returns text language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '') $$;
      create table public.store_memberships (store_id text, auth_user_id text, is_active boolean);
      create table public.stores (store_id text, is_write_allowed boolean, service_status text,
        service_end_at timestamptz, delete_at timestamptz);
      create table public.store_profiles (store_id text primary key, title text);
      insert into public.store_memberships values ('a','user-a',true), ('b','user-b',true);
      insert into public.stores values ('a',true,'active',null,null), ('b',true,'active',null,null);
      insert into public.store_profiles values ('a','A'), ('b','B');
      create function public.can_manage_store(target_store_id text) returns boolean
      language sql stable security definer set search_path to 'public' as $$
        select exists (select 1 from public.store_memberships m
          where m.store_id = can_manage_store.target_store_id
            and m.auth_user_id = auth.uid() and m.is_active = true)
      $$;
      create function public.can_write_store(target_store_id text) returns boolean
      language sql stable security definer set search_path to 'public' as $$
        select exists (select 1 from public.stores s
          where s.store_id = can_write_store.target_store_id
            and coalesce(s.is_write_allowed, false) = true
            and lower(coalesce(s.service_status, '')) = 'active'
            and (s.service_end_at is null or s.service_end_at > now())
            and (s.delete_at is null or s.delete_at > now()))
      $$;
      alter table public.store_memberships enable row level security;
      create policy membership_read on public.store_memberships for select to authenticated
        using (auth.uid() = auth_user_id);
      grant select on public.store_memberships to authenticated;
      alter table public.store_profiles enable row level security;
      create policy profile_read on public.store_profiles for select to authenticated
        using (public.can_manage_store(store_id));
      create policy profile_insert on public.store_profiles for insert to authenticated
        with check (public.can_manage_store(store_id) and public.can_write_store(store_id));
      create policy profile_update on public.store_profiles for update to authenticated
        using (public.can_manage_store(store_id) and public.can_write_store(store_id))
        with check (public.can_manage_store(store_id) and public.can_write_store(store_id));
      grant usage on schema public, auth to authenticated;
      grant select, insert, update on public.store_profiles to authenticated;
      set role authenticated;
      select set_config('request.jwt.claim.sub','user-a',false);
    `)
    assert.deepEqual((await db.query('select store_id from public.store_memberships')).rows, [{ store_id: 'a' }])
    assert.deepEqual((await db.query('select store_id from public.store_profiles')).rows, [{ store_id: 'a' }])
    assert.equal((await db.query("update public.store_profiles set title='bad' where store_id='b' returning *")).rows.length, 0)
    assert.equal((await db.query("update public.store_profiles set title='ok' where store_id='a' returning *")).rows.length, 1)
    await assert.rejects(db.query("update public.store_profiles set store_id='b' where store_id='a'"))
    await db.exec("reset role; update public.stores set service_status='read_only', is_write_allowed=false where store_id='a'; set role authenticated")
    assert.equal((await db.query("update public.store_profiles set title='bad' where store_id='a' returning *")).rows.length, 0)
    await db.exec("reset role; update public.stores set service_status='active', is_write_allowed=true, service_end_at=now()-interval '1 day' where store_id='a'; set role authenticated")
    assert.equal((await db.query("update public.store_profiles set title='bad' where store_id='a' returning *")).rows.length, 0)
    await db.exec('reset role')
    assert.equal((await db.query("select title from public.store_profiles where store_id='a'")).rows[0].title, 'ok')
    assert.equal((await db.query("select title from public.store_profiles where store_id='b'")).rows[0].title, 'B')
  } finally { await db.close() }
})
