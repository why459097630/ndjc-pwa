-- Save employee and status in one transaction, preserving existing booking guards.
create function public.ndjc_save_booking_changes(
  p_store_id text, p_booking_id uuid, p_employee_id uuid,
  p_status text, p_expected_updated_at timestamptz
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
  select * into b from public.appointment_requests
    where store_id = p_store_id and id = p_booking_id for update;
  if not found or p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Booking has changed' using errcode = '40001';
  end if;
  if b.status = 'cancelled' and b.cancelled_by = 'customer' then
    raise exception 'Customer cancelled booking cannot be changed' using errcode = '22023';
  end if;

  -- The employee guard requires a separate row update. Both updates share this transaction.
  if p_employee_id is not null and b.employee_id is distinct from p_employee_id then
    if p_status not in ('pending','confirmed') then
      raise exception 'Employee cannot be changed for a terminal booking' using errcode = '22023';
    end if;
    select * into b from public.ndjc_assign_booking_employee(
      p_store_id, p_booking_id, p_employee_id, b.updated_at);
  end if;
  if b.status is distinct from p_status then
    update public.appointment_requests
      set status = p_status,
          cancelled_by = case when p_status = 'cancelled' then 'merchant' else null end,
          cancelled_at = case when p_status = 'cancelled' then clock_timestamp() else null end
      where store_id = p_store_id and id = p_booking_id returning * into b;
  end if;
  return next b;
end
$$;
revoke all on function public.ndjc_save_booking_changes(text,uuid,uuid,text,timestamptz) from public, anon;
grant execute on function public.ndjc_save_booking_changes(text,uuid,uuid,text,timestamptz) to authenticated;
