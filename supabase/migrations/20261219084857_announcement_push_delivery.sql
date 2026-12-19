-- Announcement-only delivery. Existing chat and booking delivery remain unchanged.
begin;

create table ndjc_private.announcement_push_config (
  singleton boolean primary key default true check (singleton),
  secret text not null default (gen_random_uuid()::text || gen_random_uuid()::text),
  endpoint text
);
insert into ndjc_private.announcement_push_config(singleton) values (true);

create table ndjc_private.announcement_push_events (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null unique references public.announcements(id) on delete cascade,
  store_id text not null,
  created_at timestamptz not null default now()
);
create table ndjc_private.announcement_push_deliveries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references ndjc_private.announcement_push_events(id) on delete cascade,
  device_id uuid not null,
  state text not null default 'pending' check (state in ('pending','leased','sent','dead','cancelled')),
  attempts integer not null default 0,
  lease_id uuid,
  lease_until timestamptz,
  next_attempt_at timestamptz not null default now(),
  last_status integer,
  created_at timestamptz not null default now(),
  unique(event_id, device_id)
);
create index announcement_push_pending_idx on ndjc_private.announcement_push_deliveries
  (state, next_attempt_at, lease_until);
revoke all on ndjc_private.announcement_push_config, ndjc_private.announcement_push_events,
  ndjc_private.announcement_push_deliveries from public, anon, authenticated;

-- Called inside the publish transaction or by the authenticated legacy bridge.
create function ndjc_private.enqueue_announcement_push(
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

  insert into ndjc_private.announcement_push_events(announcement_id, store_id)
    values (p_id, p_store_id) on conflict (announcement_id) do nothing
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

create function public.ndjc_publish_announcement(
  p_store_id text, p_id uuid, p_cover_url text, p_variants jsonb,
  p_body text, p_origin text, p_environment text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.announcements; v_event uuid; v_total integer; v_inserted integer;
begin
  if auth.uid() is null or not public.can_manage_store(p_store_id)
     or not public.can_write_store(p_store_id)
  then raise exception 'Announcement write denied' using errcode = '42501'; end if;
  if p_id is null or nullif(btrim(p_cover_url), '') is null then
    raise exception 'Cover and ID are required' using errcode = '22023';
  end if;
  insert into public.announcements(id, store_id, cover_url, cover_image_variants,
      title, title_i18n, body, body_i18n, status, updated_at)
    values (p_id, p_store_id, p_cover_url, p_variants, null, '{}'::jsonb,
      coalesce(btrim(p_body), ''), jsonb_build_object('default', coalesce(btrim(p_body), '')),
      'published', now())
    on conflict (id) do nothing;
  get diagnostics v_inserted = row_count;
  select * into a from public.announcements where id = p_id for update;
  if a.store_id is distinct from p_store_id then
    raise exception 'Announcement does not belong to store' using errcode = '42501';
  end if;
  if a.status = 'draft' then
    update public.announcements set cover_url = p_cover_url, cover_image_variants = p_variants,
      body = coalesce(btrim(p_body), ''),
      body_i18n = jsonb_build_object('default', coalesce(btrim(p_body), '')),
      status = 'published', updated_at = now()
      where id = p_id returning * into a;
  elsif a.status is distinct from 'published' then
    raise exception 'Invalid announcement state' using errcode = '22023';
  elsif v_inserted = 0 and not exists (
    select 1 from ndjc_private.announcement_push_events where announcement_id = p_id
  ) then
    raise exception 'Announcement already published' using errcode = '23505';
  end if;
  v_event := ndjc_private.enqueue_announcement_push(p_store_id, p_id, p_origin, p_environment);
  select count(*) into v_total from ndjc_private.announcement_push_deliveries where event_id = v_event;
  return jsonb_build_object('announcement', to_jsonb(a), 'event_id', v_event, 'total', v_total);
end $$;

-- Legacy clients save first and then call send_push. Only the trusted Edge
-- bridge may enqueue; it must check membership and write access first.
create function public.ndjc_enqueue_legacy_announcement_push(
  p_store_id text, p_id uuid, p_origin text, p_environment text
) returns uuid language sql security definer set search_path = '' as $$
  select ndjc_private.enqueue_announcement_push(p_store_id, p_id, p_origin, p_environment)
$$;

create function public.ndjc_claim_announcement_push(p_secret text)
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
    order by d.next_attempt_at, d.id for update skip locked limit 8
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

create function public.ndjc_get_announcement_push(p_id uuid, p_lease uuid)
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
$$;

create function public.ndjc_finish_announcement_push(p_id uuid, p_lease uuid, p_result text, p_status integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result is null or p_result not in ('sent','retry','dead','cancelled') then
    raise exception 'Invalid delivery result' using errcode = '22023';
  end if;
  update ndjc_private.announcement_push_deliveries d
    set state = case when p_result = 'retry' and d.attempts < 5 then 'pending'
                     when p_result = 'retry' then 'dead' else p_result end,
      next_attempt_at = now() + make_interval(mins => least(5, d.attempts)),
      last_status = p_status, lease_id = null, lease_until = null
    where d.id = p_id and d.lease_id = p_lease and d.state = 'leased';
end $$;

create function ndjc_private.run_announcement_push()
returns void language plpgsql security definer set search_path = '' as $$
declare c ndjc_private.announcement_push_config;
begin
  select * into c from ndjc_private.announcement_push_config where singleton;
  if c.endpoint is null then return; end if;
  if c.endpoint !~ '^https://[a-z0-9-]+[.]supabase[.]co/functions/v1/announcement_push_worker$'
  then raise exception 'Invalid worker endpoint'; end if;
  perform net.http_post(url := c.endpoint,
    headers := jsonb_build_object('Content-Type','application/json','x-ndjc-announcement-secret',c.secret),
    body := '{}'::jsonb, timeout_milliseconds := 30000);
end $$;

revoke all on function ndjc_private.enqueue_announcement_push(text,uuid,text,text),
  ndjc_private.run_announcement_push() from public, anon, authenticated;
revoke all on function public.ndjc_publish_announcement(text,uuid,text,jsonb,text,text,text),
  public.ndjc_enqueue_legacy_announcement_push(text,uuid,text,text),
  public.ndjc_claim_announcement_push(text), public.ndjc_get_announcement_push(uuid,uuid),
  public.ndjc_finish_announcement_push(uuid,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.ndjc_publish_announcement(text,uuid,text,jsonb,text,text,text) to authenticated;
grant execute on function public.ndjc_enqueue_legacy_announcement_push(text,uuid,text,text),
  public.ndjc_claim_announcement_push(text), public.ndjc_get_announcement_push(uuid,uuid),
  public.ndjc_finish_announcement_push(uuid,uuid,text,integer) to service_role;
-- The endpoint is deliberately unset until the worker has been deployed.
select cron.schedule('ndjc_announcement_push', '* * * * *', 'select ndjc_private.run_announcement_push()');
commit;
