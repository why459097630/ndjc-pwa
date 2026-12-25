-- Merchant-only employee filtering is applied before pagination.
create function public.ndjc_merchant_appointment_employee_page(
  p_store_id text, p_status text, p_cancelled_by text, p_cancelled_by_not text,
  p_date text, p_date_gte text, p_date_lt text, p_service text,
  p_history_order boolean, p_limit integer, p_offset integer, p_employee text
) returns setof jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not coalesce(public.can_manage_store(p_store_id), false) then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;
  if p_limit is null or p_limit not between 1 and 200 or p_offset is null or p_offset < 0
    or p_employee is null or p_employee = '' then
    raise exception 'Invalid appointment page' using errcode = '22023';
  end if;
  return query
  select to_jsonb(a) || jsonb_build_object('employee_name', e.name)
  from public.appointment_requests a
  left join public.store_employees e on e.id = a.employee_id and e.store_id = a.store_id
  where a.store_id = p_store_id
    and (case when p_employee = 'unassigned' then a.employee_id is null else a.employee_id::text = p_employee end)
    and (p_status is null or a.status = p_status)
    and (p_cancelled_by is null or a.cancelled_by = p_cancelled_by)
    and (p_cancelled_by_not is null or a.cancelled_by is null or a.cancelled_by <> p_cancelled_by_not)
    and (p_date is null or a.preferred_date = p_date)
    and (p_date_gte is null or a.preferred_date >= p_date_gte)
    and (p_date_lt is null or a.preferred_date < p_date_lt)
    and (p_service is null or a.service_title = p_service)
  order by
    case when not coalesce(p_history_order, false) and a.status = 'pending' then 0 else 1 end,
    case when p_history_order then a.preferred_date end desc nulls last,
    case when p_history_order then a.preferred_time end desc nulls last,
    case when not coalesce(p_history_order, false) then a.preferred_date end asc nulls last,
    case when not coalesce(p_history_order, false) then a.preferred_time end asc nulls last,
    a.created_at desc nulls last, a.id asc
  limit p_limit offset p_offset;
end $$;
revoke all on function public.ndjc_merchant_appointment_employee_page(text,text,text,text,text,text,text,text,boolean,integer,integer,text) from public, anon;
grant execute on function public.ndjc_merchant_appointment_employee_page(text,text,text,text,text,text,text,text,boolean,integer,integer,text) to authenticated;
