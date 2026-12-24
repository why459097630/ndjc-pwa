-- Keep the privileged predicate outside the exposed API schema.
alter function public.ndjc_booking_is_submitted(uuid) set schema ndjc_private;
alter function ndjc_private.ndjc_booking_is_submitted(uuid) rename to booking_is_submitted;
-- Security-definer read paths must also exclude unsubmitted payment holds.
create or replace function public.ndjc_notification_receipts(
  p_store_id text, p_client_id text, p_kind text, p_mark boolean, p_local_keys text[]
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or auth.uid()::text is distinct from p_client_id
    or not coalesce(public.can_chat_public_store(p_store_id, p_client_id), false)
    or p_kind is null or p_kind not in ('booking','announcement') then
    raise exception 'Notification access denied' using errcode = '42501';
  end if;
  if p_mark then
    insert into ndjc_private.notification_receipts(store_id,client_id,kind,item_key)
    select p_store_id,p_client_id,p_kind,k from (
      select a.id::text || ':' || case when a.status::text = 'confirmed' then 'Confirmed' else 'Cancelled' end as k
      from public.appointment_requests a
      where p_kind = 'booking' and ndjc_private.booking_is_submitted(a.id) and a.store_id = p_store_id and a.client_id = p_client_id
        and a.status::text in ('confirmed','cancelled','canceled')
      union all
      select a.id::text from public.announcements a
      where p_kind = 'announcement' and a.store_id = p_store_id and a.status::text = 'published'
    ) x on conflict do nothing;
  end if;
  with items as (
    select a.id::text || ':' || case when a.status::text = 'confirmed' then 'Confirmed' else 'Cancelled' end as k
    from public.appointment_requests a
    where p_kind = 'booking' and ndjc_private.booking_is_submitted(a.id) and a.store_id = p_store_id and a.client_id = p_client_id
      and a.status::text in ('confirmed','cancelled','canceled')
    union all
    select a.id::text from public.announcements a
    where p_kind = 'announcement' and a.store_id = p_store_id and a.status::text = 'published'
  ), flags as (
    select i.k, exists(select 1 from ndjc_private.notification_receipts r
      where r.store_id=p_store_id and r.client_id=p_client_id and r.kind=p_kind and r.item_key=i.k)
      or i.k = any(coalesce(p_local_keys, array[]::text[])) as seen from items i
  )
  select jsonb_build_object('count', count(*) filter (where not seen),
    'keys', coalesce(jsonb_agg(k) filter (where seen), '[]'::jsonb)) into result from flags;
  return result;
end $$;

create or replace function public.ndjc_booking_deposit_summary(p_store_id text,p_ids uuid[])
returns table(booking_id uuid,state text,amount_minor integer,currency text,refunded_minor integer)
language sql stable security definer set search_path = '' as $$
  select p.booking_id,p.state,p.amount_minor,p.currency,p.refunded_minor
  from public.booking_deposit_payments p join public.appointment_requests b on b.id=p.booking_id
  where ndjc_private.booking_is_submitted(b.id) and p.store_id=p_store_id and cardinality(p_ids)<=200 and p.booking_id=any(p_ids)
    and (public.can_manage_store(p_store_id) or public.can_chat_public_store(p_store_id,b.client_id))
$$;
