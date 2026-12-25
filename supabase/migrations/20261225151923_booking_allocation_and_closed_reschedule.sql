-- Reuse the slot rules while allowing authorized edits of existing bookings.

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
  -- Only a merchant editing an existing booking may bypass the new-bookings switch.
  if not s.enabled and not (
    p_exclude_id is not null and coalesce(public.can_manage_store(p_store_id),false)
    and coalesce(public.can_write_store(p_store_id),false)
    and exists(select 1 from public.appointment_requests b where b.id=p_exclude_id
      and b.store_id=p_store_id and b.status in ('pending','confirmed'))
  ) then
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
  -- Only a merchant editing an existing booking may bypass the new-bookings switch.
  if not s.enabled and not (
    p_exclude_id is not null and coalesce(public.can_manage_store(p_store_id),false)
    and coalesce(public.can_write_store(p_store_id),false)
    and exists(select 1 from public.appointment_requests b where b.id=p_exclude_id
      and b.store_id=p_store_id and b.status in ('pending','confirmed'))
  ) then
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

CREATE OR REPLACE FUNCTION ndjc_private.guard_employee_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  enabled boolean;
  slots jsonb;
  starts timestamp;
  ends timestamp;
  duration integer;
  candidate uuid;
  needs_check boolean := false;
  excluded uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || new.store_id, 0));
  select employee_booking_enabled into enabled from public.appointment_settings where store_id = new.store_id;
  enabled := coalesce(enabled, false);
  if tg_op = 'INSERT' then
    needs_check := true;
  else
    excluded := old.id;
    if new.employee_id is distinct from old.employee_id then
      if not coalesce(public.can_manage_store(old.store_id), false)
         or not coalesce(public.can_write_store(old.store_id), false) then
        raise exception 'Booking access denied' using errcode = '42501';
      end if;
      if (to_jsonb(new) - array['employee_id','preferred_date','preferred_time','status','cancelled_by','cancelled_at','updated_at']) is distinct from
         (to_jsonb(old) - array['employee_id','preferred_date','preferred_time','status','cancelled_by','cancelled_at','updated_at']) then
        raise exception 'Booking details cannot be changed during assignment' using errcode = '22023';
      end if;
      if old.status not in ('pending', 'confirmed') or new.status not in ('pending', 'confirmed') or new.employee_id is null then
        raise exception 'Only active bookings can be reassigned to an employee' using errcode = '22023';
      end if;
      needs_check := true;
    elsif row(new.preferred_date, new.preferred_time) is distinct from row(old.preferred_date, old.preferred_time)
       or (new.status in ('pending','confirmed') and old.status not in ('pending','confirmed')) then
      needs_check := true;
    end if;
  end if;
  if not needs_check then return new; end if;
  if new.preferred_date is null or new.preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or new.preferred_time is null or new.preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid booking date or time' using errcode = '22007';
  end if;
  starts := (new.preferred_date || ' ' || new.preferred_time)::timestamp;
  if tg_op = 'UPDATE' then duration := old.booking_duration_minutes; end if;
  if enabled and (tg_op = 'INSERT' or new.employee_id is not null) then
    slots := ndjc_private.employee_booking_slots(new.store_id, new.source_dish_id, excluded, duration, new.employee_id);
  else
    if tg_op = 'INSERT' and new.employee_id is not null then
      raise exception 'Employee booking is disabled' using errcode = '22023';
    end if;
    if tg_op = 'UPDATE' and new.employee_id is distinct from old.employee_id then
      raise exception 'Employee booking is disabled' using errcode = '22023';
    end if;
    slots := ndjc_private.booking_slots_for_duration(new.store_id, new.source_dish_id, excluded, duration);
  end if;
  if not exists (select 1 from jsonb_array_elements(slots -> 'days') d
    cross join lateral jsonb_array_elements(d -> 'times') t
    where d ->> 'date' = new.preferred_date and t ->> 'time' = new.preferred_time
      and (t ->> 'available')::boolean) then
    raise exception 'Booking time is no longer available' using errcode = '23P01';
  end if;
  duration := (slots ->> 'duration_minutes')::integer;
  ends := starts + make_interval(mins => duration);
  if enabled and tg_op = 'INSERT' then
    select e.id into candidate from public.store_employees e
      where e.store_id = new.store_id and e.active
        and (e.service_ids is null or new.source_dish_id = any(e.service_ids))
        and (new.employee_id is null or e.id = new.employee_id)
        and ndjc_private.employee_is_available(new.store_id, e.id, starts, ends, excluded)
      order by (
        select count(*) from public.appointment_requests b
        where b.store_id=new.store_id and b.employee_id=e.id
          and b.status in ('pending','confirmed') and (excluded is null or b.id<>excluded)
          and ((b.booking_start_local at time zone coalesce(nullif(b.booking_time_zone,''),'UTC'))
               at time zone (slots->>'time_zone'))::date = starts::date
          and not exists (select 1 from public.booking_deposit_payments p
            where p.booking_id=b.id and p.submitted_at is null)
      ), e.id limit 1;
    if not found then raise exception 'Employee is unavailable' using errcode = '23P01'; end if;
    new.employee_id := candidate;
  end if;
  return new;
end
$function$
;
