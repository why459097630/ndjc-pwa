-- Keep the confirmed refund policy and the payment reservation in one transaction.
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
    select * into v_booking from public.ndjc_submit_booking(p_request_id,p_payload);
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
  select * into v_booking from public.ndjc_submit_booking(p_request_id,p_payload);
  insert into public.booking_deposit_payments(booking_id,store_id,stripe_account_id,stripe_mode,
    amount_minor,currency,cancel_notice_hours,state,expires_at)
    values(p_request_id,v_store,v_account.stripe_account_id,p_mode,v_amount,v_currency,v_notice,'awaiting',now()+interval '35 minutes')
    returning * into v_payment;
  return to_jsonb(v_payment);
end $$;
revoke all on function public.ndjc_deposit_reserve(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.ndjc_deposit_reserve(uuid,jsonb,text) to service_role;
