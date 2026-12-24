-- Optional store-wide break. Existing stores remain unchanged.
begin;
alter table public.appointment_settings
  add column break_start_time text,
  add column break_end_time text,
  add constraint appointment_settings_break_valid check (
    (break_start_time is null and break_end_time is null) or
    (break_start_time is not null and break_end_time is not null
      and break_start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and break_end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and available_start_time <= break_start_time
      and break_start_time < break_end_time
      and break_end_time <= available_end_time)
  );

-- Use the same store lock as booking writes when settings change.
create trigger a_lock_store_booking_break before insert or update of
  break_start_time, break_end_time, available_start_time, available_end_time
  on public.appointment_settings for each row
  execute function ndjc_private.lock_employee_booking_store();

CREATE OR REPLACE FUNCTION ndjc_private.booking_slots_for_duration(p_store_id text, p_dish_id uuid, p_exclude_id uuid, p_duration integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.appointment_settings;
  v_duration integer;
  v_zone text;
  v_notice interval;
  v_today date;
  v_result jsonb;
begin
  if not coalesce(public.can_read_public_store(p_store_id), false)
     and not coalesce(public.can_manage_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if not exists (select 1 from public.stores where store_id = p_store_id) then
    raise exception 'Store is unavailable' using errcode = '22023';
  end if;
  select * into s from public.appointment_settings where store_id = p_store_id;
  if not found then
    -- Match the application's defaults until a merchant saves settings.
    s.store_id := p_store_id;
    s.enabled := true;
    s.booking_window_days := 7;
    s.available_start_time := '09:00';
    s.available_end_time := '17:00';
    s.slot_interval_minutes := 30;
    s.closed_days := '[]'::jsonb;
    s.minimum_notice := '2 hours';
    s.default_duration_minutes := 30;
    s.store_time_zone := 'UTC';
  end if;
  if not s.enabled then
    raise exception 'Booking is disabled' using errcode = '22023';
  end if;
  v_duration := p_duration;
  if p_duration is null and p_dish_id is not null then
    select booking_duration_minutes into v_duration from public.dishes
      where id = p_dish_id and store_id = p_store_id
        and not coalesce(hidden, false) and not coalesce(sold_out, false);
    if not found then
      raise exception 'Booking item is unavailable' using errcode = '22023';
    end if;
  end if;
  v_duration := coalesce(v_duration, s.default_duration_minutes, 30);
  v_zone := coalesce(nullif(btrim(s.store_time_zone), ''), 'UTC');
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_zone)
     or v_duration not between 1 and 1440
     or s.slot_interval_minutes not in (30, 60)
     or s.available_start_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or s.available_end_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or s.available_start_time >= s.available_end_time then
    raise exception 'Invalid booking settings' using errcode = '22023';
  end if;
  v_notice := case s.minimum_notice
    when 'No notice' then interval '0'
    when '1 hour' then interval '1 hour'
    when '2 hours' then interval '2 hours'
    when '6 hours' then interval '6 hours'
    when '12 hours' then interval '12 hours'
    when '1 day' then interval '1 day'
    when '2 days' then interval '2 days'
    when '3 days' then interval '3 days'
    else null end;
  if v_notice is null then
    raise exception 'Invalid booking notice' using errcode = '22023';
  end if;
  v_today := (now() at time zone v_zone)::date;
  with days as (
    select v_today + n as day,
      coalesce(s.closed_days ? (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[extract(isodow from v_today + n)::integer], false) as closed
    from generate_series(0, s.booking_window_days - 1) n
  ), slots as (
    select d.day, t as starts,
      (t at time zone v_zone) >= now() + v_notice
      and ((t at time zone v_zone) at time zone v_zone) = t
      and not exists (
        select 1 from public.appointment_requests a
        where a.store_id = p_store_id and a.status in ('pending', 'confirmed')
          and (p_exclude_id is null or a.id <> p_exclude_id)
          and tsrange(a.booking_start_local, a.booking_end_local, '[)') &&
              tsrange(t, t + make_interval(mins => v_duration), '[)')
      ) as available
    from days d cross join lateral generate_series(
      d.day + s.available_start_time::time,
      d.day + s.available_end_time::time - make_interval(mins => v_duration),
      make_interval(mins => s.slot_interval_minutes)
    ) t where not d.closed
      and (s.break_start_time is null or not (
        tsrange(t, t + make_interval(mins => v_duration), '[)') &&
        tsrange(d.day + s.break_start_time::time, d.day + s.break_end_time::time, '[)')
      ))
  ), day_slots as (
    select d.day, d.closed, coalesce(bool_or(sl.available), false) as available,
      coalesce(jsonb_agg(jsonb_build_object('time', to_char(sl.starts, 'HH24:MI'), 'available', sl.available)
        order by sl.starts) filter (where sl.starts is not null), '[]'::jsonb) as times
    from days d left join slots sl on sl.day = d.day group by d.day, d.closed
  )
  select jsonb_build_object('time_zone', v_zone, 'duration_minutes', v_duration,
    'days', coalesce(jsonb_agg(jsonb_build_object('date', day, 'available', available,
      'reason', case when closed then 'Closed' when not available then 'No available times' else '' end,
      'times', times) order by day), '[]'::jsonb))
    into v_result from day_slots;
  return v_result;
end
$function$
;

CREATE OR REPLACE FUNCTION ndjc_private.employee_booking_slots(p_store_id text, p_dish_id uuid, p_exclude_id uuid, p_duration integer, p_employee_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.appointment_settings;
  v_duration integer;
  v_zone text;
  v_notice interval;
  v_today date;
  v_result jsonb;
begin
  if not coalesce(public.can_read_public_store(p_store_id), false)
     and not coalesce(public.can_manage_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if not exists (select 1 from public.stores where store_id = p_store_id) then
    raise exception 'Store is unavailable' using errcode = '22023';
  end if;
  select * into s from public.appointment_settings where store_id = p_store_id;
  if not found then
    -- Match the application's defaults until a merchant saves settings.
    s.store_id := p_store_id;
    s.enabled := true;
    s.booking_window_days := 7;
    s.available_start_time := '09:00';
    s.available_end_time := '17:00';
    s.slot_interval_minutes := 30;
    s.closed_days := '[]'::jsonb;
    s.minimum_notice := '2 hours';
    s.default_duration_minutes := 30;
    s.store_time_zone := 'UTC';
  end if;
  if not s.enabled then
    raise exception 'Booking is disabled' using errcode = '22023';
  end if;
  v_duration := p_duration;
  if p_duration is null and p_dish_id is not null then
    select booking_duration_minutes into v_duration from public.dishes
      where id = p_dish_id and store_id = p_store_id
        and not coalesce(hidden, false) and not coalesce(sold_out, false);
    if not found then
      raise exception 'Booking item is unavailable' using errcode = '22023';
    end if;
  end if;
  v_duration := coalesce(v_duration, s.default_duration_minutes, 30);
  v_zone := coalesce(nullif(btrim(s.store_time_zone), ''), 'UTC');
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_zone)
     or v_duration not between 1 and 1440
     or s.slot_interval_minutes not in (30, 60)
     or s.available_start_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or s.available_end_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or s.available_start_time >= s.available_end_time then
    raise exception 'Invalid booking settings' using errcode = '22023';
  end if;
  v_notice := case s.minimum_notice
    when 'No notice' then interval '0'
    when '1 hour' then interval '1 hour'
    when '2 hours' then interval '2 hours'
    when '6 hours' then interval '6 hours'
    when '12 hours' then interval '12 hours'
    when '1 day' then interval '1 day'
    when '2 days' then interval '2 days'
    when '3 days' then interval '3 days'
    else null end;
  if v_notice is null then
    raise exception 'Invalid booking notice' using errcode = '22023';
  end if;
  v_today := (now() at time zone v_zone)::date;
  with days as (
    select v_today + n as day,
      coalesce(s.closed_days ? (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[extract(isodow from v_today + n)::integer], false) as closed
    from generate_series(0, s.booking_window_days - 1) n
  ), slots as (
    select d.day, t as starts,
      (t at time zone v_zone) >= now() + v_notice
      and ((t at time zone v_zone) at time zone v_zone) = t
      and exists (
        select 1 from public.store_employees e
        where e.store_id = p_store_id and e.active
          and (e.service_ids is null or p_dish_id = any(e.service_ids))
          and (p_employee_id is null or e.id = p_employee_id)
          and ndjc_private.employee_is_available(p_store_id, e.id, t,
            t + make_interval(mins => v_duration), p_exclude_id)
      ) as available
    from days d cross join lateral generate_series(
      d.day + s.available_start_time::time,
      d.day + s.available_end_time::time - make_interval(mins => v_duration),
      make_interval(mins => s.slot_interval_minutes)
    ) t where not d.closed
      and (s.break_start_time is null or not (
        tsrange(t, t + make_interval(mins => v_duration), '[)') &&
        tsrange(d.day + s.break_start_time::time, d.day + s.break_end_time::time, '[)')
      ))
  ), day_slots as (
    select d.day, d.closed, coalesce(bool_or(sl.available), false) as available,
      coalesce(jsonb_agg(jsonb_build_object('time', to_char(sl.starts, 'HH24:MI'), 'available', sl.available)
        order by sl.starts) filter (where sl.starts is not null), '[]'::jsonb) as times
    from days d left join slots sl on sl.day = d.day group by d.day, d.closed
  )
  select jsonb_build_object('time_zone', v_zone, 'duration_minutes', v_duration,
    'days', coalesce(jsonb_agg(jsonb_build_object('date', day, 'available', available,
      'reason', case when closed then 'Closed' when not available then 'No available times' else '' end,
      'times', times) order by day), '[]'::jsonb))
    into v_result from day_slots;
  return v_result;
end
$function$
;

commit;

