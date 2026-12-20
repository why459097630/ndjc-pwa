const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
test('booking settings versions reject stale deposit writes and advance on edits', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema ndjc_private;
      create table store_employees(id int,updated_at timestamptz default now(),name text);
      create table appointment_settings(store_id text primary key,updated_at timestamptz default now());
      create table booking_deposit_settings(store_id text primary key,updated_at timestamptz default now(),enabled boolean);
      create function public.ndjc_save_deposit_settings(text,boolean,text,integer,jsonb) returns void
        language sql as $$ insert into public.booking_deposit_settings(store_id,enabled) values ($1,$2)
          on conflict(store_id) do update set enabled=excluded.enabled $$;
    `)
    const file = fs.readdirSync('supabase/migrations').find(x => x.endsWith('_booking_settings_versions.sql'))
    await db.exec(fs.readFileSync('supabase/migrations/' + file, 'utf8'))
    const q = async (s,a=[]) => (await db.query(s,a)).rows
    const save = version => q('select ndjc_save_deposit_settings_versioned($1,$2,$3,$4,$5,$6)',
      ['a',true,'usd',24,'[]',version])
    await save(null)
    const version = (await q("select updated_at::text as v from booking_deposit_settings where store_id='a'"))[0].v
    await save(version)
    await assert.rejects(save(version),/changed on another device/)
    await assert.rejects(save(null),/changed on another device/)
    await db.exec("insert into store_employees(id,name) values (1,'A')")
    const before = (await q('select updated_at::text as v from store_employees'))[0].v
    await db.exec("update store_employees set name='B' where id=1")
    assert.notEqual((await q('select updated_at::text as v from store_employees'))[0].v,before)
    await db.exec('set role anon')
    await assert.rejects(save(null),/permission denied/)
  } finally { await db.close() }
})
