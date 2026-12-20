begin;
create table ndjc_private.notification_receipts (
  store_id text not null, client_id text not null,
  kind text not null check (kind in ('booking','announcement')),
  item_key text not null, viewed_at timestamptz not null default now(),
  primary key (store_id, client_id, kind, item_key)
);
alter table ndjc_private.notification_receipts enable row level security;
revoke all on ndjc_private.notification_receipts from public, anon, authenticated;

create function public.ndjc_notification_receipts(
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
      where p_kind = 'booking' and a.store_id = p_store_id and a.client_id = p_client_id
        and a.status::text in ('confirmed','cancelled','canceled')
      union all
      select a.id::text from public.announcements a
      where p_kind = 'announcement' and a.store_id = p_store_id and a.status::text = 'published'
    ) x on conflict do nothing;
  end if;
  with items as (
    select a.id::text || ':' || case when a.status::text = 'confirmed' then 'Confirmed' else 'Cancelled' end as k
    from public.appointment_requests a
    where p_kind = 'booking' and a.store_id = p_store_id and a.client_id = p_client_id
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
revoke all on function public.ndjc_notification_receipts(text,text,text,boolean,text[]) from public, anon;
grant execute on function public.ndjc_notification_receipts(text,text,text,boolean,text[]) to authenticated, service_role;
commit;
