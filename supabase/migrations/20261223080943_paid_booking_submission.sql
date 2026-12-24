-- Keep payment holds in the scheduling system, outside submitted booking views.
alter table public.booking_deposit_payments add column submitted_at timestamptz;
-- Preserve all previously paid bookings and their refund history.
update public.booking_deposit_payments set submitted_at=coalesce(updated_at,now())
  where state not in ('awaiting','expired');

create function public.ndjc_booking_is_submitted(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists(select 1 from public.booking_deposit_payments where booking_id=p_id and submitted_at is null)
$$;
revoke all on function public.ndjc_booking_is_submitted(uuid) from public;
grant execute on function public.ndjc_booking_is_submitted(uuid) to anon,authenticated,service_role;
create policy ndjc_submitted_bookings_only on public.appointment_requests as restrictive
  for select to anon,authenticated using (public.ndjc_booking_is_submitted(id));

create or replace function public.ndjc_deposit_reserve(p_request_id uuid,p_payload jsonb,p_mode text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_store text := p_payload->>'store_id';
  v_dish uuid := nullif(p_payload->>'source_dish_id','')::uuid;
  q jsonb;
  v_amount integer;
  v_currency text;
  v_notice integer;
  v_account public.store_payment_accounts;
  v_booking public.appointment_requests;
  v_payment public.booking_deposit_payments;
begin
  if p_mode is null or p_mode not in ('test','live')
    or not coalesce(public.can_chat_public_store(v_store,p_payload->>'client_id'),false)
    or not coalesce(public.can_write_store(v_store),false) then
    raise exception 'Booking access denied' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || v_store,0));
  perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('deposit-settings:' || v_store,0));

  select * into v_payment from public.booking_deposit_payments where booking_id=p_request_id;
  if found then
    -- The booking RPC checks ownership and rejects reuse with different booking details.
    if v_payment.store_id is distinct from v_store or not exists (
      select 1 from public.appointment_requests where id=p_request_id and store_id=v_store
        and client_id=p_payload->>'client_id'
    ) then
      raise exception 'Request ID already used' using errcode='22023';
    end if;
    perform pg_catalog.set_config('ndjc.deposit_reserving',p_request_id::text,true);
  select * into v_booking from public.ndjc_submit_booking(p_request_id,p_payload);
  perform pg_catalog.set_config('ndjc.deposit_reserving','',true);
    if (p_payload->>'deposit_expected_minor') is distinct from v_payment.amount_minor::text
      or (p_payload->>'deposit_expected_currency') is distinct from v_payment.currency
      or (p_payload->>'deposit_expected_notice_hours') is distinct from v_payment.cancel_notice_hours::text
    then
      raise exception 'Deposit quote has changed' using errcode='22023';
    end if;
    return to_jsonb(v_payment);
  end if;
  if exists(select 1 from public.appointment_requests where id=p_request_id) then
    raise exception 'Request ID already used' using errcode='22023';
  end if;

  perform 1 from public.dishes where store_id=v_store and id=v_dish for share;
  q := ndjc_private.current_deposit(v_store,v_dish);
  v_amount := (q->>'amount_minor')::integer;
  v_currency := q->>'currency';
  v_notice := (q->>'cancel_notice_hours')::integer;
  if not coalesce((q->>'required')::boolean,false)
    or (p_payload->>'deposit_expected_minor') is distinct from v_amount::text
    or (p_payload->>'deposit_expected_currency') is distinct from v_currency
    or (p_payload->>'deposit_expected_notice_hours') is distinct from v_notice::text then
    raise exception 'Deposit quote has changed' using errcode='22023';
  end if;
  select * into v_account from public.store_payment_accounts where store_id=v_store for share;
  if v_amount is null or not coalesce((q->>'available')::boolean,false) or v_account.stripe_mode is distinct from p_mode then
    raise exception 'Deposit is unavailable' using errcode='22023';
  end if;
  perform pg_catalog.set_config('ndjc.deposit_reserving',p_request_id::text,true);
  select * into v_booking from public.ndjc_submit_booking(p_request_id,p_payload);
  perform pg_catalog.set_config('ndjc.deposit_reserving','',true);
  insert into public.booking_deposit_payments(booking_id,store_id,stripe_account_id,stripe_mode,
    amount_minor,currency,cancel_notice_hours,state,expires_at)
    values(p_request_id,v_store,v_account.stripe_account_id,p_mode,v_amount,v_currency,v_notice,'awaiting',now()+interval '35 minutes')
    returning * into v_payment;
  return to_jsonb(v_payment);
end $$;

create or replace function public.ndjc_deposit_apply_payment(p_booking_id uuid,p_account text,p_session text,
  p_intent text,p_amount integer,p_currency text) returns text
language plpgsql set search_path = '' as $$
declare p public.booking_deposit_payments; b public.appointment_requests;
begin
  select * into p from public.booking_deposit_payments where booking_id=p_booking_id;
  if not found then raise exception 'Unknown deposit' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || p.store_id,0));
  select * into p from public.booking_deposit_payments where booking_id=p_booking_id for update;
  select * into b from public.appointment_requests where id=p_booking_id for update;
  if p.stripe_account_id <> p_account or p.amount_minor <> p_amount or p.currency <> p_currency or
     (p.stripe_session_id is not null and p.stripe_session_id <> p_session) or
     (p.stripe_payment_intent_id is not null and p.stripe_payment_intent_id <> p_intent) or
     nullif(p_session,'') is null or nullif(p_intent,'') is null then
    raise exception 'Payment details mismatch' using errcode='22023';
  end if;
  if p.state in ('paid','refund_pending','refunded','retained','refund_failed','partially_refunded') then return p.state; end if;
  if p.state='awaiting' and p.expires_at > now() and b.status='pending' then
    update public.booking_deposit_payments set state='paid',submitted_at=now(),stripe_session_id=p_session,
      stripe_payment_intent_id=p_intent,updated_at=now() where booking_id=p_booking_id;
    return 'paid';
  end if;
  update public.booking_deposit_payments set state='refund_pending',stripe_session_id=p_session,
    stripe_payment_intent_id=p_intent,updated_at=now() where booking_id=p_booking_id;
  if b.status in ('pending','confirmed') then
    update public.appointment_requests set status='cancelled',cancelled_by='system' where id=p_booking_id;
  end if;
  return 'refund_pending';
end $$;

create or replace function ndjc_private.on_booking_activity_push()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_merchant boolean; v_type text;
begin
  -- A deposit reservation is only a temporary hold until Stripe confirms payment.
  if tg_op='INSERT' and current_setting('ndjc.deposit_reserving',true)=new.id::text then return new; end if;
  if tg_op='UPDATE' and exists(select 1 from public.booking_deposit_payments
    where booking_id=new.id and submitted_at is null) then return new; end if;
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

revoke all on function public.ndjc_deposit_reserve(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.ndjc_deposit_reserve(uuid,jsonb,text) to service_role;
revoke all on function public.ndjc_deposit_apply_payment(uuid,text,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.ndjc_deposit_apply_payment(uuid,text,text,text,integer,text) to service_role;
