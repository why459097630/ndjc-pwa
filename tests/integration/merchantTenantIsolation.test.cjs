const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

test('G-SYNC-03 merchant writes cannot cross store boundaries and leave foreign data unchanged @SYNC-03', async () => {
  const db = new PGlite()
  const tables = ['dishes', 'categories', 'store_profiles', 'announcements', 'store_employees']
  const query = async (sql, args = []) => (await db.query(sql, args)).rows
  try {
    await db.exec(`
      create role authenticated;
      create schema storage;
      create function storage.foldername(name text) returns text[] language sql immutable as
        $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1)-1] $$;
      create function public.can_manage_store(s text) returns boolean language sql stable as
        $$ select s = current_setting('test.managed_store', true) $$;
      create function public.can_write_store(s text) returns boolean language sql stable as $$ select true $$;
      create table storage.objects(bucket_id text, name text primary key);
      alter table storage.objects enable row level security;
      create policy test_object_read on storage.objects for select to authenticated
        using (can_manage_store((storage.foldername(name))[1]));
    `)
    for (const table of tables) await db.exec(`
      create table public.${table}(id text primary key, store_id text, value text);
      alter table public.${table} enable row level security;
      create policy test_read on public.${table} for select to authenticated using (can_manage_store(store_id));
      insert into public.${table} values ('a','store-a','original'),('b','store-b','original');
    `)
    await db.exec(fs.readFileSync(path.join(__dirname, '../fixtures/merchant-write-policies.sql'), 'utf8'))
    await db.exec(`
      insert into storage.objects values ('dish-images','store-a/a.png'),('dish-images','store-b/b.png');
      grant usage on schema public, storage to authenticated;
      grant select, insert, update, delete on all tables in schema public, storage to authenticated;
      set role authenticated;
      select set_config('test.managed_store','store-a',false);
    `)
    for (const table of tables) {
      assert.equal((await query(`update public.${table} set value='changed' where id='a' returning id`)).length, 1)
      assert.equal((await query(`update public.${table} set value='changed' where id='b' returning id`)).length, 0)
      assert.equal((await query(`delete from public.${table} where id='b' returning id`)).length, 0)
      await assert.rejects(query(`insert into public.${table} values ('spoof','store-b','bad')`))
      await assert.rejects(query(`update public.${table} set store_id='store-b' where id='a'`))
    }
    for (const bucket of ['dish-images', 'store-images', 'announcement-images']) {
      await query('insert into storage.objects values ($1,$2)', [bucket, 'store-a/' + bucket + '.png'])
      await assert.rejects(query('insert into storage.objects values ($1,$2)', [bucket, 'store-b/' + bucket + '.png']))
    }
    await assert.rejects(query("update storage.objects set name='store-b/forged.png' where name='store-a/dish-images.png'"))
    assert.equal((await query("delete from storage.objects where name='store-b/b.png' returning name")).length, 0)
    await db.exec('reset role')
    for (const table of tables) assert.deepEqual(await query(`select store_id,value from public.${table} where id='b'`),
      [{ store_id: 'store-b', value: 'original' }])
    assert.deepEqual(await query("select name from storage.objects where name='store-b/b.png'"), [{ name: 'store-b/b.png' }])
  } finally { await db.close() }
})
