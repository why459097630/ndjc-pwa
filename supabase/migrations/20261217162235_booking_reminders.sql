-- Requires the existing NDJC booking schema and Supabase pg_cron / pg_net.
begin;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

alter table public.appointment_settings
  add column if not exists reminder_mode text not null default 'off'
  check (reminder_mode in ('off', '24h', '1h', 'both'));

create table if not exists ndjc_private.booking_reminder_config (
  singleton boolean primary key default true check (singleton),
  secret text not null default (gen_random_uuid()::text || gen_random_uuid()::text),
  endpoint text
);
insert into ndjc_private.booking_reminder_config(singleton) values (true)
on conflict do nothing;

create table if not exists ndjc_private.booking_reminder_deliveries (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.appointment_requests(id) on delete cascade,
  device_id uuid not null references public.push_devices(id) on delete cascade,
  starts_at timestamptz not null,
  lead_minutes integer not null check (lead_minutes in (60, 1440)),
  state text not null default 'pending' check (state in ('pending', 'leased', 'sent', 'dead')),
  attempts integer not null default 0,
  lease_id uuid,
  lease_until timestamptz,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (booking_id, device_id, starts_at, lead_minutes)
);
create index if not exists booking_reminder_pending_idx
  on ndjc_private.booking_reminder_deliveries(state, next_attempt_at, lease_until);
revoke all on ndjc_private.booking_reminder_config, ndjc_private.booking_reminder_deliveries
  from public, anon, authenticated;

-- This view of eligible deliveries is evaluated again immediately before sending.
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
      and r.starts_at - make_interval(mins => r.lead_minutes) > now() - interval '15 minutes'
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
    and (b.booking_start_local at time zone z.name) - make_interval(mins => l.minutes) > now() - interval '15 minutes'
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

revoke all on function ndjc_private.booking_reminder_is_current(uuid) from public, anon, authenticated;
revoke all on function public.ndjc_claim_booking_reminders(text),
  public.ndjc_get_booking_reminder(uuid, uuid),
  public.ndjc_finish_booking_reminder(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ndjc_claim_booking_reminders(text),
  public.ndjc_get_booking_reminder(uuid, uuid),
  public.ndjc_finish_booking_reminder(uuid, uuid, text) to service_role;

create or replace function ndjc_private.run_booking_reminders()
returns void language plpgsql security definer set search_path = ''
as $$
declare c ndjc_private.booking_reminder_config;
begin
  select * into c from ndjc_private.booking_reminder_config where singleton;
  if c.endpoint is null then return; end if;
  if c.endpoint !~ '^https://[a-z0-9-]+[.]supabase[.]co/functions/v1/booking_reminders$' then
    raise exception 'Invalid reminder endpoint';
  end if;
  perform net.http_post(url := c.endpoint,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ndjc-reminder-secret', c.secret),
    body := '{}'::jsonb, timeout_milliseconds := 30000);
end
$$;
revoke all on function ndjc_private.run_booking_reminders() from public, anon, authenticated;
select cron.schedule('ndjc_booking_reminders', '* * * * *', 'select ndjc_private.run_booking_reminders()');
commit;
