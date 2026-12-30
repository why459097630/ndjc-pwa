-- New guests start with existing announcements already read for each store.
-- Publication events retain the original publication time when an announcement is edited.
create table ndjc_private.announcement_read_baselines (
  store_id text not null,
  client_id text not null,
  first_seen_at timestamptz not null,
  primary key (store_id, client_id)
);
alter table ndjc_private.announcement_read_baselines enable row level security;
revoke all on ndjc_private.announcement_read_baselines from public, anon, authenticated;

create or replace function public.ndjc_notification_receipts(
  p_store_id text, p_client_id text, p_kind text, p_mark boolean, p_local_keys text[]
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb; v_first_seen timestamptz;
begin
  if auth.uid() is null or auth.uid()::text is distinct from p_client_id
    or not coalesce(public.can_chat_public_store(p_store_id,p_client_id),false)
    or p_kind is null or p_kind not in ('booking','announcement') then
    raise exception 'Notification access denied' using errcode = '42501';
  end if;
  if p_kind = 'announcement' then
    -- Existing guests with server-side announcement receipts retain their unread state.
    insert into ndjc_private.announcement_read_baselines(store_id, client_id, first_seen_at)
    values (p_store_id, p_client_id, case when exists (
      select 1 from ndjc_private.notification_receipts r
      where r.store_id = p_store_id and r.client_id = p_client_id and r.kind = 'announcement'
    ) then '-infinity'::timestamptz else clock_timestamp() end)
    on conflict (store_id, client_id) do nothing;
    select b.first_seen_at into v_first_seen
    from ndjc_private.announcement_read_baselines b
    where b.store_id = p_store_id and b.client_id = p_client_id;
  end if;
  if p_mark then
    insert into ndjc_private.notification_receipts(store_id,client_id,kind,item_key)
    select p_store_id,p_client_id,p_kind,k from (
      select e.event_key as k from ndjc_private.booking_notification_events e
      where p_kind = 'booking' and e.store_id = p_store_id and e.client_id = p_client_id
      union all
      select a.id::text from public.announcements a
      where p_kind = 'announcement' and a.store_id = p_store_id and a.status::text = 'published'
        and coalesce((select e.created_at from ndjc_private.announcement_push_events e
          where e.announcement_id = a.id and e.store_id = a.store_id), a.created_at) > v_first_seen
    ) x on conflict do nothing;
  end if;
  with items as (
    select e.event_key as k from ndjc_private.booking_notification_events e
    where p_kind = 'booking' and e.store_id = p_store_id and e.client_id = p_client_id
    union all
    select a.id::text from public.announcements a
    where p_kind = 'announcement' and a.store_id = p_store_id and a.status::text = 'published'
        and coalesce((select e.created_at from ndjc_private.announcement_push_events e
          where e.announcement_id = a.id and e.store_id = a.store_id), a.created_at) > v_first_seen
  ), flags as (
    select i.k, exists(select 1 from ndjc_private.notification_receipts r
      where r.store_id=p_store_id and r.client_id=p_client_id and r.kind=p_kind and r.item_key=i.k)
      or i.k = any(coalesce(p_local_keys,array[]::text[])) as seen from items i
  )
  select jsonb_build_object('count',count(*) filter (where not seen),
    'keys',coalesce(jsonb_agg(k) filter (where seen),'[]'::jsonb)) into result from flags;
  return result;
end $$;

revoke all on function public.ndjc_notification_receipts(text,text,text,boolean,text[]) from public, anon;
grant execute on function public.ndjc_notification_receipts(text,text,text,boolean,text[]) to authenticated, service_role;
