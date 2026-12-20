begin;
create table ndjc_private.activity_push_config (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
insert into ndjc_private.activity_push_config values (true,false);
create table ndjc_private.activity_push_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  store_id text not null, payload jsonb not null,
  environment text not null, origin text not null,
  created_at timestamptz not null default now()
);
create table ndjc_private.activity_push_deliveries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references ndjc_private.activity_push_events(id) on delete cascade,
  device_id uuid not null, audience text not null, client_id text, conversation_id text,
  state text not null default 'pending' check (state in ('pending','leased','sent','dead','cancelled')),
  attempts integer not null default 0, lease_id uuid, lease_until timestamptz,
  next_attempt_at timestamptz not null default now(), last_status integer,
  unique(event_id,device_id)
);
create index activity_push_pending_idx on ndjc_private.activity_push_deliveries(state,next_attempt_at,lease_until);
alter table ndjc_private.activity_push_config enable row level security;
alter table ndjc_private.activity_push_events enable row level security;
alter table ndjc_private.activity_push_deliveries enable row level security;
revoke all on ndjc_private.activity_push_config, ndjc_private.activity_push_events,
  ndjc_private.activity_push_deliveries from public, anon, authenticated;

create function ndjc_private.wake_activity_push()
returns void language plpgsql security definer set search_path = '' as $$
declare c ndjc_private.announcement_push_config;
begin
  if not exists(select 1 from ndjc_private.activity_push_config where enabled) then return; end if;
  select * into c from ndjc_private.announcement_push_config where singleton;
  if c.endpoint is null or c.endpoint !~ '^https://[a-z0-9-]+[.]supabase[.]co/functions/v1/announcement_push_worker$'
  then return; end if;
  perform net.http_post(url := replace(c.endpoint,'announcement_push_worker','activity_push_worker'),
    headers := jsonb_build_object('Content-Type','application/json','x-ndjc-announcement-secret',c.secret),
    body := '{}'::jsonb, timeout_milliseconds := 30000);
end $$;

create function ndjc_private.enqueue_activity_push(
  p_key text, p_store text, p_payload jsonb, p_audiences text[], p_client text, p_conversation text
) returns void language plpgsql security definer set search_path = '' as $$
declare v_origin text; v_env text; v_event uuid; v_host text;
begin
  if not exists(select 1 from ndjc_private.activity_push_config where enabled) then return; end if;
  v_origin := coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'origin','');
  if v_origin !~ '^https?://[a-zA-Z0-9.-]+(:[0-9]+)?$' then return; end if;
  v_host := lower(substring(v_origin from '^https?://([^:/]+)'));
  v_env := case when v_host in ('localhost','127.0.0.1','0.0.0.0') then 'development'
    when v_host like '%.vercel.app' then 'preview' else 'production' end;
  insert into ndjc_private.activity_push_events(event_key,store_id,payload,environment,origin)
    values(p_key,p_store,p_payload,v_env,v_origin) on conflict(event_key) do nothing returning id into v_event;
  if v_event is null then return; end if;
  insert into ndjc_private.activity_push_deliveries(event_id,device_id,audience,client_id,conversation_id)
    select v_event,d.id,d.audience,d.client_id,d.conversation_id from (
      select distinct on (token) id,token,audience,client_id,conversation_id
      from public.push_devices
      where store_id=p_store and audience=any(p_audiences) and nullif(btrim(token),'') is not null
        and app_environment=v_env and (v_env='production' or app_origin=v_origin)
        and (p_client is null or client_id=p_client)
        and (p_conversation is null or conversation_id=p_conversation)
      order by token,last_seen_at desc nulls last,id
    ) d;
  -- The scheduled worker recovers delivery if the immediate wake fails.
  begin perform ndjc_private.wake_activity_push(); exception when others then null; end;
end $$;

create function ndjc_private.on_chat_activity_push()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_merchant boolean; v_role text;
begin
  v_role := lower(coalesce(new.role,''));
  if v_role not in ('client','merchant') then return new; end if;
  v_merchant := v_role='client';
  perform ndjc_private.enqueue_activity_push('chat:'||new.id,new.store_id,
    jsonb_build_object('type','chat_message','push_type','chat_message','store_id',new.store_id,
      'conversation_id',new.conversation_id,'message_id',new.id,'open_as',case when v_merchant then 'merchant' else 'client' end,
      'target_audience',case when v_merchant then 'chat_merchant' else 'chat_client' end,
      'target_client_id',new.client_id),
    case when v_merchant then array['chat_merchant'] else array['chat_client'] end,
    case when v_merchant then null else new.client_id end,
    case when v_merchant then null else new.conversation_id end);
  return new;
exception when others then
  raise warning 'Chat push queue unavailable: %', sqlerrm;
  return new;
end $$;
create trigger ndjc_chat_activity_push after insert on public.chat_messages
  for each row execute function ndjc_private.on_chat_activity_push();

create function ndjc_private.on_booking_activity_push()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_merchant boolean; v_type text;
begin
  if tg_op='INSERT' then
    if new.status <> 'pending' then return new; end if;
    v_merchant := true; v_type := 'appointment_created';
  else
    if new.status is not distinct from old.status or new.status not in ('confirmed','cancelled','completed','no_show') then return new; end if;
    v_merchant := new.status='cancelled' and coalesce(new.cancelled_by,'')='customer';
    v_type := case when v_merchant then 'appointment_cancelled' else 'appointment_status' end;
  end if;
  perform ndjc_private.enqueue_activity_push('booking:'||new.id::text||':'||new.status,new.store_id,
    jsonb_build_object('type',v_type,'push_type',v_type,'store_id',new.store_id,
      'appointment_id',new.id,'appointment_status',new.status,
      'open_as',case when v_merchant then 'merchant' else 'client' end,
      'target_audience',case when v_merchant then 'appointment_merchant' else 'appointment_client' end,
      'target_client_id',new.client_id),
    case when v_merchant then array['appointment_merchant','chat_merchant'] else array['appointment_client','chat_client'] end,
    case when v_merchant then null else new.client_id end,null);
  return new;
exception when others then
  raise warning 'Booking push queue unavailable: %', sqlerrm;
  return new;
end $$;
create trigger ndjc_booking_activity_push after insert or update of status on public.appointment_requests
  for each row execute function ndjc_private.on_booking_activity_push();

create function public.ndjc_activity_push_queued(p_key text,p_environment text)
returns boolean language sql security definer set search_path = '' as $$
  select exists(select 1 from ndjc_private.activity_push_events where event_key=p_key and environment=p_environment)
$$;
create function public.ndjc_claim_activity_push(p_secret text)
returns table(delivery_id uuid,lease_id uuid) language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or not exists(select 1 from ndjc_private.announcement_push_config where secret=p_secret)
  then raise exception 'Forbidden' using errcode='42501'; end if;
  update ndjc_private.activity_push_deliveries set state='dead',lease_id=null,lease_until=null
    where state='leased' and lease_until<now() and attempts>=5;
  return query with picked as (
    select d.id from ndjc_private.activity_push_deliveries d
    where d.attempts<5 and d.next_attempt_at<=now()
      and (d.state='pending' or (d.state='leased' and d.lease_until<now()))
    order by d.next_attempt_at,d.id for update skip locked limit 8
  ) update ndjc_private.activity_push_deliveries d set state='leased',lease_id=gen_random_uuid(),
      lease_until=now()+interval '5 minutes',attempts=d.attempts+1
    from picked where d.id=picked.id returning d.id,d.lease_id;
end $$;
create function public.ndjc_get_activity_push(p_id uuid,p_lease uuid)
returns table(token text,store_id text,device_id uuid,audience text,payload jsonb)
language sql security definer set search_path = '' as $$
  select d.token,e.store_id,d.id,d.audience,e.payload
  from ndjc_private.activity_push_deliveries q
  join ndjc_private.activity_push_events e on e.id=q.event_id
  join public.push_devices d on d.id=q.device_id and d.store_id=e.store_id and d.audience=q.audience
    and d.client_id is not distinct from q.client_id
    and d.conversation_id is not distinct from q.conversation_id
    and d.app_environment=e.environment and (e.environment='production' or d.app_origin=e.origin)
  where q.id=p_id and q.lease_id=p_lease and q.state='leased' and q.lease_until>now()
    and ((e.payload->>'type'='chat_message' and exists (
      select 1 from public.chat_messages m where m.id=e.payload->>'message_id'
        and m.store_id=e.store_id and m.conversation_id=e.payload->>'conversation_id'))
      or (e.payload->>'type' like 'appointment_%' and exists (
      select 1 from public.appointment_requests a where a.id::text=e.payload->>'appointment_id'
        and a.store_id=e.store_id and a.status=e.payload->>'appointment_status')))
$$;
create function public.ndjc_finish_activity_push(p_id uuid,p_lease uuid,p_result text,p_status integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result is null or p_result not in ('sent','retry','dead','cancelled')
  then raise exception 'Invalid outcome' using errcode='22023'; end if;
  update ndjc_private.activity_push_deliveries d
    set state=case when p_result='retry' and d.attempts<5 then 'pending'
      when p_result='retry' then 'dead' else p_result end,
      next_attempt_at=now()+make_interval(mins=>least(5,d.attempts)),
      last_status=p_status,lease_id=null,lease_until=null
    where d.id=p_id and d.lease_id=p_lease and d.state='leased';
end $$;
revoke all on function ndjc_private.wake_activity_push(),
  ndjc_private.enqueue_activity_push(text,text,jsonb,text[],text,text),
  ndjc_private.on_chat_activity_push(), ndjc_private.on_booking_activity_push() from public,anon,authenticated;
revoke all on function public.ndjc_activity_push_queued(text,text), public.ndjc_claim_activity_push(text),
  public.ndjc_get_activity_push(uuid,uuid), public.ndjc_finish_activity_push(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.ndjc_activity_push_queued(text,text), public.ndjc_claim_activity_push(text),
  public.ndjc_get_activity_push(uuid,uuid), public.ndjc_finish_activity_push(uuid,uuid,text,integer) to service_role;
select cron.schedule('ndjc_activity_push','* * * * *','select ndjc_private.wake_activity_push()');
commit;
