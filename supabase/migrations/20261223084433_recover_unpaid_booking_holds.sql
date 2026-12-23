-- Separate the customer hold deadline from Stripe's minimum Checkout lifetime.
alter table public.booking_deposit_payments add column stripe_expires_at timestamptz;
alter table public.booking_deposit_payments add column cleanup_lease_until timestamptz;
update public.booking_deposit_payments set stripe_expires_at=expires_at-interval '1 minute'
  where state='awaiting' and stripe_expires_at is null;
create index booking_deposit_expiry_work on public.booking_deposit_payments(expires_at)
  where state='awaiting';

create function ndjc_private.booking_is_active_hold(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.booking_deposit_payments
    where booking_id=p_id and state='awaiting' and submitted_at is null and expires_at>now())
$$;
revoke all on function ndjc_private.booking_is_active_hold(uuid) from public;
grant execute on function ndjc_private.booking_is_active_hold(uuid) to anon,authenticated,service_role;
alter policy ndjc_submitted_bookings_only on public.appointment_requests using (
  ndjc_private.booking_is_submitted(id) or
  (client_id=auth.uid()::text and coalesce(auth.jwt()->>'is_anonymous','false')='true'
    and ndjc_private.booking_is_active_hold(id))
);
-- Pending holds can only be cancelled through the payment service.
create policy ndjc_submitted_bookings_update on public.appointment_requests as restrictive
  for update to anon,authenticated using (ndjc_private.booking_is_submitted(id))
  with check (ndjc_private.booking_is_submitted(id));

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
    amount_minor,currency,cancel_notice_hours,state,expires_at,stripe_expires_at)
    values(p_request_id,v_store,v_account.stripe_account_id,p_mode,v_amount,v_currency,v_notice,'awaiting',now()+interval '10 minutes',now()+interval '40 minutes')
    returning * into v_payment;
  return to_jsonb(v_payment);
end $$;

create or replace function public.ndjc_deposit_apply_payment_v2(p_booking_id uuid,p_account text,p_session text,
  p_intent text,p_amount integer,p_currency text,p_paid_at timestamptz) returns text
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
  if p.state='awaiting' and p_paid_at is not null and p_paid_at <= p.expires_at and p_paid_at <= now()+interval '1 minute' and b.status='pending' then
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

revoke all on function public.ndjc_deposit_apply_payment_v2(uuid,text,text,text,integer,text,timestamptz) from public,anon,authenticated;
grant execute on function public.ndjc_deposit_apply_payment_v2(uuid,text,text,text,integer,text,timestamptz) to service_role;

create function public.ndjc_booking_deposit_summary_v3(p_store_id text,p_ids uuid[])
returns table(booking_id uuid,state text,amount_minor integer,currency text,refunded_minor integer,
  cancel_notice_hours integer,expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.booking_id,s.state,s.amount_minor,s.currency,s.refunded_minor,s.cancel_notice_hours,null::timestamptz
  from public.ndjc_booking_deposit_summary_v2(p_store_id,p_ids) s
  union all
  select p.booking_id,p.state,p.amount_minor,p.currency,p.refunded_minor,p.cancel_notice_hours,p.expires_at
  from public.booking_deposit_payments p join public.appointment_requests b on b.id=p.booking_id
  where p.store_id=p_store_id and b.store_id=p_store_id and cardinality(p_ids)<=200 and p.booking_id=any(p_ids)
    and p.state='awaiting' and p.submitted_at is null and p.expires_at>now()
    and b.client_id=auth.uid()::text and coalesce(auth.jwt()->>'is_anonymous','false')='true'
    and coalesce(public.can_chat_public_store(p_store_id,b.client_id),false)
$$;
revoke all on function public.ndjc_booking_deposit_summary_v3(text,uuid[]) from public;
grant execute on function public.ndjc_booking_deposit_summary_v3(text,uuid[]) to anon,authenticated,service_role;

-- A session can remain payable after the hold deadline. Release only after Stripe expires it.
create or replace function public.ndjc_expire_booking_deposits() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select booking_id,store_id from public.booking_deposit_payments
    where state='awaiting' and stripe_session_id is null and expires_at<=now()
      and stripe_expires_at<=now() order by store_id,booking_id limit 500 loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || r.store_id,0));
    update public.booking_deposit_payments set state='expired',updated_at=now()
      where booking_id=r.booking_id and state='awaiting' and stripe_session_id is null and stripe_expires_at<=now();
    if found then
      update public.appointment_requests set status='cancelled',cancelled_by='system'
        where id=r.booking_id and status in ('pending','confirmed');
      n := n+1;
    end if;
  end loop;
  return n;
end $$;

create function public.ndjc_claim_expired_deposit_holds() returns setof public.booking_deposit_payments
language sql security definer set search_path = '' as $$
  with candidates as (
    select booking_id from public.booking_deposit_payments
    where state='awaiting' and expires_at<=now() and stripe_session_id is not null
      and (cleanup_lease_until is null or cleanup_lease_until<=now())
    order by expires_at for update skip locked limit 25
  )
  update public.booking_deposit_payments p set cleanup_lease_until=now()+interval '2 minutes'
  from candidates c where p.booking_id=c.booking_id returning p.*
$$;
revoke all on function public.ndjc_claim_expired_deposit_holds() from public,anon,authenticated;
grant execute on function public.ndjc_claim_expired_deposit_holds() to service_role;
