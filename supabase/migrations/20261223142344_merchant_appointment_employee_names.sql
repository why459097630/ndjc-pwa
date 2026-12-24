-- Include the assigned employee name in the merchant's paged appointment response.
create or replace function public.ndjc_merchant_appointment_list_page(
  p_store_id text, p_status text, p_cancelled_by text, p_cancelled_by_not text,
  p_date text, p_date_gte text, p_date_lt text, p_service text,
  p_history_order boolean, p_limit integer, p_offset integer
) returns setof jsonb
language sql stable security invoker set search_path = '' as $$
  select (to_jsonb(a) - 'ordinality') || jsonb_build_object('employee_name', e.name)
  from public.ndjc_appointment_list_page(
    p_store_id, null, true, p_status, p_cancelled_by, p_cancelled_by_not,
    p_date, p_date_gte, p_date_lt, p_service, p_history_order, p_limit, p_offset
  ) with ordinality as a
  left join public.store_employees e on e.id = a.employee_id and e.store_id = a.store_id
  order by a.ordinality
$$;
revoke all on function public.ndjc_merchant_appointment_list_page(text,text,text,text,text,text,text,text,boolean,integer,integer) from public, anon;
grant execute on function public.ndjc_merchant_appointment_list_page(text,text,text,text,text,text,text,text,boolean,integer,integer) to authenticated;
