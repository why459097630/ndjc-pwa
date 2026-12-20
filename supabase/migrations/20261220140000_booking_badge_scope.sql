-- Read badge state independently of filtered or paginated appointment lists.
create or replace function public.ndjc_booking_badge(
  p_store_id text, p_client_id text, p_merchant boolean, p_today text,
  p_seen_keys text[], p_include_keys boolean
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  result jsonb;
begin
  if p_merchant is null or
    (p_merchant and not coalesce(public.can_manage_store(p_store_id), false)) or
    (not p_merchant and (nullif(btrim(p_client_id), '') is null or
      not coalesce(public.can_chat_public_store(p_store_id, p_client_id), false))) then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;

  if p_merchant then
    select jsonb_build_object('count', count(*), 'keys', '[]'::jsonb) into result
    from public.appointment_requests a
    where a.store_id = p_store_id and a.status::text = 'pending'
      and a.preferred_date >= p_today;
  else
    with alerts as (
      select a.id::text || ':' || case when a.status::text = 'confirmed'
        then 'Confirmed' else 'Cancelled' end as key
      from public.appointment_requests a
      where a.store_id = p_store_id and a.client_id = p_client_id
        and a.status::text in ('confirmed', 'cancelled', 'canceled')
    )
    select jsonb_build_object(
      'count', count(*) filter (where not (key = any(coalesce(p_seen_keys, array[]::text[])))),
      'keys', case when coalesce(p_include_keys, false)
        then coalesce(jsonb_agg(key order by key), '[]'::jsonb) else '[]'::jsonb end
    ) into result from alerts;
  end if;
  return result;
end $$;
revoke all on function public.ndjc_booking_badge(text,text,boolean,text,text[],boolean) from public;
grant execute on function public.ndjc_booking_badge(text,text,boolean,text,text[],boolean) to anon, authenticated;
