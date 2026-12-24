const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('public catalog deposit quotes preserve order and enforce store visibility', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema ndjc_private;
      create table public.dishes(id uuid, store_id text, hidden boolean, booking_deposit_required boolean);
      insert into dishes values
        ('00000000-0000-4000-8000-000000000001','a',false,true),
        ('00000000-0000-4000-8000-000000000002','a',false,false),
        ('00000000-0000-4000-8000-000000000003','a',true,true),
        ('00000000-0000-4000-8000-000000000004','b',false,true);
      create function public.can_read_public_store(text) returns boolean language sql as $$ select $1='a' $$;
      create function ndjc_private.current_deposit(text,uuid) returns jsonb language sql as $$
        select '{"required":true,"amount_minor":1500,"currency":"usd","cancel_notice_hours":24,"available":true}'::jsonb $$;
      create function public.ndjc_public_catalog_page(text,text,text,text[],boolean,boolean,numeric,numeric,text,integer,integer,text)
        returns setof public.dishes language sql as $$
        select * from public.dishes where store_id=$1 and not hidden order by id desc limit $10 offset $11 $$;
    `)
    const file = readdirSync('supabase/migrations').find(x => x.endsWith('_public_catalog_deposit_quotes.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    await db.exec('set role anon')
    const page = store => db.query("select public.ndjc_public_catalog_with_deposits($1,null,null,null,false,false,null,null,'Default',20,0,'en') as data", [store])
    const rows = (await page('a')).rows[0].data
    assert.equal(rows.length, 2)
    assert.equal(rows[0].booking_deposit_required, false)
    assert.deepEqual(rows[0].deposit_quote, { required: false })
    assert.equal(rows[1].deposit_quote.amount_minor, 1500)
    assert.equal('ordinality' in rows[1], false)
    await assert.rejects(page('b'), /Store unavailable/)
    await assert.rejects(db.query("select ndjc_private.current_deposit('a',null)"))
  } finally { await db.close() }
})
