-- Serialize new bookings with global policy changes and item preference updates.
create or replace function public.ndjc_booking_deposit_quote(p_store_id text,p_dish_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not coalesce(public.can_read_public_store(p_store_id),false) then
    raise exception 'Store unavailable' using errcode='42501';
  end if;
  if not exists(select 1 from public.dishes where store_id=p_store_id and id=p_dish_id and not coalesce(hidden,false)) then
    raise exception 'Item unavailable' using errcode='42501';
  end if;
  select jsonb_build_object('required',true,'amount_minor',s.amount_minor,'currency',c.currency,
    'cancel_notice_hours',c.cancel_notice_hours,'available',s.amount_minor is not null and
      coalesce(a.charges_enabled and a.payouts_enabled and a.details_submitted,false))
    into v from public.dishes d join public.booking_deposit_settings c on c.store_id=d.store_id and c.enabled
    left join public.booking_deposit_services s on s.store_id=d.store_id and s.dish_id=d.id
    left join public.store_payment_accounts a on a.store_id=d.store_id
    where d.store_id=p_store_id and d.id=p_dish_id and d.booking_deposit_required;
  return coalesce(v,jsonb_build_object('required',false));
end $$;

create or replace function ndjc_private.guard_booking_deposit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare required boolean; caller text := current_setting('role',true);
begin
  if tg_op='INSERT' then
    -- Match the settings writer lock even when the settings row does not yet exist.
    perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('deposit-settings:' || new.store_id,0));
    perform 1 from public.dishes where store_id=new.store_id and id=new.source_dish_id for share;
    perform 1 from public.booking_deposit_settings where store_id=new.store_id for share;
    select exists(select 1 from public.booking_deposit_settings s join public.dishes d on d.store_id=s.store_id
      where s.store_id=new.store_id and s.enabled and d.id=new.source_dish_id and d.booking_deposit_required) into required;
    if required and not (caller in ('service_role','postgres') or
      (caller='none' and session_user='postgres')) then
      raise exception 'Deposit payment required' using errcode='42501';
    end if;
  elsif new.status is distinct from old.status and new.status in ('confirmed','completed','no_show') then
    if exists(select 1 from public.booking_deposit_payments where booking_id=old.id
      and state in ('awaiting','expired','refund_pending','refunded','refund_failed')) then
      raise exception 'Deposit has not been paid' using errcode='22023';
    end if;
  end if;
  return new;
end $$;

create or replace function public.ndjc_deposit_reserve(p_request_id uuid, p_payload jsonb, p_mode text)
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
  perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('deposit-settings:' || v_store,0));
  perform 1 from public.booking_deposit_settings where store_id=v_store for share;
  select d.amount_minor,s.currency,s.cancel_notice_hours into v_amount,v_currency,v_notice
    from public.booking_deposit_settings s join public.booking_deposit_services d on d.store_id=s.store_id
    join public.dishes item on item.id=d.dish_id and item.store_id=s.store_id
    where s.store_id=v_store and s.enabled and d.dish_id=v_dish and item.booking_deposit_required;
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

