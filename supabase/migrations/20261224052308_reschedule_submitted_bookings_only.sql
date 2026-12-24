begin;

-- A payment hold is not a submitted booking. Keep it out of the reschedule path.
create or replace function ndjc_private.guard_merchant_booking_reschedule()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if row(new.preferred_date, new.preferred_time) is distinct from row(old.preferred_date, old.preferred_time) then
    if not coalesce(public.can_manage_store(old.store_id), false)
       or not coalesce(public.can_write_store(old.store_id), false) then
      raise exception 'Booking access denied' using errcode = '42501';
    end if;
    if exists (select 1 from public.booking_deposit_payments
      where booking_id = old.id and (submitted_at is null or state <> 'paid')) then
      raise exception 'Booking is not reschedulable' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;

create or replace function public.ndjc_reschedule_slots(p_store_id text, p_booking_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.appointment_requests;
begin
  if not coalesce(public.can_manage_store(p_store_id), false)
     or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  select * into b from public.appointment_requests where store_id = p_store_id and id = p_booking_id;
  if not found then raise exception 'Booking access denied' using errcode = '42501'; end if;
  if b.status not in ('pending', 'confirmed') or exists (
    select 1 from public.booking_deposit_payments
    where booking_id = b.id and (submitted_at is null or state <> 'paid')
  ) then raise exception 'Booking is not reschedulable' using errcode = '22023'; end if;
  if b.employee_id is not null and exists (
    select 1 from public.appointment_settings where store_id = p_store_id and employee_booking_enabled
  ) then
    return ndjc_private.employee_booking_slots(p_store_id, b.source_dish_id, b.id, b.booking_duration_minutes, b.employee_id);
  end if;
  return ndjc_private.booking_slots_for_duration(p_store_id, null, b.id, b.booking_duration_minutes);
end $$;

commit;
