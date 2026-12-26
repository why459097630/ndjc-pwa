-- Employee removal shares the booking-store lock used by booking assignment.
create or replace function ndjc_private.employee_removal_kind(p_store_id text, p_employee_id uuid)
returns text language plpgsql volatile security definer set search_path = ''
as $function$
declare store_zone text;
begin
  select s.store_time_zone into store_zone from public.appointment_settings s where s.store_id = p_store_id;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = store_zone) then store_zone := 'UTC'; end if;
  if exists (
    select 1 from public.appointment_requests b
    where b.store_id = p_store_id and b.employee_id = p_employee_id and b.status in ('pending', 'confirmed')
      and ((b.booking_end_local is not null and b.booking_end_local at time zone
        (case when exists (select 1 from pg_catalog.pg_timezone_names z where z.name = b.booking_time_zone)
          then b.booking_time_zone else store_zone end) > pg_catalog.now())
        or (b.booking_end_local is null and (b.preferred_date is null
          or b.preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          or b.preferred_date >= pg_catalog.to_char(pg_catalog.now() at time zone store_zone, 'YYYY-MM-DD'))))
  ) then return 'blocked'; end if;
  if exists (select 1 from public.appointment_requests b
    where b.store_id = p_store_id and b.employee_id = p_employee_id) then return 'archive'; end if;
  return 'delete';
end $function$;

create or replace function public.ndjc_employee_removal_plan(p_store_id text, p_employee_id uuid, p_expected_updated_at timestamptz)
returns text language plpgsql volatile security definer set search_path = ''
as $function$
begin
  if not coalesce(public.can_manage_store(p_store_id), false) or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Employee access denied' using errcode = '42501';
  end if;
  if not exists (select 1 from public.store_employees e where e.store_id = p_store_id
    and e.id = p_employee_id and not e.is_archived and e.updated_at = p_expected_updated_at) then
    raise exception 'Employee has changed' using errcode = '40001';
  end if;
  return ndjc_private.employee_removal_kind(p_store_id, p_employee_id);
end $function$;

create or replace function public.ndjc_remove_employee(p_store_id text, p_employee_id uuid, p_expected_updated_at timestamptz)
returns text language plpgsql security definer set search_path = ''
as $function$
declare action text;
begin
  if not coalesce(public.can_manage_store(p_store_id), false) or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Employee access denied' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || p_store_id, 0));
  perform 1 from public.store_employees e where e.store_id = p_store_id and e.id = p_employee_id
    and not e.is_archived and e.updated_at = p_expected_updated_at for update;
  if not found then raise exception 'Employee has changed' using errcode = '40001'; end if;
  action := ndjc_private.employee_removal_kind(p_store_id, p_employee_id);
  if action = 'blocked' then raise exception 'Employee has upcoming appointments' using errcode = '23514';
  elsif action = 'archive' then
    update public.store_employees set active = false, is_archived = true where store_id = p_store_id and id = p_employee_id;
  else delete from public.store_employees where store_id = p_store_id and id = p_employee_id;
  end if;
  return action;
end $function$;

-- Enforce the same rule for older clients that patch is_archived directly.
create or replace function ndjc_private.guard_employee_archive()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if new.is_archived and not old.is_archived then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || old.store_id, 0));
    if ndjc_private.employee_removal_kind(old.store_id, old.id) = 'blocked' then
      raise exception 'Employee has upcoming appointments' using errcode = '23514';
    end if;
  end if;
  return new;
end $function$;
drop trigger if exists ndjc_guard_employee_archive on public.store_employees;
create trigger ndjc_guard_employee_archive before update of is_archived on public.store_employees
  for each row execute function ndjc_private.guard_employee_archive();
revoke all on function ndjc_private.employee_removal_kind(text, uuid) from public, anon, authenticated;
revoke all on function ndjc_private.guard_employee_archive() from public, anon, authenticated;
revoke all on function public.ndjc_employee_removal_plan(text, uuid, timestamptz) from public, anon;
revoke all on function public.ndjc_remove_employee(text, uuid, timestamptz) from public, anon;
grant execute on function public.ndjc_employee_removal_plan(text, uuid, timestamptz) to authenticated;
grant execute on function public.ndjc_remove_employee(text, uuid, timestamptz) to authenticated;
