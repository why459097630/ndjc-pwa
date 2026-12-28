-- Wake on publish and drain bounded batches, retaining cron recovery.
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
  if exists(select 1 from ndjc_private.announcement_push_deliveries where event_id=v_event) then
    -- The cron remains a fallback if the immediate wake cannot be scheduled.
    begin perform ndjc_private.run_announcement_push(); exception when others then null; end;
  end if;
  return v_event;
end $$;

create or replace function public.ndjc_claim_announcement_push(p_secret text)
returns table(delivery_id uuid, lease_id uuid)
language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or not exists (
    select 1 from ndjc_private.announcement_push_config where secret = p_secret
  ) then raise exception 'Forbidden' using errcode = '42501'; end if;
  return query with picked as (
    select d.id from ndjc_private.announcement_push_deliveries d
    where d.attempts < 5 and d.next_attempt_at <= now()
      and (d.state = 'pending' or (d.state = 'leased' and d.lease_until < now()))
    order by d.next_attempt_at, d.id for update skip locked limit 32
  )
  update ndjc_private.announcement_push_deliveries d
    set state = 'leased', lease_id = gen_random_uuid(),
      lease_until = now() + interval '5 minutes', attempts = d.attempts + 1
    from picked where d.id = picked.id returning d.id, d.lease_id;
  -- Expired final leases cannot remain stuck forever.
  update ndjc_private.announcement_push_deliveries
    set state = 'dead', lease_id = null, lease_until = null
    where state = 'leased' and lease_until < now() and attempts >= 5;
end $$;


-- Continue only when ready work remains. Concurrent workers use SKIP LOCKED.
create function public.ndjc_wake_announcement_push(p_secret text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or not exists(select 1 from ndjc_private.announcement_push_config where secret=p_secret)
  then raise exception 'Forbidden' using errcode='42501'; end if;
  if exists(select 1 from ndjc_private.announcement_push_deliveries
    where attempts < 5 and next_attempt_at <= now()
      and (state='pending' or (state='leased' and lease_until < now())))
  then perform ndjc_private.run_announcement_push(); end if;
end $$;
revoke all on function public.ndjc_wake_announcement_push(text) from public, anon, authenticated;
grant execute on function public.ndjc_wake_announcement_push(text) to service_role;
