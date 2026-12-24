const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('booking badges cover all rows and enforce merchant and guest scope', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create function public.can_manage_store(text) returns boolean language sql as
        $$ select current_user = 'authenticated' and $1 = 'a' $$;
      create function public.can_chat_public_store(text,text) returns boolean language sql as
        $$ select $1 = 'a' and $2 = 'guest' $$;
      create table appointment_requests(id text, store_id text, client_id text, status text, preferred_date text);
      grant select on appointment_requests to anon, authenticated;
      insert into appointment_requests values
        ('1','a','guest','confirmed','2026-12-21'), ('2','a','guest','cancelled','2026-12-22'),
        ('3','a','other','confirmed','2026-12-23'), ('4','a','guest','pending','2026-12-22'),
        ('5','a','other','pending','2026-12-19'), ('6','b','guest','pending','2026-12-25');
    `)
    await db.exec(readFileSync('supabase/migrations/20261220140000_booking_badge_scope.sql', 'utf8'))
    await db.exec('set role authenticated')
    const merchant = await db.query("select ndjc_booking_badge('a',null,true,'2026-12-20',null,false) as badge")
    assert.deepEqual(merchant.rows[0].badge, { count: 1, keys: [] })
    await db.exec('reset role; set role anon')
    const guest = await db.query("select ndjc_booking_badge('a','guest',false,'2026-12-20',ARRAY['1:Confirmed'],true) as badge")
    assert.deepEqual(guest.rows[0].badge, { count: 1, keys: ['1:Confirmed', '2:Cancelled'] })
    await assert.rejects(db.query("select ndjc_booking_badge('a',null,true,'2026-12-20',null,false)"), /denied/)
    await assert.rejects(db.query("select ndjc_booking_badge('a','other',false,'2026-12-20',null,true)"), /denied/)
  } finally { await db.close() }
})
