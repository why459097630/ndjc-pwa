-- Validate combined merchant edits against the final employee and time in one row update.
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
      order by e.id limit 1;
    if not found then raise exception 'Employee is unavailable' using errcode = '23P01'; end if;
    new.employee_id := candidate;
  end if;
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.ndjc_prepare_booking_interval()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    -- Only a merchant may combine a schedule change with assignment or status.
    if (to_jsonb(new) - array['preferred_date','preferred_time','employee_id','status','cancelled_by','cancelled_at','updated_at'])
       is distinct from (to_jsonb(old) - array['preferred_date','preferred_time','employee_id','status','cancelled_by','cancelled_at','updated_at']) then
      raise exception 'Booking details cannot be changed during rescheduling' using errcode = '22023';
    end if;
    if row(new.employee_id,new.status,new.cancelled_by,new.cancelled_at) is distinct from
       row(old.employee_id,old.status,old.cancelled_by,old.cancelled_at) and
       not coalesce(public.can_manage_store(old.store_id), false) then
      raise exception 'Booking access denied' using errcode = '42501';
    end if;
    if new.status not in ('pending','confirmed','cancelled','completed','no_show') then
      raise exception 'Invalid booking status' using errcode = '22023';
    end if;
    if new.preferred_date is null or new.preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or new.preferred_time is null or new.preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Invalid booking date or time' using errcode = '22007';
    end if;
    if new.employee_id is distinct from old.employee_id and new.employee_id is not null then
      -- Validate the new employee at the new time, excluding this booking.
      if exists (select 1 from public.booking_deposit_payments
        where booking_id = old.id and (submitted_at is null or state <> 'paid')) then
        raise exception 'Booking is not reschedulable' using errcode = '22023';
      end if;
      v_slots := ndjc_private.employee_booking_slots(old.store_id, old.source_dish_id, old.id,
        old.booking_duration_minutes, new.employee_id);
    else
      v_slots := public.ndjc_reschedule_slots(old.store_id, old.id);
    end if;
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
       and not (new.status = 'cancelled' and new.cancelled_by = 'system'
                and old.status in ('pending', 'confirmed')
                and current_user in ('service_role', 'postgres')
                and current_setting('role', true) in ('none', 'service_role', 'postgres'))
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
$function$
;

create or replace function public.ndjc_save_booking_changes(
  p_store_id text, p_booking_id uuid, p_employee_id uuid, p_status text,
  p_expected_updated_at timestamptz, p_preferred_date text, p_preferred_time text
) returns setof public.appointment_requests
language plpgsql security definer set search_path = '' as $$
declare b public.appointment_requests;
begin
  if not coalesce(public.can_manage_store(p_store_id), false)
     or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('pending','confirmed','cancelled','completed','no_show') then
    raise exception 'Invalid booking status' using errcode = '22023';
  end if;
  if (p_preferred_date is null) <> (p_preferred_time is null) then
    raise exception 'Booking date and time must be supplied together' using errcode = '22007';
  end if;
  select * into b from public.appointment_requests
    where store_id = p_store_id and id = p_booking_id for update;
  if not found or p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Booking has changed' using errcode = '40001';
  end if;
  if b.status = 'cancelled' and b.cancelled_by = 'customer' then
    raise exception 'Customer cancelled booking cannot be changed' using errcode = '22023';
  end if;
  if p_employee_id is not null and p_employee_id is distinct from b.employee_id
     and p_status not in ('pending','confirmed') then
    raise exception 'Employee cannot be changed for a terminal booking' using errcode = '22023';
  end if;
  if p_preferred_date is not null and
     row(p_preferred_date,p_preferred_time) is distinct from row(b.preferred_date,b.preferred_time)
     and b.status not in ('pending','confirmed') then
    raise exception 'Booking is not reschedulable' using errcode = '22023';
  end if;
  if row(coalesce(p_preferred_date,b.preferred_date),coalesce(p_preferred_time,b.preferred_time),
         coalesce(p_employee_id,b.employee_id),p_status) is distinct from
     row(b.preferred_date,b.preferred_time,b.employee_id,b.status) then
    update public.appointment_requests set
      preferred_date = coalesce(p_preferred_date,b.preferred_date),
      preferred_time = coalesce(p_preferred_time,b.preferred_time),
      employee_id = coalesce(p_employee_id,b.employee_id),
      status = p_status,
      cancelled_by = case when p_status is not distinct from b.status then b.cancelled_by
        when p_status = 'cancelled' then 'merchant' else null end,
      cancelled_at = case when p_status is not distinct from b.status then b.cancelled_at
        when p_status = 'cancelled' then clock_timestamp() else null end
      where store_id = p_store_id and id = p_booking_id returning * into b;
  end if;
  return next b;
end $$;
revoke all on function public.ndjc_save_booking_changes(text,uuid,uuid,text,timestamptz,text,text) from public, anon;
grant execute on function public.ndjc_save_booking_changes(text,uuid,uuid,text,timestamptz,text,text) to authenticated;
