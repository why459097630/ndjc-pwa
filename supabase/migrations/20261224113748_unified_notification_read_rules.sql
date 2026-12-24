-- Independent notification events keep reschedules distinct from status receipts.
create table ndjc_private.booking_notification_events (
  event_key text primary key,
  store_id text not null,
  client_id text not null,
  booking_id uuid not null references public.appointment_requests(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table ndjc_private.booking_notification_events enable row level security;
revoke all on ndjc_private.booking_notification_events from public, anon, authenticated;
create index on ndjc_private.booking_notification_events(store_id, client_id);

-- Preserve existing read keys for the current status.
insert into ndjc_private.booking_notification_events(event_key,store_id,client_id,booking_id)
select a.id::text || ':' || case when a.status::text = 'confirmed' then 'Confirmed' else 'Cancelled' end,
  a.store_id, a.client_id, a.id
from public.appointment_requests a
where a.client_id is not null and ndjc_private.booking_is_submitted(a.id)
  and (a.status::text = 'confirmed' or
    (a.status::text in ('cancelled','canceled') and a.cancelled_by is distinct from 'customer'))
on conflict do nothing;

create function ndjc_private.record_booking_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_id is null or not ndjc_private.booking_is_submitted(new.id) then return new; end if;
  if (new.status is distinct from old.status and
      (new.status::text = 'confirmed' or
       (new.status::text in ('cancelled','canceled') and new.cancelled_by is distinct from 'customer')))
     or (row(new.preferred_date,new.preferred_time) is distinct from row(old.preferred_date,old.preferred_time)
         and new.status::text in ('pending','confirmed')) then
    insert into ndjc_private.booking_notification_events(event_key,store_id,client_id,booking_id)
    values ('event:' || gen_random_uuid()::text,new.store_id,new.client_id,new.id);
  end if;
  return new;
end $$;
create trigger ndjc_booking_notification_event
after update of status, preferred_date, preferred_time on public.appointment_requests
for each row execute function ndjc_private.record_booking_notification();
revoke all on function ndjc_private.record_booking_notification() from public, anon, authenticated;

create or replace function public.ndjc_notification_receipts(
  p_store_id text, p_client_id text, p_kind text, p_mark boolean, p_local_keys text[]
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or auth.uid()::text is distinct from p_client_id
    or not coalesce(public.can_chat_public_store(p_store_id,p_client_id),false)
    or p_kind is null or p_kind not in ('booking','announcement') then
    raise exception 'Notification access denied' using errcode = '42501';
  end if;
  if p_mark then
    insert into ndjc_private.notification_receipts(store_id,client_id,kind,item_key)
    select p_store_id,p_client_id,p_kind,k from (
      select e.event_key as k from ndjc_private.booking_notification_events e
      where p_kind = 'booking' and e.store_id = p_store_id and e.client_id = p_client_id
      union all
      select a.id::text from public.announcements a
      where p_kind = 'announcement' and a.store_id = p_store_id and a.status::text = 'published'
    ) x on conflict do nothing;
  end if;
  with items as (
    select e.event_key as k from ndjc_private.booking_notification_events e
    where p_kind = 'booking' and e.store_id = p_store_id and e.client_id = p_client_id
    union all
    select a.id::text from public.announcements a
    where p_kind = 'announcement' and a.store_id = p_store_id and a.status::text = 'published'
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

-- Mark the whole selected conversation, including messages outside the loaded page.
create function public.ndjc_mark_conversation_read(
  p_store_id text, p_conversation_id text, p_client_id text, p_as_merchant boolean
) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_as_merchant is null or p_client_id is null or not exists (
    select 1 from public.chat_conversations c where c.store_id=p_store_id
      and c.conversation_id=p_conversation_id and c.client_id=p_client_id
  ) or (p_as_merchant and not coalesce(public.can_manage_store(p_store_id),false))
    or (not p_as_merchant and not coalesce(public.can_chat_public_store(p_store_id,p_client_id),false)) then
    raise exception 'Chat access denied' using errcode = '42501';
  end if;
  update public.chat_messages m set is_read=true, read_at=coalesce(m.read_at,now())
  where m.store_id=p_store_id and m.conversation_id=p_conversation_id and m.client_id=p_client_id
    and m.role=case when p_as_merchant then 'client' else 'merchant' end
    and not coalesce(m.is_read,false);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.ndjc_mark_conversation_read(text,text,text,boolean) from public, anon;
grant execute on function public.ndjc_mark_conversation_read(text,text,text,boolean) to authenticated;

create or replace function public.ndjc_merchant_chat_badge(p_store_id text)
returns bigint language plpgsql stable security invoker set search_path = '' as $$
declare total bigint;
begin
  if not coalesce(public.can_manage_store(p_store_id),false) then
    raise exception 'Chat access denied' using errcode = '42501';
  end if;
  select count(distinct m.conversation_id) into total from public.chat_messages m
  where m.store_id=p_store_id and m.role='client' and m.is_read=false
    and not exists (select 1 from public.chat_thread_meta t where t.store_id=m.store_id
      and t.conversation_id=m.conversation_id and t.merchant_archived=true);
  return total;
end $$;
revoke all on function public.ndjc_merchant_chat_badge(text) from public, anon;
grant execute on function public.ndjc_merchant_chat_badge(text) to authenticated;
