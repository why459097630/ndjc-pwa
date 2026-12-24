-- Save schedule, employee, and status edits through one optimistic transaction.
begin;

create function public.ndjc_save_booking_changes(
  p_store_id text,
  p_booking_id uuid,
  p_employee_id uuid,
  p_status text,
  p_expected_updated_at timestamptz,
  p_preferred_date text,
  p_preferred_time text
) returns setof public.appointment_requests
language plpgsql security definer set search_path = '' as $$
declare
  b public.appointment_requests;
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

  if p_preferred_date is not null then
    if p_status not in ('pending','confirmed') then
      raise exception 'A booking cannot be rescheduled to a terminal status' using errcode = '22023';
    end if;
    select * into b from public.ndjc_reschedule_booking(
      p_store_id, p_booking_id, p_preferred_date, p_preferred_time, b.updated_at);
  end if;

  select * into b from public.ndjc_save_booking_changes(
    p_store_id, p_booking_id, p_employee_id, p_status, b.updated_at);
  return next b;
end
$$;

revoke all on function public.ndjc_save_booking_changes(text,uuid,uuid,text,timestamptz,text,text)
  from public, anon;
grant execute on function public.ndjc_save_booking_changes(text,uuid,uuid,text,timestamptz,text,text)
  to authenticated;

commit;
