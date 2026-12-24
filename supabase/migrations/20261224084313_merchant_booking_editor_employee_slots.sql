-- Preview availability for the selected employee while excluding the edited booking.
create function public.ndjc_reschedule_slots(p_store_id text, p_booking_id uuid, p_employee_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.appointment_requests;
begin
  if not coalesce(public.can_manage_store(p_store_id), false)
     or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  select * into b from public.appointment_requests where store_id = p_store_id and id = p_booking_id;
  if not found then raise exception 'Booking access denied' using errcode = '42501'; end if;
  if b.status not in ('pending','confirmed') or exists (
    select 1 from public.booking_deposit_payments
    where booking_id = b.id and (submitted_at is null or state <> 'paid')
  ) then raise exception 'Booking is not reschedulable' using errcode = '22023'; end if;
  if p_employee_id is null or not exists (
    select 1 from public.appointment_settings s join public.store_employees e on e.store_id = s.store_id
    where s.store_id = p_store_id and s.employee_booking_enabled and e.id = p_employee_id and e.active
      and (e.service_ids is null or b.source_dish_id = any(e.service_ids))
  ) then raise exception 'Employee is unavailable' using errcode = '22023'; end if;
  return ndjc_private.employee_booking_slots(p_store_id, b.source_dish_id, b.id, b.booking_duration_minutes, p_employee_id);
end $$;
revoke all on function public.ndjc_reschedule_slots(text,uuid,uuid) from public, anon;
grant execute on function public.ndjc_reschedule_slots(text,uuid,uuid) to authenticated;
