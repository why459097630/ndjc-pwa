-- Bind queued merchant deliveries to the merchant registered at enqueue time.
-- Old pending merchant deliveries without a snapshot are safely cancelled.
alter table ndjc_private.activity_push_deliveries add column merchant_id text;

create function ndjc_private.snapshot_activity_push_merchant()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.audience in ('chat_merchant','appointment_merchant') then
    select nullif(btrim(d.merchant_id),'') into new.merchant_id
    from public.push_devices d where d.id = new.device_id and d.audience = new.audience;
  else
    new.merchant_id := null;
  end if;
  return new;
end $$;
revoke all on function ndjc_private.snapshot_activity_push_merchant() from public, anon, authenticated;
create trigger ndjc_snapshot_activity_push_merchant before insert on ndjc_private.activity_push_deliveries
for each row execute function ndjc_private.snapshot_activity_push_merchant();

create or replace function public.ndjc_get_activity_push(p_id uuid, p_lease uuid)
returns table(token text, store_id text, device_id uuid, audience text, payload jsonb)
language sql security definer set search_path = '' as $$
  select d.token, e.store_id, d.id, d.audience, e.payload
  from ndjc_private.activity_push_deliveries q
  join ndjc_private.activity_push_events e on e.id = q.event_id
  join public.push_devices d on d.id = q.device_id and d.store_id = e.store_id and d.audience = q.audience
    and d.client_id is not distinct from q.client_id and d.conversation_id is not distinct from q.conversation_id
    and (q.audience not in ('chat_merchant','appointment_merchant')
      or (q.merchant_id is not null and d.merchant_id = q.merchant_id))
    and d.app_environment = e.environment and (e.environment = 'production' or d.app_origin = e.origin)
  where q.id = p_id and q.lease_id = p_lease and q.state = 'leased' and q.lease_until > now()
    and ((e.payload->>'type' = 'chat_message' and exists (
      select 1 from public.chat_messages m where m.id = e.payload->>'message_id'
        and m.store_id = e.store_id and m.conversation_id = e.payload->>'conversation_id'))
      or (e.payload->>'type' like 'appointment_%' and exists (
      select 1 from public.appointment_requests a where a.id::text = e.payload->>'appointment_id'
        and a.store_id = e.store_id and case when e.payload->>'event_type' = 'appointment_rescheduled' then
          a.status in ('pending','confirmed') and a.preferred_date = e.payload->>'preferred_date'
            and a.preferred_time = e.payload->>'preferred_time'
          else a.status = e.payload->>'appointment_status' end)))
$$;

revoke all on function public.ndjc_get_activity_push(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ndjc_get_activity_push(uuid, uuid) to service_role;
