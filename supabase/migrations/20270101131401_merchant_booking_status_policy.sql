-- Apply the same time boundaries to every booking writer.
-- Cancellation and deposit/notification processing remain in their existing triggers.
create or replace function ndjc_private.guard_booking_status_boundary()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_start timestamptz;
  v_now timestamptz := statement_timestamp();
  v_schedule_changed boolean := row(new.preferred_date, new.preferred_time, new.employee_id)
    is distinct from row(old.preferred_date, old.preferred_time, old.employee_id);
begin
  if not v_schedule_changed and new.status is not distinct from old.status then
    return new;
  end if;

  if old.status not in ('pending', 'confirmed') or old.status is null then
    raise exception 'A terminal booking cannot be changed' using errcode = '22023';
  end if;

  -- Cancellation is permitted before or after the start, including when
  -- a legacy booking has no usable start time.
  if not v_schedule_changed and new.status = 'cancelled' then
    return new;
  end if;

  begin
    v_start := coalesce(old.booking_start_local,
      (old.preferred_date || ' ' || old.preferred_time)::timestamp)
      at time zone coalesce(nullif(btrim(old.booking_time_zone), ''), 'UTC');
  exception when invalid_datetime_format or datetime_field_overflow or invalid_parameter_value then
    raise exception 'Booking start is unavailable' using errcode = '22023';
  end;
  if v_start is null then
    raise exception 'Booking start is unavailable' using errcode = '22023';
  end if;

  if v_schedule_changed then
    if v_now >= v_start or new.status not in ('pending', 'confirmed') then
      raise exception 'Booking cannot be rescheduled or reassigned after it starts' using errcode = '22023';
    end if;
  end if;

  if new.status is distinct from old.status then
    if new.status in ('pending', 'confirmed') and v_now < v_start then
      return new;
    elsif new.status = 'completed' and v_now >= v_start then
      return new;
    elsif new.status = 'no_show' and v_now >= v_start + interval '10 minutes' then
      return new;
    elsif new.status = 'cancelled' then
      return new;
    end if;
    raise exception 'Booking status is unavailable at this time' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function ndjc_private.guard_booking_status_boundary() from public, anon, authenticated;
drop trigger if exists ndjc_booking_status_boundary on public.appointment_requests;
create trigger ndjc_booking_status_boundary before update of status, preferred_date, preferred_time, employee_id
on public.appointment_requests for each row execute function ndjc_private.guard_booking_status_boundary();
