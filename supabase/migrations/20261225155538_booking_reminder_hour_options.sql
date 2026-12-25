-- Support one reminder from 1 to 24 hours. Preserve the existing 'both' mode.
alter table public.appointment_settings drop constraint if exists appointment_settings_reminder_mode_check;
alter table public.appointment_settings add constraint appointment_settings_reminder_mode_check
  check (reminder_mode = 'off' or reminder_mode = 'both' or reminder_mode ~ '^([1-9]|1[0-9]|2[0-4])h$');

alter table ndjc_private.booking_reminder_deliveries
  drop constraint if exists booking_reminder_deliveries_lead_minutes_check;
alter table ndjc_private.booking_reminder_deliveries
  add constraint booking_reminder_deliveries_lead_minutes_check
  check (lead_minutes between 60 and 1440 and lead_minutes % 60 = 0);

create or replace function ndjc_private.booking_reminder_leads(p_mode text)
returns integer[] language sql immutable set search_path = ''
as $$
  select case when p_mode = 'both' then array[60, 1440]
    when p_mode ~ '^([1-9]|1[0-9]|2[0-4])h$' then array[split_part(p_mode, 'h', 1)::integer * 60]
    else array[]::integer[] end
$$;
revoke all on function ndjc_private.booking_reminder_leads(text) from public, anon, authenticated;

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
      and r.lead_minutes = any(ndjc_private.booking_reminder_leads(s.reminder_mode))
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
  cross join lateral unnest(ndjc_private.booking_reminder_leads(s.reminder_mode)) as l(minutes)
  where b.status = 'confirmed'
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
