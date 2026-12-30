-- Keep the original RPC available to installed clients.
create function public.ndjc_appointment_calendar_dates_v2(
  p_store_id text, p_client_id text, p_merchant boolean,
  p_status text, p_cancelled_by text, p_cancelled_by_not text,
  p_service text, p_employee text, p_calendar_only boolean
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_merchant is null or
    (p_merchant and not coalesce(public.can_manage_store(p_store_id), false)) or
    (not p_merchant and (nullif(btrim(p_client_id), '') is null or
      not coalesce(public.can_chat_public_store(p_store_id, p_client_id), false))) then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;
  if p_calendar_only is null or (not p_merchant and (p_employee is not null or p_calendar_only)) then
    raise exception 'Invalid appointment filter' using errcode = '22023';
  end if;
  return (
    select jsonb_build_object('dates', coalesce(jsonb_agg(d.preferred_date order by d.preferred_date), '[]'::jsonb))
    from (
      select distinct a.preferred_date
      from public.appointment_requests a
      where a.store_id = p_store_id
        and (p_merchant or a.client_id = p_client_id)
        and a.preferred_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        and (not p_calendar_only or a.status in ('pending', 'confirmed', 'completed'))
        and (p_status is null or a.status = p_status)
        and (p_cancelled_by is null or a.cancelled_by = p_cancelled_by)
        and (p_cancelled_by_not is null or a.cancelled_by is null or a.cancelled_by <> p_cancelled_by_not)
        and (p_service is null or a.service_title = p_service)
        and (p_employee is null or
          case when p_employee = 'unassigned' then a.employee_id is null
            else a.employee_id::text = p_employee end)
    ) d
  );
end $$;
revoke all on function public.ndjc_appointment_calendar_dates_v2(text,text,boolean,text,text,text,text,text,boolean) from public;
grant execute on function public.ndjc_appointment_calendar_dates_v2(text,text,boolean,text,text,text,text,text,boolean) to anon, authenticated;
