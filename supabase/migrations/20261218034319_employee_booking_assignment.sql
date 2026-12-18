begin;

alter table public.appointment_settings add column employee_booking_enabled boolean not null default false;
alter table public.appointment_requests add column employee_id uuid;
alter table public.appointment_requests add constraint appointment_employee_store_fk
  foreign key (store_id, employee_id) references public.store_employees(store_id, id);
create index appointment_requests_employee_time on public.appointment_requests(store_id, employee_id, booking_start_local)
  where status in ('pending', 'confirmed');

-- Employee schedules use the store's local date and time.
create function ndjc_private.employee_is_available(
  p_store text, p_employee uuid, p_start timestamp, p_end timestamp, p_exclude uuid
) returns boolean language plpgsql set search_path = '' as $$
declare
  e public.store_employees;
  shift jsonb;
  exception jsonb;
begin
  select * into e from public.store_employees
    where store_id = p_store and id = p_employee and active;
  if not found or p_start is null or p_end is null or p_end <= p_start
     or p_start::date <> p_end::date then return false; end if;
  select value into exception from jsonb_array_elements(e.date_exceptions)
    where value ->> 'date' = to_char(p_start, 'YYYY-MM-DD');
  if found then
    if exception ->> 'kind' <> 'work' then return false; end if;
    shift := exception;
  else
    select value into shift from jsonb_array_elements(e.weekly_schedule)
      where value ->> 'weekday' = (extract(isodow from p_start)::integer - 1)::text;
    if not found then return false; end if;
  end if;
  if p_start::time < (shift ->> 'start')::time or p_end::time > (shift ->> 'end')::time then
    return false;
  end if;
  if shift ->> 'breakStart' is not null and
     tsrange(p_start, p_end, '[)') && tsrange(
       p_start::date + (shift ->> 'breakStart')::time,
       p_start::date + (shift ->> 'breakEnd')::time, '[)') then return false; end if;
  return not exists (
    select 1 from public.appointment_requests a
    where a.store_id = p_store and a.status in ('pending', 'confirmed')
      and (p_exclude is null or a.id <> p_exclude)
      and (a.employee_id is null or a.employee_id = p_employee)
      and tsrange(a.booking_start_local, a.booking_end_local, '[)') && tsrange(p_start, p_end, '[)')
  );
end
$$;

create or replace function ndjc_private.employee_booking_slots(
  p_store_id text, p_dish_id uuid, p_exclude_id uuid, p_duration integer, p_employee_id uuid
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
      and exists (
        select 1 from public.store_employees e
        where e.store_id = p_store_id and e.active
          and (p_employee_id is null or e.id = p_employee_id)
          and ndjc_private.employee_is_available(p_store_id, e.id, t,
            t + make_interval(mins => v_duration), p_exclude_id)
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

create function public.ndjc_employee_booking_slots(p_store_id text, p_dish_id uuid, p_employee_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.appointment_settings
                 where store_id = p_store_id and employee_booking_enabled) then
    raise exception 'Employee booking is disabled' using errcode = '22023';
  end if;
  return ndjc_private.employee_booking_slots(p_store_id, p_dish_id, null, null, p_employee_id);
end
$$;

create function public.ndjc_booking_employees(p_store_id text)
returns table(id uuid, name text) language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.can_read_public_store(p_store_id), false)
     and not coalesce(public.can_manage_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  return query select e.id, e.name from public.store_employees e
    where e.store_id = p_store_id and e.active and exists
      (select 1 from public.appointment_settings s where s.store_id = p_store_id and s.employee_booking_enabled)
    order by e.name, e.id;
end
$$;

create or replace function ndjc_private.ndjc_booking_slots(p_store_id text, p_dish_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.appointment_settings where store_id = p_store_id and employee_booking_enabled) then
    return ndjc_private.employee_booking_slots(p_store_id, p_dish_id, null, null, null);
  end if;
  return ndjc_private.booking_slots_for_duration(p_store_id, p_dish_id, null, null);
end
$$;

create or replace function public.ndjc_reschedule_slots(p_store_id text, p_booking_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.appointment_requests;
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
  if b.employee_id is not null then
    return ndjc_private.employee_booking_slots(p_store_id, null, b.id, b.booking_duration_minutes, b.employee_id);
  end if;
  return ndjc_private.booking_slots_for_duration(p_store_id, null, b.id, b.booking_duration_minutes);
end
$$;

-- Serialize schedule edits and feature changes with booking checks.
create function ndjc_private.lock_employee_booking_store()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || new.store_id, 0));
  return new;
end
$$;
create trigger a_lock_employee_schedule before insert or update on public.store_employees
for each row execute function ndjc_private.lock_employee_booking_store();
create trigger a_lock_employee_booking_setting before update of employee_booking_enabled on public.appointment_settings
for each row execute function ndjc_private.lock_employee_booking_store();
revoke all on function ndjc_private.lock_employee_booking_store() from public, anon, authenticated;

-- The lock covers every booking mutation, including legacy unassigned bookings.
-- Exclusion constraints remain as a second line of protection for each employee.
alter table public.appointment_requests drop constraint appointment_requests_no_overlap;
alter table public.appointment_requests add constraint appointment_employee_no_overlap
  exclude using gist (employee_id extensions.gist_uuid_ops with =,
    tsrange(booking_start_local, booking_end_local, '[)') with &&)
  where (employee_id is not null and status in ('pending', 'confirmed'));
alter table public.appointment_requests add constraint appointment_unassigned_no_overlap
  exclude using gist (store_id extensions.gist_text_ops with =,
    tsrange(booking_start_local, booking_end_local, '[)') with &&)
  where (employee_id is null and status in ('pending', 'confirmed'));

create function ndjc_private.guard_employee_booking()
returns trigger language plpgsql security definer set search_path = '' as $$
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
      if (to_jsonb(new) - array['employee_id','updated_at']) is distinct from
         (to_jsonb(old) - array['employee_id','updated_at']) then
        raise exception 'Change employee separately' using errcode = '22023';
      end if;
      if old.status not in ('pending', 'confirmed') or new.employee_id is null then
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
        and (new.employee_id is null or e.id = new.employee_id)
        and ndjc_private.employee_is_available(new.store_id, e.id, starts, ends, excluded)
      order by e.id limit 1;
    if not found then raise exception 'Employee is unavailable' using errcode = '23P01'; end if;
    new.employee_id := candidate;
  end if;
  return new;
end
$$;

-- Alphabetical ordering runs this guard before the existing interval trigger.
create trigger a_ndjc_employee_booking before insert or update on public.appointment_requests
for each row execute function ndjc_private.guard_employee_booking();

create function public.ndjc_assign_booking_employee(
  p_store_id text, p_booking_id uuid, p_employee_id uuid, p_expected_updated_at timestamptz
) returns setof public.appointment_requests
language plpgsql security definer set search_path = '' as $$
declare b public.appointment_requests;
begin
  if not coalesce(public.can_manage_store(p_store_id), false)
     or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  select * into b from public.appointment_requests where store_id = p_store_id and id = p_booking_id for update;
  if not found or p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Booking has changed' using errcode = '40001';
  end if;
  if p_employee_id is null or not exists (select 1 from public.appointment_settings
      where store_id = p_store_id and employee_booking_enabled) then
    raise exception 'Employee booking is disabled or employee missing' using errcode = '22023';
  end if;
  if b.employee_id = p_employee_id then return next b; return; end if;
  update public.appointment_requests set employee_id = p_employee_id
    where store_id = p_store_id and id = p_booking_id returning * into b;
  return next b;
end
$$;

revoke all on function ndjc_private.employee_is_available(text, uuid, timestamp, timestamp, uuid) from public, anon, authenticated;
revoke all on function ndjc_private.employee_booking_slots(text, uuid, uuid, integer, uuid) from public, anon, authenticated;
revoke all on function ndjc_private.guard_employee_booking() from public, anon, authenticated;
revoke all on function public.ndjc_employee_booking_slots(text, uuid, uuid) from public;
revoke all on function public.ndjc_booking_employees(text) from public;
revoke all on function public.ndjc_assign_booking_employee(text, uuid, uuid, timestamptz) from public, anon;
grant execute on function public.ndjc_employee_booking_slots(text, uuid, uuid) to anon, authenticated;
grant execute on function public.ndjc_booking_employees(text) to anon, authenticated;
grant execute on function public.ndjc_assign_booking_employee(text, uuid, uuid, timestamptz) to authenticated;

create or replace function public.ndjc_submit_booking(p_request_id uuid, p_payload jsonb)
returns setof public.appointment_requests
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store text := p_payload ->> 'store_id';
  v_client text := p_payload ->> 'client_id';
  v_row public.appointment_requests;
  v_employee uuid := nullif(p_payload ->> 'employee_id', '')::uuid;
  v_dish uuid := nullif(p_payload ->> 'source_dish_id', '')::uuid;
begin
  if p_request_id is null or not coalesce(public.can_chat_public_store(v_store, v_client), false)
     or not coalesce(public.can_write_store(v_store), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if nullif(btrim(p_payload ->> 'customer_name'), '') is null
     or nullif(btrim(p_payload ->> 'customer_contact'), '') is null
     or nullif(btrim(p_payload ->> 'service_title'), '') is null then
    raise exception 'Missing booking details' using errcode = '22023';
  end if;

  -- Serialize retries of the same request before checking availability.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text, 0));
  select * into v_row from public.appointment_requests
    where id = p_request_id and store_id = v_store and client_id = v_client;
  if found then
    if v_employee is not null and v_row.employee_id is distinct from v_employee then
      raise exception 'Booking request ID cannot be reused' using errcode = '22023';
    end if;
    if row(v_row.customer_name, v_row.customer_contact, v_row.service_title,
           v_row.preferred_date, v_row.preferred_time, v_row.note, v_row.source_dish_id)
       is distinct from
       row(p_payload ->> 'customer_name', p_payload ->> 'customer_contact',
           p_payload ->> 'service_title', p_payload ->> 'preferred_date',
           p_payload ->> 'preferred_time', coalesce(p_payload ->> 'note', ''), v_dish) then
      raise exception 'Booking request ID cannot be reused' using errcode = '22023';
    end if;
    return next v_row;
    return;
  end if;

  insert into public.appointment_requests (
    id, store_id, client_id, customer_name, customer_contact, service_title,
    preferred_date, preferred_time, note, source_dish_id, source_price_snapshot,
    source_image_url_snapshot, source_category_snapshot, source_recommended_snapshot, status, employee_id
  ) values (
    p_request_id, v_store, v_client, p_payload ->> 'customer_name',
    p_payload ->> 'customer_contact', p_payload ->> 'service_title',
    p_payload ->> 'preferred_date', p_payload ->> 'preferred_time',
    coalesce(p_payload ->> 'note', ''), nullif(p_payload ->> 'source_dish_id', '')::uuid,
    p_payload ->> 'source_price_snapshot', p_payload ->> 'source_image_url_snapshot',
    p_payload ->> 'source_category_snapshot',
    coalesce((p_payload ->> 'source_recommended_snapshot')::boolean, false), 'pending', v_employee
  ) on conflict (id) do nothing
  returning * into v_row;

  if not found then
    select * into v_row from public.appointment_requests
      where id = p_request_id and store_id = v_store and client_id = v_client;
    if not found or
      row(v_row.customer_name, v_row.customer_contact, v_row.service_title,
          v_row.preferred_date, v_row.preferred_time, v_row.note, v_row.source_dish_id)
      is distinct from
      row(p_payload ->> 'customer_name', p_payload ->> 'customer_contact',
          p_payload ->> 'service_title', p_payload ->> 'preferred_date',
          p_payload ->> 'preferred_time', coalesce(p_payload ->> 'note', ''),
          nullif(p_payload ->> 'source_dish_id', '')::uuid)
    then
      raise exception 'Booking request ID cannot be reused' using errcode = '22023';
    end if;
  end if;
  return next v_row;
end
$$;
revoke all on function public.ndjc_submit_booking(uuid, jsonb) from public;
grant execute on function public.ndjc_submit_booking(uuid, jsonb) to anon, authenticated;
commit;
