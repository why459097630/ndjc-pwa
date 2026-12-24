-- Apply after the existing NDJC booking schema and private availability functions.
begin;

create or replace function ndjc_private.booking_slots_for_duration(
  p_store_id text, p_dish_id uuid, p_exclude_id uuid, p_duration integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
$$;


-- The existing public availability contract remains unchanged.
create or replace function ndjc_private.ndjc_booking_slots(p_store_id text, p_dish_id uuid)
returns jsonb language sql security definer set search_path = ''
as $$ select ndjc_private.booking_slots_for_duration(p_store_id, p_dish_id, null, null) $$;

create or replace function public.ndjc_reschedule_slots(p_store_id text, p_booking_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  b public.appointment_requests;
begin
  select * into b from public.appointment_requests where store_id = p_store_id and id = p_booking_id;
  if not found or not coalesce(public.can_write_store(p_store_id), false)
     or not (coalesce(public.can_manage_store(p_store_id), false)
             or coalesce(public.can_chat_public_store(p_store_id, b.client_id), false)) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if b.status not in ('pending', 'confirmed') then
    raise exception 'Booking is not reschedulable' using errcode = '22023';
  end if;
  return ndjc_private.booking_slots_for_duration(p_store_id, null, b.id, b.booking_duration_minutes);
end
$$;

create or replace function public.ndjc_prepare_booking_interval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_duration integer;
  v_store_duration integer;
  v_zone text;
  v_enabled boolean;
  v_slots jsonb;
begin
  if tg_op = 'UPDATE' and
     row(new.preferred_date, new.preferred_time) is distinct from row(old.preferred_date, old.preferred_time) then
    if not coalesce(public.can_write_store(old.store_id), false)
       or not (coalesce(public.can_manage_store(old.store_id), false)
               or coalesce(public.can_chat_public_store(old.store_id, old.client_id), false)) then
      raise exception 'Booking access denied' using errcode = '42501';
    end if;
    if old.status not in ('pending', 'confirmed') then
      raise exception 'Booking is not reschedulable' using errcode = '22023';
    end if;
    -- Only the requested date and time may be supplied by the caller.
    if (to_jsonb(new) - array['preferred_date','preferred_time','updated_at'])
       is distinct from (to_jsonb(old) - array['preferred_date','preferred_time','updated_at']) then
      raise exception 'Booking details cannot be changed during rescheduling' using errcode = '22023';
    end if;
    if new.preferred_date is null or new.preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or new.preferred_time is null or new.preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Invalid booking date or time' using errcode = '22007';
    end if;
    v_slots := public.ndjc_reschedule_slots(old.store_id, old.id);
    if not exists (
      select 1 from jsonb_array_elements(v_slots -> 'days') d
        cross join lateral jsonb_array_elements(d -> 'times') t
      where d ->> 'date' = new.preferred_date and t ->> 'time' = new.preferred_time
        and (t ->> 'available')::boolean
    ) then
      raise exception 'Booking time is no longer available' using errcode = '23P01';
    end if;
    new.booking_duration_minutes := old.booking_duration_minutes;
    new.booking_time_zone := v_slots ->> 'time_zone';
    new.booking_start_local := (new.preferred_date || ' ' || new.preferred_time)::timestamp;
    new.booking_end_local := new.booking_start_local + make_interval(mins => new.booking_duration_minutes);
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if row(new.id, new.store_id, new.client_id, new.customer_name,
           new.customer_contact, new.service_title, new.preferred_date,
           new.preferred_time, new.note, new.source_dish_id,
           new.source_price_snapshot, new.source_image_url_snapshot,
           new.source_category_snapshot, new.source_recommended_snapshot,
           new.booking_start_local, new.booking_end_local,
           new.booking_duration_minutes, new.booking_time_zone)
       is distinct from
       row(old.id, old.store_id, old.client_id, old.customer_name,
           old.customer_contact, old.service_title, old.preferred_date,
           old.preferred_time, old.note, old.source_dish_id,
           old.source_price_snapshot, old.source_image_url_snapshot,
           old.source_category_snapshot, old.source_recommended_snapshot,
           old.booking_start_local, old.booking_end_local,
           old.booking_duration_minutes, old.booking_time_zone) then
      -- The existing foreign key may set source_dish_id to null on dish deletion.
      if not (new.source_dish_id is null and old.source_dish_id is not null
        and row(new.id, new.store_id, new.client_id, new.customer_name,
                new.customer_contact, new.service_title, new.preferred_date,
                new.preferred_time, new.note, new.source_price_snapshot,
                new.source_image_url_snapshot, new.source_category_snapshot,
                new.source_recommended_snapshot, new.booking_start_local,
                new.booking_end_local, new.booking_duration_minutes, new.booking_time_zone)
          is not distinct from
            row(old.id, old.store_id, old.client_id, old.customer_name,
                old.customer_contact, old.service_title, old.preferred_date,
                old.preferred_time, old.note, old.source_price_snapshot,
                old.source_image_url_snapshot, old.source_category_snapshot,
                old.source_recommended_snapshot, old.booking_start_local,
                old.booking_end_local, old.booking_duration_minutes, old.booking_time_zone))
      then
        raise exception 'Booking details cannot be changed through status updates'
          using errcode = '22023';
      end if;
    end if;
    if row(new.status, new.cancelled_by, new.cancelled_at)
         is distinct from row(old.status, old.cancelled_by, old.cancelled_at)
       and not coalesce(public.can_manage_store(old.store_id), false)
       and (new.status <> 'cancelled' or new.cancelled_by is distinct from 'customer'
            or old.status not in ('pending', 'confirmed')) then
      raise exception 'Customer may only cancel an active booking' using errcode = '42501';
    end if;
    if old.status = 'cancelled' and old.cancelled_by = 'customer'
       and new.status <> old.status then
      raise exception 'Customer cancelled booking cannot be reopened' using errcode = '22023';
    end if;
    return new;
  end if;

  if new.preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or new.preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid booking date or time' using errcode = '22007';
  end if;

  v_slots := public.ndjc_booking_slots(new.store_id, new.source_dish_id);
  if not exists (
    select 1 from jsonb_array_elements(v_slots -> 'days') d
      cross join lateral jsonb_array_elements(d -> 'times') t
    where d ->> 'date' = new.preferred_date
      and t ->> 'time' = new.preferred_time
      and (t ->> 'available')::boolean
  ) then
    raise exception 'Booking time is no longer available' using errcode = '23P01';
  end if;

  select s.default_duration_minutes, s.store_time_zone, s.enabled
    into v_store_duration, v_zone, v_enabled
    from public.appointment_settings s where s.store_id = new.store_id;
  if v_enabled is false then
    raise exception 'Booking is disabled' using errcode = '22023';
  end if;
  v_zone := coalesce(nullif(btrim(v_zone), ''), 'UTC');
  if not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_zone
  ) then
    raise exception 'Invalid store time zone' using errcode = '22023';
  end if;
  if new.source_dish_id is not null then
    select d.booking_duration_minutes into v_duration
      from public.dishes d
      where d.id = new.source_dish_id and d.store_id = new.store_id;
    if not found then
      raise exception 'Booking item is unavailable' using errcode = '22023';
    end if;
  end if;
  new.booking_duration_minutes := coalesce(v_duration, v_store_duration, 30);
  new.booking_time_zone := v_zone;
  new.booking_start_local := (new.preferred_date || ' ' || new.preferred_time)::timestamp;
  new.booking_end_local := new.booking_start_local + make_interval(mins => new.booking_duration_minutes);
  return new;
end
$$;


create or replace function public.ndjc_reschedule_booking(
  p_store_id text, p_booking_id uuid, p_date text, p_time text, p_expected_updated_at timestamptz
)
returns setof public.appointment_requests
language plpgsql security definer set search_path = ''
as $$
declare
  b public.appointment_requests;
begin
  select * into b from public.appointment_requests
    where store_id = p_store_id and id = p_booking_id for update;
  if not found or not coalesce(public.can_write_store(p_store_id), false)
     or not (coalesce(public.can_manage_store(p_store_id), false)
             or coalesce(public.can_chat_public_store(p_store_id, b.client_id), false)) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Booking has changed' using errcode = '40001';
  end if;
  if b.status not in ('pending', 'confirmed') then
    raise exception 'Booking is not reschedulable' using errcode = '22023';
  end if;
  if p_date is null or p_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid booking date or time' using errcode = '22007';
  end if;
  if row(b.preferred_date, b.preferred_time) is not distinct from row(p_date, p_time) then
    return next b;
    return;
  end if;
  update public.appointment_requests set preferred_date = p_date, preferred_time = p_time
    where id = b.id and store_id = p_store_id returning * into b;
  return next b;
end
$$;

revoke all on function ndjc_private.booking_slots_for_duration(text, uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.ndjc_reschedule_slots(text, uuid) from public;
revoke all on function public.ndjc_reschedule_booking(text, uuid, text, text, timestamptz) from public;
grant execute on function public.ndjc_reschedule_slots(text, uuid) to anon, authenticated;
grant execute on function public.ndjc_reschedule_booking(text, uuid, text, text, timestamptz) to anon, authenticated;
revoke all on function public.ndjc_prepare_booking_interval() from public;

commit;
