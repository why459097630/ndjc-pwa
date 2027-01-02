-- PayPal is sandbox-only and can only be attached to explicitly registered test stores.
create table public.paypal_deposit_sandbox_accounts (
  store_id text primary key references public.stores(store_id) on delete cascade,
  tracking_id uuid not null unique default gen_random_uuid(),
  merchant_id text unique,
  ready boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.paypal_deposit_sandbox_accounts enable row level security;
revoke all on public.paypal_deposit_sandbox_accounts from public,anon,authenticated;
grant all on public.paypal_deposit_sandbox_accounts to service_role;

alter table public.booking_deposit_payments
  alter column stripe_account_id drop not null,
  alter column stripe_mode drop not null,
  add column payment_provider text not null default 'stripe' check (payment_provider in ('stripe','paypal_sandbox')),
  add column paypal_merchant_id text,
  add column paypal_order_id text unique,
  add column paypal_capture_id text unique,
  add column paypal_refund_id text,
  add constraint ndjc_payment_provider_fields check (
    (payment_provider='stripe' and stripe_account_id is not null and stripe_mode is not null
      and paypal_merchant_id is null and paypal_order_id is null and paypal_capture_id is null and paypal_refund_id is null)
    or (payment_provider='paypal_sandbox' and stripe_account_id is null and stripe_mode is null
      and stripe_session_id is null and stripe_payment_intent_id is null and stripe_refund_id is null
      and paypal_merchant_id is not null)
  );
-- Stripe records retain the original mode guard. PayPal can only use registered test stores.
drop trigger ndjc_guard_payment_mode on public.booking_deposit_payments;

create function ndjc_private.guard_payment_provider_mode() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and (new.store_id is distinct from old.store_id
    or new.payment_provider is distinct from old.payment_provider
    or new.stripe_mode is distinct from old.stripe_mode
    or new.paypal_merchant_id is distinct from old.paypal_merchant_id) then
    raise exception 'Payment identity cannot change' using errcode='23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-mode:' || new.store_id,0));
  if new.payment_provider='stripe' then
    if new.stripe_mode is distinct from public.ndjc_stripe_store_mode(new.store_id) then
      raise exception 'Stripe store mode mismatch' using errcode='23514';
    end if;
  elsif not exists(select 1 from public.stripe_payment_test_stores where store_id=new.store_id) then
    raise exception 'PayPal sandbox requires a test store' using errcode='23514';
  end if;
  return new;
end $$;
create trigger ndjc_guard_payment_mode before insert or update of store_id,stripe_mode,payment_provider,paypal_merchant_id
  on public.booking_deposit_payments for each row execute function ndjc_private.guard_payment_provider_mode();
revoke all on function ndjc_private.guard_payment_provider_mode() from public,anon,authenticated;
create function ndjc_private.paypal_sandbox_ready(p_store text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.paypal_deposit_sandbox_accounts a
    join public.stripe_payment_test_stores t on t.store_id=a.store_id
    where a.store_id=p_store and a.ready and a.merchant_id is not null)
$$;
revoke all on function ndjc_private.paypal_sandbox_ready(text) from public,anon,authenticated;
grant usage on schema ndjc_private to service_role;
grant execute on function ndjc_private.paypal_sandbox_ready(text) to service_role;

create function ndjc_private.guard_paypal_sandbox_account() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and (new.store_id is distinct from old.store_id or new.tracking_id is distinct from old.tracking_id) then
    raise exception 'PayPal account identity cannot change' using errcode='23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-mode:' || new.store_id,0));
  if not exists(select 1 from public.stripe_payment_test_stores where store_id=new.store_id) then
    raise exception 'PayPal sandbox requires a test store' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function ndjc_private.guard_paypal_sandbox_account() from public,anon,authenticated;
create trigger ndjc_guard_paypal_sandbox_account before insert or update of store_id,tracking_id
  on public.paypal_deposit_sandbox_accounts for each row execute function ndjc_private.guard_paypal_sandbox_account();

-- A sandbox account must never become a live store through removal of its test marker.
create function ndjc_private.guard_paypal_test_store() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-mode:' || old.store_id,0));
  if exists(select 1 from public.paypal_deposit_sandbox_accounts where store_id=old.store_id)
    and exists(select 1 from public.stores where store_id=old.store_id) then
    raise exception 'Remove PayPal sandbox account before removing test store' using errcode='23514';
  end if;
  return old;
end $$;
revoke all on function ndjc_private.guard_paypal_test_store() from public,anon,authenticated;
create trigger ndjc_guard_paypal_test_store before delete on public.stripe_payment_test_stores
  for each row execute function ndjc_private.guard_paypal_test_store();
create or replace function ndjc_private.current_deposit(p_store text,p_dish uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('required',true,'amount_minor',x.amount,'currency',s.currency,
    'cancel_notice_hours',s.cancel_notice_hours,'available',x.amount is not null and
    (coalesce(a.charges_enabled and a.payouts_enabled and a.details_submitted
      and a.stripe_mode=public.ndjc_stripe_store_mode(p_store),false) or ndjc_private.paypal_sandbox_ready(p_store)))
  from public.dishes d join public.booking_deposit_settings s on s.store_id=d.store_id and s.enabled
  left join public.store_payment_accounts a on a.store_id=d.store_id
  cross join lateral (select ndjc_private.deposit_minor(coalesce(d.discount_price,d.price),s.currency,
    case when d.booking_deposit_mode='default' then s.default_mode else d.booking_deposit_mode end,
    case when d.booking_deposit_mode='default' then s.default_value else d.booking_deposit_value end) amount) x
  where d.store_id=p_store and d.id=p_dish and d.booking_deposit_required
$$;
create or replace function public.ndjc_save_deposit_rules(p_store_id text,p_enabled boolean,p_currency text,
  p_notice integer,p_mode text,p_value integer,p_expected_version timestamptz)
returns void language plpgsql set search_path = '' as $$
declare s public.booking_deposit_settings;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('deposit-settings:' || p_store_id,0));
  select * into s from public.booking_deposit_settings where store_id=p_store_id for update;
  if s.updated_at is distinct from p_expected_version then
    raise exception 'Deposit settings changed on another device' using errcode='40001';
  end if;
  if p_enabled is null or p_currency is null or p_currency not in ('usd','eur','gbp','jpy','cad','aud')
    or p_notice is null or p_notice not between 0 and 168 or p_mode is null or p_mode not in ('fixed','percent')
    or p_value is null or p_value not between 1 and 99999999 or (p_mode='percent' and p_value>100) then
    raise exception 'Invalid deposit settings' using errcode='22023';
  end if;
  if p_enabled and (not exists(select 1 from public.appointment_settings where store_id=p_store_id and enabled)
    or (not exists(select 1 from public.store_payment_accounts where store_id=p_store_id
      and charges_enabled and payouts_enabled and details_submitted) and not ndjc_private.paypal_sandbox_ready(p_store_id))) then
    raise exception 'Enable booking and connect a payment account first' using errcode='22023';
  end if;
  if s.store_id is not null and s.currency<>p_currency and exists
    (select 1 from public.dishes where store_id=p_store_id and booking_deposit_mode='fixed') then
    raise exception 'Clear fixed service amounts before changing currency' using errcode='22023';
  end if;
  insert into public.booking_deposit_settings(store_id,enabled,currency,cancel_notice_hours,default_mode,default_value)
    values(p_store_id,p_enabled,p_currency,p_notice,p_mode,p_value)
    on conflict(store_id) do update set enabled=excluded.enabled,currency=excluded.currency,
      cancel_notice_hours=excluded.cancel_notice_hours,default_mode=excluded.default_mode,default_value=excluded.default_value;
end $$;
create or replace function public.ndjc_save_catalog_item_with_deposit(p_store_id text,p_dish jsonb,
  p_category_name text,p_image_urls text[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare m text := p_dish->>'booking_deposit_mode'; v integer := nullif(p_dish->>'booking_deposit_value','')::integer;
  s public.booking_deposit_settings; price numeric; amount integer;
begin
  if auth.uid() is null or not coalesce(public.can_manage_store(p_store_id),false)
    or not coalesce(public.can_write_store(p_store_id),false) then
    raise exception 'Store access denied' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('deposit-settings:' || p_store_id,0));
  if m is null or m not in ('default','fixed','percent') or (m='default' and v is not null)
    or (m='fixed' and (v is null or v not between 1 and 99999999))
    or (m='percent' and (v is null or v not between 1 and 100)) then
    raise exception 'Invalid deposit rule' using errcode='22023';
  end if;
  select * into s from public.booking_deposit_settings where store_id=p_store_id;
  price := coalesce(nullif(p_dish->>'discount_price','')::numeric,(p_dish->>'price')::numeric);
  if coalesce((p_dish->>'booking_deposit_required')::boolean,false) then
    if s.store_id is null or not s.enabled or exists(select 1 from public.appointment_settings where store_id=p_store_id and enabled is false) or (not exists(select 1 from public.store_payment_accounts
      where store_id=p_store_id and charges_enabled and payouts_enabled and details_submitted) and not ndjc_private.paypal_sandbox_ready(p_store_id)) then
      if not exists(select 1 from public.dishes where store_id=p_store_id and id=(p_dish->>'id')::uuid
        and booking_deposit_required) then
        raise exception 'Enable booking and deposits first' using errcode='22023';
      end if;
    end if;
    amount := ndjc_private.deposit_minor(price,s.currency,case when m='default' then s.default_mode else m end,
      case when m='default' then s.default_value else v end);
    if amount is null then raise exception 'Deposit exceeds price or is invalid' using errcode='22023'; end if;
  end if;
  perform public.ndjc_save_catalog_item(p_store_id,p_dish,p_category_name,p_image_urls);
  update public.dishes set booking_deposit_mode=m,booking_deposit_value=v
    where store_id=p_store_id and id=(p_dish->>'id')::uuid;
  return true;
end $$;
create function public.ndjc_paypal_sandbox_reserve(p_request_id uuid,p_payload jsonb,p_mode text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_store text := p_payload->>'store_id';
  v_dish uuid := nullif(p_payload->>'source_dish_id','')::uuid;
  q jsonb;
  v_amount integer;
  v_currency text;
  v_notice integer;
  v_account public.paypal_deposit_sandbox_accounts;
  v_booking public.appointment_requests;
  v_payment public.booking_deposit_payments;
begin
  if p_mode is distinct from 'test' or not ndjc_private.paypal_sandbox_ready(v_store)
    or not coalesce(public.can_chat_public_store(v_store,p_payload->>'client_id'),false)
    or not coalesce(public.can_write_store(v_store),false) then
    raise exception 'Booking access denied' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || v_store,0));
  perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('deposit-settings:' || v_store,0));

  select * into v_payment from public.booking_deposit_payments where booking_id=p_request_id;
  if found then
    -- The booking RPC checks ownership and rejects reuse with different booking details.
    if v_payment.payment_provider <> 'paypal_sandbox' or v_payment.store_id is distinct from v_store or not exists (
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
  select * into v_account from public.paypal_deposit_sandbox_accounts where store_id=v_store for share;
  if v_amount is null or not coalesce((q->>'available')::boolean,false) or not v_account.ready or v_account.merchant_id is null then
    raise exception 'Deposit is unavailable' using errcode='22023';
  end if;
  perform pg_catalog.set_config('ndjc.deposit_reserving',p_request_id::text,true);
  select * into v_booking from public.ndjc_submit_booking(p_request_id,p_payload);
  perform pg_catalog.set_config('ndjc.deposit_reserving','',true);
  insert into public.booking_deposit_payments(booking_id,store_id,payment_provider,paypal_merchant_id,
    amount_minor,currency,cancel_notice_hours,state,expires_at)
    values(p_request_id,v_store,'paypal_sandbox',v_account.merchant_id,v_amount,v_currency,v_notice,'awaiting',now()+interval '10 minutes')
    returning * into v_payment;
  return to_jsonb(v_payment);
end $$;
create function public.ndjc_paypal_apply_payment(p_booking_id uuid,p_account text,p_session text,
  p_intent text,p_amount integer,p_currency text,p_paid_at timestamptz) returns text
language plpgsql set search_path = '' as $$
declare p public.booking_deposit_payments; b public.appointment_requests;
begin
  select * into p from public.booking_deposit_payments where booking_id=p_booking_id;
  if not found then raise exception 'Unknown deposit' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || p.store_id,0));
  select * into p from public.booking_deposit_payments where booking_id=p_booking_id for update;
  select * into b from public.appointment_requests where id=p_booking_id for update;
  if p.payment_provider <> 'paypal_sandbox' or p.paypal_merchant_id is distinct from p_account or p.amount_minor <> p_amount or p.currency <> p_currency or
     p.paypal_order_id is null or p.paypal_order_id is distinct from p_session or
     (p.paypal_capture_id is not null and p.paypal_capture_id <> p_intent) or
     nullif(p_session,'') is null or nullif(p_intent,'') is null then
    raise exception 'Payment details mismatch' using errcode='22023';
  end if;
  if p.state in ('paid','refund_pending','refunded','retained','refund_failed','partially_refunded') then return p.state; end if;
  if p.state='awaiting' and p_paid_at is not null and p_paid_at <= p.expires_at and now() <= p.expires_at and p_paid_at <= now()+interval '1 minute' and b.status='pending' then
    update public.booking_deposit_payments set state='paid',submitted_at=now(),paypal_order_id=p_session,
      paypal_capture_id=p_intent,updated_at=now() where booking_id=p_booking_id;
    return 'paid';
  end if;
  update public.booking_deposit_payments set state='refund_pending',paypal_order_id=p_session,
    paypal_capture_id=p_intent,updated_at=now() where booking_id=p_booking_id;
  if b.status in ('pending','confirmed') then
    update public.appointment_requests set status='cancelled',cancelled_by='system' where id=p_booking_id;
  end if;
  return 'refund_pending';
end $$;
create table public.paypal_deposit_sandbox_refunds (
  refund_id text primary key,
  booking_id uuid not null references public.booking_deposit_payments(booking_id) on delete cascade,
  amount_minor integer not null check(amount_minor>0),
  created_at timestamptz not null default now()
);
alter table public.paypal_deposit_sandbox_refunds enable row level security;
revoke all on public.paypal_deposit_sandbox_refunds from public,anon,authenticated;
grant all on public.paypal_deposit_sandbox_refunds to service_role;

create function public.ndjc_paypal_sync_refund(p_booking uuid,p_capture text,p_refund text,p_amount integer)
returns void language plpgsql security definer set search_path='' as $$
declare p public.booking_deposit_payments; inserted integer; total integer;
begin
  select * into p from public.booking_deposit_payments where booking_id=p_booking for update;
  if not found or p.payment_provider <> 'paypal_sandbox' or p.paypal_capture_id is distinct from p_capture
    or nullif(p_refund,'') is null or p_amount is null or p_amount<=0 or p_amount>p.amount_minor then
    raise exception 'Refund mismatch' using errcode='22023';
  end if;
  insert into public.paypal_deposit_sandbox_refunds(refund_id,booking_id,amount_minor)
    values(p_refund,p_booking,p_amount) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted=0 then
    if not exists(select 1 from public.paypal_deposit_sandbox_refunds
      where refund_id=p_refund and booking_id=p_booking and amount_minor=p_amount) then
      raise exception 'Refund identity mismatch' using errcode='22023';
    end if;
    return;
  end if;
  select coalesce(sum(amount_minor),0)::integer into total from public.paypal_deposit_sandbox_refunds where booking_id=p_booking;
  if total>p.amount_minor then raise exception 'Refund exceeds payment' using errcode='22023'; end if;
  update public.booking_deposit_payments set refunded_minor=total,
    state=case when total=amount_minor then 'refunded'
      when state='refund_pending' then 'refund_pending' else 'partially_refunded' end,
    refund_lease_until=null,updated_at=now() where booking_id=p_booking;
end $$;
create function public.ndjc_paypal_refund_result(p_id uuid,p_refund text,p_result text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.booking_deposit_payments;
begin
  select * into p from public.booking_deposit_payments where booking_id=p_id for update;
  if not found or p.payment_provider <> 'paypal_sandbox' or p.state <> 'refund_pending' then return; end if;
  if p.paypal_refund_id is not null and p_refund is distinct from p.paypal_refund_id then return; end if;
  if p_result='pending' and nullif(p_refund,'') is not null then
    update public.booking_deposit_payments set paypal_refund_id=p_refund,refund_lease_until=now()+interval '1 hour',
      updated_at=now() where booking_id=p_id;
  elsif p_result in ('failed','transport_error') then
    update public.booking_deposit_payments set
      state=case when refund_attempts>=9 then 'refund_failed' else 'refund_pending' end,
      refund_attempts=refund_attempts+1,
      refund_generation=refund_generation+case when p_result='failed' then 1 else 0 end,
      paypal_refund_id=case when p_result='failed' then null else paypal_refund_id end,
      refund_lease_until=now()+interval '5 minutes',updated_at=now() where booking_id=p_id;
  end if;
end $$;

create function public.ndjc_paypal_claim_work() returns setof public.booking_deposit_payments
language sql security definer set search_path='' as $$
  update public.booking_deposit_payments p set refund_lease_until=now()+interval '2 minutes'
  where p.booking_id in (select q.booking_id from public.booking_deposit_payments q
    where q.payment_provider='paypal_sandbox' and q.state='refund_pending'
      and coalesce(q.refund_lease_until,'-infinity'::timestamptz)<=now()
    order by q.updated_at for update skip locked limit 25) returning p.*
$$;
create function public.ndjc_paypal_claim_expired() returns setof public.booking_deposit_payments
language sql security definer set search_path='' as $$
  update public.booking_deposit_payments p set cleanup_lease_until=now()+interval '2 minutes'
  where p.booking_id in (select q.booking_id from public.booking_deposit_payments q
    where q.payment_provider='paypal_sandbox' and q.state='awaiting' and q.expires_at<=now()
      and coalesce(q.cleanup_lease_until,'-infinity'::timestamptz)<=now()
    order by q.expires_at for update skip locked limit 25) returning p.*
$$;
create function public.ndjc_paypal_claim_notifications() returns table(booking_id uuid,store_id text,client_id text)
language sql security definer set search_path='' as $$
  with claimed as (
    update public.booking_deposit_payments p set notify_lease_until=now()+interval '2 minutes'
    where p.booking_id in (select q.booking_id from public.booking_deposit_payments q
      where q.payment_provider='paypal_sandbox' and q.notify_pending
        and coalesce(q.notify_lease_until,'-infinity'::timestamptz)<=now()
      order by q.updated_at for update skip locked limit 25)
    returning p.booking_id,p.store_id
  ) select c.booking_id,c.store_id,b.client_id from claimed c join public.appointment_requests b on b.id=c.booking_id
    where b.status='pending'
$$;
revoke all on function public.ndjc_paypal_sync_refund(uuid,text,text,integer),public.ndjc_paypal_sandbox_reserve(uuid,jsonb,text),
  public.ndjc_paypal_apply_payment(uuid,text,text,text,integer,text,timestamptz),
  public.ndjc_paypal_refund_result(uuid,text,text),public.ndjc_paypal_claim_work(),
  public.ndjc_paypal_claim_expired(),public.ndjc_paypal_claim_notifications() from public,anon,authenticated;
grant execute on function public.ndjc_paypal_sync_refund(uuid,text,text,integer),public.ndjc_paypal_sandbox_reserve(uuid,jsonb,text),
  public.ndjc_paypal_apply_payment(uuid,text,text,text,integer,text,timestamptz),
  public.ndjc_paypal_refund_result(uuid,text,text),public.ndjc_paypal_claim_work(),
  public.ndjc_paypal_claim_expired(),public.ndjc_paypal_claim_notifications() to service_role;
