-- Status boundaries apply to all writers, including direct updates.
create function ndjc_private.guard_booking_status_boundary()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_start timestamptz;
  v_zone text;
begin
  if row(new.preferred_date,new.preferred_time) is distinct from row(old.preferred_date,old.preferred_time)
     and new.status not in ('pending','confirmed') then
    raise exception 'A terminal booking cannot be rescheduled' using errcode = '22023';
  end if;
  if new.status = 'no_show' and old.status is distinct from new.status then
    v_zone := coalesce(nullif(btrim(old.booking_time_zone),''),'UTC');
    begin
      v_start := coalesce(old.booking_start_local,
        (old.preferred_date || ' ' || old.preferred_time)::timestamp) at time zone v_zone;
    exception when invalid_datetime_format or datetime_field_overflow or invalid_parameter_value then
      raise exception 'Booking start is unavailable' using errcode = '22023';
    end;
    if v_start is null or clock_timestamp() < v_start then
      raise exception 'No-show is available once the appointment starts' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
revoke all on function ndjc_private.guard_booking_status_boundary() from public, anon, authenticated;
create trigger ndjc_booking_status_boundary before update of status, preferred_date, preferred_time
on public.appointment_requests for each row execute function ndjc_private.guard_booking_status_boundary();
