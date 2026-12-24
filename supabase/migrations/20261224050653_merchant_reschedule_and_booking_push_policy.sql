-- Only merchants can move a submitted booking. Keep existing slot and interval guards.
begin;

create or replace function public.ndjc_reschedule_slots(p_store_id text, p_booking_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.appointment_requests;
begin
  if not coalesce(public.can_manage_store(p_store_id), false)
     or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  select * into b from public.appointment_requests where store_id = p_store_id and id = p_booking_id;
  if not found then raise exception 'Booking access denied' using errcode = '42501'; end if;
  if b.status not in ('pending', 'confirmed') then
    raise exception 'Booking is not reschedulable' using errcode = '22023';
  end if;
  if b.employee_id is not null and exists (
    select 1 from public.appointment_settings where store_id = p_store_id and employee_booking_enabled
  ) then
    return ndjc_private.employee_booking_slots(p_store_id, b.source_dish_id, b.id, b.booking_duration_minutes, b.employee_id);
  end if;
  return ndjc_private.booking_slots_for_duration(p_store_id, null, b.id, b.booking_duration_minutes);
end $$;

create or replace function public.ndjc_reschedule_booking(
  p_store_id text, p_booking_id uuid, p_date text, p_time text, p_expected_updated_at timestamptz
) returns setof public.appointment_requests language plpgsql security definer set search_path = '' as $$
declare b public.appointment_requests;
begin
  if not coalesce(public.can_manage_store(p_store_id), false)
     or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  select * into b from public.appointment_requests
    where store_id = p_store_id and id = p_booking_id for update;
  if not found then raise exception 'Booking access denied' using errcode = '42501'; end if;
  if p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Booking has changed' using errcode = '40001';
  end if;
  if b.status not in ('pending', 'confirmed') then
    raise exception 'Booking is not reschedulable' using errcode = '22023';
  end if;
  if p_date is null or p_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid booking date or time' using errcode = '22007';
  end if;
  if row(b.preferred_date, b.preferred_time) is not distinct from row(p_date, p_time) then
    return next b;
    return;
  end if;
  update public.appointment_requests set preferred_date = p_date, preferred_time = p_time
    where id = b.id and store_id = p_store_id returning * into b;
  return next b;
end $$;

-- Protect direct table updates as well as the RPC. Other booking updates remain unchanged.
create function ndjc_private.guard_merchant_booking_reschedule()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if row(new.preferred_date, new.preferred_time) is distinct from row(old.preferred_date, old.preferred_time)
     and (not coalesce(public.can_manage_store(old.store_id), false)
          or not coalesce(public.can_write_store(old.store_id), false)) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger a0_ndjc_merchant_booking_reschedule
  before update of preferred_date, preferred_time on public.appointment_requests
  for each row execute function ndjc_private.guard_merchant_booking_reschedule();
revoke all on function ndjc_private.guard_merchant_booking_reschedule() from public, anon, authenticated;
revoke all on function public.ndjc_reschedule_slots(text, uuid),
  public.ndjc_reschedule_booking(text, uuid, text, text, timestamptz) from public, anon;
grant execute on function public.ndjc_reschedule_slots(text, uuid),
  public.ndjc_reschedule_booking(text, uuid, text, text, timestamptz) to authenticated;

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
  perform ndjc_private.enqueue_activity_push(v_key, new.store_id,
    jsonb_build_object('type', v_type, 'push_type', v_type, 'store_id', new.store_id,
      'appointment_id', new.id, 'appointment_status', new.status,
      'open_as', case when v_merchant then 'merchant' else 'client' end,
      'target_audience', case when v_merchant then 'appointment_merchant' else 'appointment_client' end,
      'target_client_id', new.client_id) || v_extra,
    case when v_merchant then array['appointment_merchant','chat_merchant'] else array['appointment_client','chat_client'] end,
    case when v_merchant then null else new.client_id end, null);
  return new;
exception when others then
  raise warning 'Booking push queue unavailable: %', sqlerrm;
  return new;
end $$;

drop trigger ndjc_booking_activity_push on public.appointment_requests;
create trigger ndjc_booking_activity_push after insert or update of status, preferred_date, preferred_time
  on public.appointment_requests for each row execute function ndjc_private.on_booking_activity_push();

-- Do not deliver a reschedule after another move or a terminal status change.
create or replace function public.ndjc_get_activity_push(p_id uuid, p_lease uuid)
returns table(token text, store_id text, device_id uuid, audience text, payload jsonb)
language sql security definer set search_path = '' as $$
  select d.token, e.store_id, d.id, d.audience, e.payload
  from ndjc_private.activity_push_deliveries q
  join ndjc_private.activity_push_events e on e.id = q.event_id
  join public.push_devices d on d.id = q.device_id and d.store_id = e.store_id and d.audience = q.audience
    and d.client_id is not distinct from q.client_id and d.conversation_id is not distinct from q.conversation_id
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
revoke all on function ndjc_private.on_booking_activity_push() from public, anon, authenticated;
revoke all on function public.ndjc_get_activity_push(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ndjc_get_activity_push(uuid, uuid) to service_role;
commit;
