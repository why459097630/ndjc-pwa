-- Run against a fully migrated local Supabase database.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(9);
create temporary table break_settings (like public.appointment_settings including defaults including constraints);
select lives_ok($$insert into break_settings (store_id, available_start_time, available_end_time)
  values ('break-test', '09:00', '17:00')$$, 'default break is optional');
select lives_ok($$update break_settings set break_start_time = '12:00', break_end_time = '13:00'$$, 'valid break');
select throws_ok($$update break_settings set break_end_time = null$$, '23514', null, 'both times required');
select throws_ok($$update break_settings set break_start_time = '08:00'$$, '23514', null, 'start within hours');
select throws_ok($$update break_settings set break_end_time = '18:00'$$, '23514', null, 'end within hours');
select throws_ok($$update break_settings set break_end_time = '12:00'$$, '23514', null, 'positive duration');
select throws_ok($$update break_settings set break_start_time = 'invalid'$$, '23514', null, 'valid time format');
select ok(position('tsrange' in pg_get_functiondef('ndjc_private.booking_slots_for_duration(text,uuid,uuid,integer)'::regprocedure)) > 0,
  'ordinary slots check overlap');
select ok(position('break_start_time' in pg_get_functiondef('ndjc_private.employee_booking_slots(text,uuid,uuid,integer,uuid)'::regprocedure)) > 0,
  'employee slots check store break');
select * from finish();
rollback;
