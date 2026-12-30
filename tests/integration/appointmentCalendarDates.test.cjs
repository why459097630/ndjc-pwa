const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')

test('calendar dates respect role, store, customer, filters and row visibility', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role calendar_reader; grant authenticated to calendar_reader;
      create function public.can_manage_store(s text) returns boolean language sql stable as
        'select s = current_setting(''test.merchant_store'', true)';
      create function public.can_chat_public_store(s text, c text) returns boolean language sql stable as
        'select s = current_setting(''test.store'', true) and c = current_setting(''test.client'', true)';
      create table public.appointment_requests (
        store_id text, client_id text, preferred_date text, status text, cancelled_by text,
        service_title text, employee_id text, submitted boolean
      );
      alter table public.appointment_requests enable row level security;
      create policy visible on public.appointment_requests for select to calendar_reader
        using ((public.can_manage_store(store_id) or public.can_chat_public_store(store_id, client_id)) and submitted);
      grant select on public.appointment_requests to calendar_reader;
      insert into public.appointment_requests values
        ('a','one','2020-01-01','confirmed',null,'Hair','e1',true),
        ('a','one','2030-01-02','pending',null,'Hair',null,true),
        ('a','two','2030-01-03','cancelled','merchant','Nails','e2',true),
        ('a','two','2030-01-04','confirmed',null,'Hair','e1',false),
        ('b','one','2030-01-05','confirmed',null,'Hair','e1',true);
    `)
    await db.exec(readFileSync('supabase/migrations/20261230150057_appointment_calendar_dates.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261230164825_appointment_calendar_dates_view_scope.sql', 'utf8'))
    await db.exec("set role calendar_reader; set test.merchant_store = 'a'; set test.store = 'a'; set test.client = 'one'")
    const dates = async args => (await db.query(
      'select public.ndjc_appointment_calendar_dates($1,$2,$3,$4,$5,$6,$7,$8) as result', args
    )).rows[0].result.dates
    assert.deepEqual(await dates(['a',null,true,null,null,null,null,null]), ['2020-01-01','2030-01-02','2030-01-03'])
    assert.deepEqual(await dates(['a','one',false,null,null,null,null,null]), ['2020-01-01','2030-01-02'])
    assert.deepEqual(await dates(['a',null,true,'confirmed',null,null,'Hair','e1']), ['2020-01-01'])
    assert.deepEqual(await dates(['a',null,true,null,null,null,null,'unassigned']), ['2030-01-02'])
    assert.deepEqual(await dates(['a',null,true,'cancelled','merchant',null,'Nails',null]), ['2030-01-03'])
    assert.deepEqual(await dates(['a',null,true,'cancelled',null,'merchant',null,null]), [])
    await assert.rejects(dates(['b',null,true,null,null,null,null,null]), /access denied/)
    await assert.rejects(dates(['a','two',false,null,null,null,null,null]), /access denied/)
    await assert.rejects(dates(['a','one',false,null,null,null,null,'e1']), /Invalid appointment filter/)
    const calendarDates = async args => (await db.query(
      'select public.ndjc_appointment_calendar_dates_v2($1,$2,$3,$4,$5,$6,$7,$8,$9) as result', args
    )).rows[0].result.dates
    assert.deepEqual(await calendarDates(['a',null,true,null,null,null,null,null,true]), ['2020-01-01','2030-01-02'])
    assert.deepEqual(await calendarDates(['a',null,true,null,null,null,'Hair','unassigned',true]), ['2030-01-02'])
    assert.deepEqual(await calendarDates(['a',null,true,'cancelled',null,null,'Nails','e2',false]), ['2030-01-03'])
    assert.deepEqual(await calendarDates(['a',null,true,'cancelled',null,null,'Nails','e2',true]), [])
    await assert.rejects(calendarDates(['b',null,true,null,null,null,null,null,true]), /access denied/)
    await assert.rejects(calendarDates(['a','two',false,null,null,null,null,null,false]), /access denied/)
    await assert.rejects(calendarDates(['a','one',false,null,null,null,null,null,true]), /Invalid appointment filter/)
  } finally { await db.close() }
})
