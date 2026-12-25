-- Persist booking notifications independently of transient delivery queue errors.
create table ndjc_private.booking_push_outbox (
  event_key text primary key,
  store_id text not null,
  payload jsonb not null,
  environment text not null,
  origin text not null,
  recipients jsonb not null,
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  dispatched_at timestamptz,
  created_at timestamptz not null default now()
);
alter table ndjc_private.booking_push_outbox enable row level security;
revoke all on ndjc_private.booking_push_outbox from public, anon, authenticated;
create index booking_push_outbox_pending_idx on ndjc_private.booking_push_outbox(next_attempt_at)
  where dispatched_at is null;

create function ndjc_private.dispatch_booking_push(p_key text)
returns void language plpgsql security definer set search_path = '' as $$
declare o ndjc_private.booking_push_outbox; v_event uuid;
begin
  select * into o from ndjc_private.booking_push_outbox where event_key=p_key for update;
  if not found or o.dispatched_at is not null then return; end if;
  insert into ndjc_private.activity_push_events(event_key,store_id,payload,environment,origin)
    values(o.event_key,o.store_id,o.payload,o.environment,o.origin)
    on conflict(event_key) do nothing returning id into v_event;
  if v_event is not null then
    insert into ndjc_private.activity_push_deliveries(event_id,device_id,audience,client_id,conversation_id)
      select v_event,r.id,r.audience,r.client_id,r.conversation_id
      from jsonb_to_recordset(o.recipients) as r(id uuid,audience text,client_id text,conversation_id text)
      on conflict(event_id,device_id) do nothing;
  end if;
  update ndjc_private.booking_push_outbox set dispatched_at=now() where event_key=p_key;
  begin perform ndjc_private.wake_activity_push(); exception when others then null; end;
end $$;

create function ndjc_private.queue_booking_push(
  p_key text,p_store text,p_payload jsonb,p_audiences text[],p_client text,p_conversation text
) returns void language plpgsql security definer set search_path = '' as $$
declare v_origin text; v_host text; v_env text; v_recipients jsonb;
begin
  if not exists(select 1 from ndjc_private.activity_push_config where enabled) then return; end if;
  v_origin := coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'origin','');
  if v_origin !~ '^https?://[a-zA-Z0-9.-]+(:[0-9]+)?$' then return; end if;
  v_host := lower(substring(v_origin from '^https?://([^:/]+)'));
  v_env := case when v_host in ('localhost','127.0.0.1','0.0.0.0') then 'development'
    when v_host like '%.vercel.app' then 'preview' else 'production' end;
  select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) into v_recipients from (
    select distinct on (token) id,audience,client_id,conversation_id
    from public.push_devices where store_id=p_store and audience=any(p_audiences)
      and nullif(btrim(token),'') is not null and app_environment=v_env
      and (v_env='production' or app_origin=v_origin)
      and (p_client is null or client_id=p_client)
      and (p_conversation is null or conversation_id=p_conversation)
    order by token,last_seen_at desc nulls last,id
  ) d;
  insert into ndjc_private.booking_push_outbox(event_key,store_id,payload,environment,origin,recipients)
    values(p_key,p_store,p_payload,v_env,v_origin,v_recipients) on conflict(event_key) do nothing;
  -- Keep the outbox row if the delivery queue is temporarily unavailable.
  begin
    perform ndjc_private.dispatch_booking_push(p_key);
  exception when others then
    update ndjc_private.booking_push_outbox set attempts=attempts+1,
      next_attempt_at=now()+interval '1 minute' where event_key=p_key and dispatched_at is null;
  end;
end $$;

create function ndjc_private.retry_booking_push_outbox()
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select event_key from ndjc_private.booking_push_outbox
    where dispatched_at is null and next_attempt_at<=now()
    order by next_attempt_at limit 100 for update skip locked
  loop
    begin
      perform ndjc_private.dispatch_booking_push(r.event_key);
    exception when others then
      update ndjc_private.booking_push_outbox set attempts=attempts+1,
        next_attempt_at=now()+make_interval(mins=>least(60,attempts+1))
        where event_key=r.event_key;
    end;
  end loop;
end $$;
revoke all on function ndjc_private.dispatch_booking_push(text),
  ndjc_private.queue_booking_push(text,text,jsonb,text[],text,text),
  ndjc_private.retry_booking_push_outbox() from public,anon,authenticated;
select cron.schedule('ndjc_booking_push_outbox','* * * * *','select ndjc_private.retry_booking_push_outbox()');

create or replace function ndjc_private.on_booking_activity_push()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_merchant boolean;
  v_type text;
  v_key text;
  v_extra jsonb := '{}'::jsonb;
  v_notice integer;
  v_zone text;
begin
  -- Unsubmitted payment holds never produce booking notifications.
  if tg_op = 'INSERT' and current_setting('ndjc.deposit_reserving', true) = new.id::text then return new; end if;
  if tg_op = 'UPDATE' and exists(select 1 from public.booking_deposit_payments
    where booking_id = new.id and submitted_at is null) then return new; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then return new; end if;
    v_merchant := true; v_type := 'appointment_created';
    v_key := 'booking:' || new.id::text || ':pending';
  elsif new.status is distinct from old.status then
    if new.status = 'cancelled' and new.cancelled_by = 'customer' then
      v_merchant := true; v_type := 'appointment_cancelled';
    elsif new.status = 'confirmed' or (new.status = 'cancelled' and new.cancelled_by = 'merchant') then
      v_merchant := false; v_type := 'appointment_status';
    else
      return new;
    end if;
    v_key := 'booking:' || new.id::text || ':' || new.status;
  elsif row(new.preferred_date, new.preferred_time) is distinct from row(old.preferred_date, old.preferred_time)
        and new.status in ('pending', 'confirmed') then
    v_merchant := false; v_type := 'appointment_status';
    v_key := 'booking:' || new.id::text || ':rescheduled:' || new.updated_at::text || ':' || new.preferred_date || 'T' || new.preferred_time;
    v_zone := coalesce(nullif(new.booking_time_zone, ''), 'UTC');
    select cancel_notice_hours into v_notice from public.booking_deposit_payments
      where booking_id = new.id and submitted_at is not null and state = 'paid';
    v_extra := jsonb_strip_nulls(jsonb_build_object(
      'event_type', 'appointment_rescheduled', 'preferred_date', new.preferred_date,
      'preferred_time', new.preferred_time, 'booking_time_zone', v_zone,
      'refund_deadline_local', case when v_notice is not null then
        to_char(((new.booking_start_local at time zone v_zone) - make_interval(hours => v_notice)) at time zone v_zone,
          'YYYY-MM-DD HH24:MI') end));
  else
    return new;
  end if;
  perform ndjc_private.queue_booking_push(v_key, new.store_id,
    jsonb_build_object('type', v_type, 'push_type', v_type, 'store_id', new.store_id,
      'appointment_id', new.id, 'appointment_status', new.status,
      'open_as', case when v_merchant then 'merchant' else 'client' end,
      'target_audience', case when v_merchant then 'appointment_merchant' else 'appointment_client' end,
      'target_client_id', new.client_id) || v_extra,
    case when v_merchant then array['appointment_merchant','chat_merchant'] else array['appointment_client','chat_client'] end,
    case when v_merchant then null else new.client_id end, null);
  return new;
end $$;


create or replace function ndjc_private.booking_reminder_is_current(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from ndjc_private.booking_reminder_deliveries r
    join public.appointment_requests b on b.id = r.booking_id
    join public.appointment_settings s on s.store_id = b.store_id
    join public.push_devices d on d.id = r.device_id
    join pg_catalog.pg_timezone_names z on z.name = b.booking_time_zone
    where r.id = p_id and b.status = 'confirmed'
      and (b.booking_start_local at time zone z.name) = r.starts_at
      and r.starts_at > now()
      and r.starts_at - make_interval(mins => r.lead_minutes) <= now()
      and (s.reminder_mode = 'both' or
        (s.reminder_mode = '24h' and r.lead_minutes = 1440) or
        (s.reminder_mode = '1h' and r.lead_minutes = 60))
      and d.store_id = b.store_id and d.client_id = b.client_id
      and d.audience = 'appointment_client' and nullif(d.token, '') is not null
  )
$$;

create or replace function public.ndjc_claim_booking_reminders(p_secret text)
returns table(delivery_id uuid, lease_id uuid)
language plpgsql security definer set search_path = ''
as $$
begin
  if p_secret is null or not exists (
    select 1 from ndjc_private.booking_reminder_config c where c.secret = p_secret
  ) then
    raise exception 'Reminder access denied' using errcode = '42501';
  end if;
  insert into ndjc_private.booking_reminder_deliveries(booking_id, device_id, starts_at, lead_minutes)
  select b.id, d.id, b.booking_start_local at time zone z.name, l.minutes
  from public.appointment_requests b
  join public.appointment_settings s on s.store_id = b.store_id
  join pg_catalog.pg_timezone_names z on z.name = b.booking_time_zone
  join public.push_devices d on d.store_id = b.store_id and d.client_id = b.client_id
    and d.audience = 'appointment_client' and nullif(d.token, '') is not null
  cross join (values (60), (1440)) as l(minutes)
  where b.status = 'confirmed'
    and (s.reminder_mode = 'both' or (s.reminder_mode = '24h' and l.minutes = 1440)
      or (s.reminder_mode = '1h' and l.minutes = 60))
    and (b.booking_start_local at time zone z.name) > now()
    and (b.booking_start_local at time zone z.name) - make_interval(mins => l.minutes) <= now()
  on conflict (booking_id, device_id, starts_at, lead_minutes) do nothing;

  return query
  with picked as (
    select r.id from ndjc_private.booking_reminder_deliveries r
    where r.attempts < 5 and r.next_attempt_at <= now()
      and (r.state = 'pending' or (r.state = 'leased' and r.lease_until < now()))
      and ndjc_private.booking_reminder_is_current(r.id)
    order by r.next_attempt_at, r.id
    for update skip locked limit 10
  )
  update ndjc_private.booking_reminder_deliveries r
  set state = 'leased', lease_id = gen_random_uuid(), lease_until = now() + interval '5 minutes',
      attempts = r.attempts + 1
  from picked where r.id = picked.id
  returning r.id, r.lease_id;
end
$$;

create or replace function public.ndjc_get_booking_reminder(p_id uuid, p_lease uuid)
returns table(token text, store_id text, booking_id uuid, starts_at timestamptz, lead_minutes integer)
language sql security definer set search_path = ''
as $$
  select d.token, b.store_id, b.id, r.starts_at, r.lead_minutes
  from ndjc_private.booking_reminder_deliveries r
  join public.appointment_requests b on b.id = r.booking_id
  join public.push_devices d on d.id = r.device_id
  where r.id = p_id and r.lease_id = p_lease and r.state = 'leased'
    and r.lease_until > now() and ndjc_private.booking_reminder_is_current(r.id)
$$;

create or replace function public.ndjc_finish_booking_reminder(p_id uuid, p_lease uuid, p_result text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_result not in ('sent', 'retry', 'dead') or p_result is null then
    raise exception 'Invalid reminder result' using errcode = '22023';
  end if;
  update ndjc_private.booking_reminder_deliveries r
  set state = case when p_result = 'retry' and r.attempts < 5 then 'pending'
                   when p_result = 'sent' then 'sent' else 'dead' end,
      next_attempt_at = now() + make_interval(mins => least(5, r.attempts)),
      lease_id = null, lease_until = null
  where r.id = p_id and r.lease_id = p_lease and r.state = 'leased';
end
$$;


-- Legacy push endpoints must also recognize a booking waiting for queue recovery.
create or replace function public.ndjc_activity_push_queued(p_key text,p_environment text)
returns boolean language sql security definer set search_path = '' as $$
  select exists(select 1 from ndjc_private.activity_push_events
    where event_key=p_key and environment=p_environment)
    or exists(select 1 from ndjc_private.booking_push_outbox
      where event_key=p_key and environment=p_environment)
$$;
revoke all on function public.ndjc_activity_push_queued(text,text) from public,anon,authenticated;
grant execute on function public.ndjc_activity_push_queued(text,text) to service_role;
