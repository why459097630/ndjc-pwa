-- A paid booking uses the existing booking lock, availability checks and exclusion constraints.
create function ndjc_private.guard_booking_deposit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare required boolean; caller text := current_setting('role',true);
begin
  if tg_op = 'INSERT' then
    -- Serialize with settings changes before deciding whether payment is required.
    perform 1 from public.booking_deposit_settings where store_id=new.store_id for share;
    select exists (select 1 from public.booking_deposit_settings s
      join public.booking_deposit_services d on d.store_id=s.store_id
      where s.store_id=new.store_id and s.enabled and d.dish_id=new.source_dish_id) into required;
    if required and not (caller in ('service_role','postgres') or
      (caller = 'none' and session_user = 'postgres')) then
      raise exception 'Deposit payment required' using errcode='42501';
    end if;
  elsif new.status is distinct from old.status and new.status in ('confirmed','completed','no_show') then
    if exists (select 1 from public.booking_deposit_payments
      where booking_id=old.id and state in ('awaiting','expired','refund_pending','refunded','refund_failed')) then
      raise exception 'Deposit has not been paid' using errcode='22023';
    end if;
  end if;
  return new;
end $$;
revoke all on function ndjc_private.guard_booking_deposit() from public;
create trigger b_ndjc_booking_deposit before insert or update on public.appointment_requests
  for each row execute function ndjc_private.guard_booking_deposit();

create function public.ndjc_deposit_reserve(p_request_id uuid, p_payload jsonb, p_mode text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_store text := p_payload ->> 'store_id';
  v_dish uuid := nullif(p_payload ->> 'source_dish_id','')::uuid;
  v_client text := p_payload ->> 'client_id';
  v_amount integer; v_currency text; v_notice integer; v_account public.store_payment_accounts;
  v_booking public.appointment_requests; v_payment public.booking_deposit_payments;
begin
  if p_mode not in ('test','live') or p_mode is null or not coalesce(public.can_chat_public_store(v_store,v_client),false)
     or not coalesce(public.can_write_store(v_store),false) then
    raise exception 'Booking access denied' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || v_store,0));
  perform 1 from public.booking_deposit_settings where store_id=v_store for share;
  select d.amount_minor,s.currency,s.cancel_notice_hours into v_amount,v_currency,v_notice
    from public.booking_deposit_settings s join public.booking_deposit_services d on d.store_id=s.store_id
    join public.dishes item on item.id=d.dish_id and item.store_id=s.store_id
    where s.store_id=v_store and s.enabled and d.dish_id=v_dish;
  select * into v_account from public.store_payment_accounts where store_id=v_store for share;
  if v_amount is null or v_account.stripe_mode is distinct from p_mode or
     not coalesce(v_account.charges_enabled and v_account.payouts_enabled and v_account.details_submitted,false) then
    raise exception 'Deposit is unavailable' using errcode='22023';
  end if;
  if (p_payload ->> 'deposit_expected_minor') is distinct from v_amount::text
     or (p_payload ->> 'deposit_expected_currency') is distinct from v_currency then
    raise exception 'Deposit quote has changed' using errcode='22023';
  end if;
  select * into v_payment from public.booking_deposit_payments where booking_id=p_request_id;
  if not found and exists (select 1 from public.appointment_requests where id=p_request_id) then
    raise exception 'Request ID already used' using errcode='22023';
  end if;
  select * into v_booking from public.ndjc_submit_booking(p_request_id,p_payload);
  if v_payment.booking_id is null then
    insert into public.booking_deposit_payments(booking_id,store_id,stripe_account_id,stripe_mode,
      amount_minor,currency,cancel_notice_hours,state,expires_at)
      values(p_request_id,v_store,v_account.stripe_account_id,p_mode,v_amount,v_currency,v_notice,'awaiting',now()+interval '35 minutes')
      returning * into v_payment;
  end if;
  return to_jsonb(v_payment);
end $$;
revoke all on function public.ndjc_deposit_reserve(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.ndjc_deposit_reserve(uuid,jsonb,text) to service_role;

create function public.ndjc_deposit_apply_payment(p_booking_id uuid,p_account text,p_session text,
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
  if p.state in ('paid','refund_pending','refunded','retained','refund_failed') then return p.state; end if;
  if p.state='awaiting' and p.expires_at > now() and b.status='pending' then
    update public.booking_deposit_payments set state='paid',stripe_session_id=p_session,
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
revoke all on function public.ndjc_deposit_apply_payment(uuid,text,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.ndjc_deposit_apply_payment(uuid,text,text,text,integer,text) to service_role;

create function public.ndjc_expire_booking_deposits() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; count_expired integer := 0;
begin
  for r in select booking_id,store_id from public.booking_deposit_payments
    where state='awaiting' and expires_at <= now() order by store_id,booking_id limit 500 loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || r.store_id,0));
    update public.booking_deposit_payments set state='expired',updated_at=now()
      where booking_id=r.booking_id and state='awaiting' and expires_at <= now();
    if found then
      update public.appointment_requests set status='cancelled',cancelled_by='system'
        where id=r.booking_id and status in ('pending','confirmed');
      count_expired := count_expired + 1;
    end if;
  end loop;
  return count_expired;
end $$;
revoke all on function public.ndjc_expire_booking_deposits() from public,anon,authenticated;
grant execute on function public.ndjc_expire_booking_deposits() to service_role;
select cron.schedule('ndjc-expire-booking-deposits','* * * * *','select public.ndjc_expire_booking_deposits()');

-- Only the payment service may release a Checkout session confirmed expired by Stripe.
create function public.ndjc_deposit_cancel_unpaid(p_booking_id uuid) returns text
language plpgsql set search_path = '' as $$
declare p public.booking_deposit_payments;
begin
  select * into p from public.booking_deposit_payments where booking_id=p_booking_id;
  if not found then raise exception 'Unknown deposit' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || p.store_id,0));
  select * into p from public.booking_deposit_payments where booking_id=p_booking_id for update;
  if p.state <> 'awaiting' then return p.state; end if;
  update public.booking_deposit_payments set state='expired',updated_at=now() where booking_id=p_booking_id;
  update public.appointment_requests set status='cancelled',cancelled_by='system'
    where id=p_booking_id and status in ('pending','confirmed');
  return 'expired';
end $$;
revoke all on function public.ndjc_deposit_cancel_unpaid(uuid) from public,anon,authenticated;
grant execute on function public.ndjc_deposit_cancel_unpaid(uuid) to service_role;
