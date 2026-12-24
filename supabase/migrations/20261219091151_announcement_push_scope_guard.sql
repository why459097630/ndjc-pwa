-- Recheck the subscription environment when a queued notification is delivered.
begin;
alter table ndjc_private.announcement_push_events
  add column app_origin text, add column app_environment text;

create or replace function ndjc_private.enqueue_announcement_push(
  p_store_id text, p_id uuid, p_origin text, p_environment text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_event uuid;
begin
  if p_environment is null or p_environment not in ('production','preview','development')
     or p_origin is null
     or p_origin !~ '^https?://[a-zA-Z0-9.-]+(:[0-9]+)?$'
     or (p_environment = 'production' and p_origin !~ '^https://[a-zA-Z0-9.-]+$')
  then raise exception 'Invalid push environment' using errcode = '22023'; end if;
  if not exists (select 1 from public.announcements a
      where a.id = p_id and a.store_id = p_store_id and a.status = 'published')
  then raise exception 'Published announcement not found' using errcode = '42501'; end if;

  insert into ndjc_private.announcement_push_events(announcement_id, store_id, app_origin, app_environment)
    values (p_id, p_store_id, p_origin, p_environment) on conflict (announcement_id) do nothing
    returning id into v_event;
  if v_event is null then
    select id into v_event from ndjc_private.announcement_push_events where announcement_id = p_id;
    return v_event;
  end if;
  -- Snapshot recipients once. Production stores can use more than one domain.
  insert into ndjc_private.announcement_push_deliveries(event_id, device_id)
    select v_event, d.id from (
      select distinct on (token) id, token
      from public.push_devices
      where store_id = p_store_id and audience = 'announcement_subscriber'
        and nullif(btrim(token), '') is not null
        and app_environment = p_environment
        and (p_environment = 'production' or app_origin = p_origin)
      order by token, last_seen_at desc nulls last, id
    ) d;
  return v_event;
end $$;

create or replace function public.ndjc_get_announcement_push(p_id uuid, p_lease uuid)
returns table(token text, store_id text, announcement_id uuid, device_id uuid)
language sql security definer set search_path = '' as $$
  select d.token, e.store_id, e.announcement_id, d.id
  from ndjc_private.announcement_push_deliveries q
  join ndjc_private.announcement_push_events e on e.id = q.event_id
  join public.announcements a on a.id = e.announcement_id and a.store_id = e.store_id
  join public.push_devices d on d.id = q.device_id and d.store_id = e.store_id
  where q.id = p_id and q.lease_id = p_lease and q.state = 'leased'
    and q.lease_until > now() and a.status = 'published'
    and d.audience = 'announcement_subscriber' and nullif(btrim(d.token), '') is not null
    and d.app_environment = e.app_environment
    and (e.app_environment = 'production' or d.app_origin = e.app_origin)
$$;

commit;
