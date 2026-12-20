-- Appointment lists use the same ordering as the page before applying offsets.
create or replace function public.ndjc_appointment_list_page(
  p_store_id text, p_client_id text, p_merchant boolean,
  p_status text, p_cancelled_by text, p_cancelled_by_not text,
  p_date text, p_date_gte text, p_date_lt text, p_service text,
  p_history_order boolean, p_limit integer, p_offset integer
) returns setof public.appointment_requests
language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_merchant is null or
    (p_merchant and not coalesce(public.can_manage_store(p_store_id), false)) or
    (not p_merchant and (nullif(btrim(p_client_id), '') is null or
      not coalesce(public.can_chat_public_store(p_store_id, p_client_id), false))) then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;
  if p_limit is null or p_limit not between 1 and 200 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid appointment page' using errcode = '22023';
  end if;
  return query select a.* from public.appointment_requests a
  where a.store_id = p_store_id
    and (p_merchant or a.client_id = p_client_id)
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
revoke all on function public.ndjc_appointment_list_page(text,text,boolean,text,text,text,text,text,text,text,boolean,integer,integer) from public;
grant execute on function public.ndjc_appointment_list_page(text,text,boolean,text,text,text,text,text,text,text,boolean,integer,integer) to anon, authenticated;

-- Return distinct filter choices instead of transferring all appointments.
create or replace function public.ndjc_appointment_filter_options(
  p_store_id text, p_client_id text, p_merchant boolean, p_limit integer, p_offset integer
) returns table(preferred_date text, service_title text, status text, cancelled_by text)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_merchant is null or
    (p_merchant and not coalesce(public.can_manage_store(p_store_id), false)) or
    (not p_merchant and (nullif(btrim(p_client_id), '') is null or
      not coalesce(public.can_chat_public_store(p_store_id, p_client_id), false))) then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;
  if p_limit is null or p_limit not between 1 and 200 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid appointment page' using errcode = '22023';
  end if;
  return query select distinct a.preferred_date, a.service_title, a.status, a.cancelled_by
  from public.appointment_requests a where a.store_id = p_store_id and (p_merchant or a.client_id = p_client_id)
  order by a.preferred_date, a.service_title, a.status, a.cancelled_by nulls last
  limit p_limit offset p_offset;
end $$;
revoke all on function public.ndjc_appointment_filter_options(text,text,boolean,integer,integer) from public;
grant execute on function public.ndjc_appointment_filter_options(text,text,boolean,integer,integer) to anon, authenticated;
