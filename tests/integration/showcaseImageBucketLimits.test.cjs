const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const migration = fs.readFileSync('supabase/migrations/20261220125505_constrain_showcase_image_buckets.sql', 'utf8')

test('image bucket limits preserve visibility and unrelated buckets', async () => {
  const db = new PGlite()
  try {
    await db.exec(`create schema storage;
      create table storage.buckets(id text primary key, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      insert into storage.buckets(id, public) values ('dish-images',true),('store-images',true),
        ('announcement-images',false),('chat-images',false),('other',true);`)
    await db.exec(migration)
    await db.exec(migration)
    const rows = (await db.query('select * from storage.buckets order by id')).rows
    assert.equal(rows.find(r => r.id === 'chat-images').public, false)
    assert.equal(Number(rows.find(r => r.id === 'dish-images').file_size_limit), 12582912)
    assert.deepEqual(rows.find(r => r.id === 'store-images').allowed_mime_types, ['image/jpeg','image/png','image/webp'])
    assert.equal(rows.find(r => r.id === 'other').file_size_limit, null)
    await db.exec("update storage.buckets set file_size_limit=123 where id='chat-images'")
    await assert.rejects(db.exec(migration), /restrictions differ/)
  } finally { await db.close() }
})
