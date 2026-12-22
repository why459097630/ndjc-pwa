-- Preserve existing fixed rules and all historical payment snapshots.
alter table public.booking_deposit_settings
  add column default_mode text not null default 'fixed' check (default_mode in ('fixed','percent')),
  add column default_value integer not null default 2000 check (default_value between 1 and 99999999),
  add constraint deposit_default_percent check (default_mode <> 'percent' or default_value <= 100);
update public.booking_deposit_settings set default_value=20 where currency='jpy';

alter table public.dishes
  add column booking_deposit_mode text not null default 'default' check (booking_deposit_mode in ('default','fixed','percent')),
  add column booking_deposit_value integer,
  add constraint dish_deposit_value check (
    (booking_deposit_mode='default' and booking_deposit_value is null) or
    (booking_deposit_mode='fixed' and booking_deposit_value is not null and booking_deposit_value between 1 and 99999999) or
    (booking_deposit_mode='percent' and booking_deposit_value is not null and booking_deposit_value between 1 and 100)
  );
update public.dishes d set booking_deposit_mode='fixed',booking_deposit_value=s.amount_minor
  from public.booking_deposit_services s where s.store_id=d.store_id and s.dish_id=d.id;
drop trigger ndjc_derive_item_deposit_amount on public.dishes;
drop trigger ndjc_sync_item_deposit_amount on public.booking_deposit_services;
update public.dishes set booking_deposit_amount_set=true where booking_deposit_required;

create function ndjc_private.mark_item_deposit() returns trigger language plpgsql
set search_path = '' as $$ begin
  new.booking_deposit_amount_set := coalesce(new.booking_deposit_required,false);
  return new;
end $$;
revoke all on function ndjc_private.mark_item_deposit() from public,anon,authenticated;
create trigger ndjc_mark_item_deposit before insert or update of booking_deposit_required on public.dishes
for each row execute function ndjc_private.mark_item_deposit();

create function ndjc_private.deposit_minor(p_price numeric,p_currency text,p_mode text,p_value integer)
returns integer language plpgsql immutable set search_path = '' as $$
declare scale integer := case when p_currency='jpy' then 1 else 100 end;
  price_minor numeric; result numeric;
begin
  if p_price is null or p_price::text in ('NaN','Infinity','-Infinity') or p_price <= 0
    or p_currency not in ('usd','eur','gbp','jpy','cad','aud') or p_value is null then return null; end if;
  price_minor := round(p_price * scale);
  if p_mode='fixed' and p_value between 1 and 99999999 then result := p_value;
  elsif p_mode='percent' and p_value between 1 and 100 then result := round(price_minor * p_value / 100);
  else return null; end if;
  if result < 1 or result > price_minor or result > 99999999 then return null; end if;
  return result::integer;
end $$;
revoke all on function ndjc_private.deposit_minor(numeric,text,text,integer) from public,anon,authenticated;

create function public.ndjc_save_deposit_rules(p_store_id text,p_enabled boolean,p_currency text,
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
    or not exists(select 1 from public.store_payment_accounts where store_id=p_store_id
      and charges_enabled and payouts_enabled and details_submitted)) then
    raise exception 'Enable booking and connect Stripe first' using errcode='22023';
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
revoke all on function public.ndjc_save_deposit_rules(text,boolean,text,integer,text,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.ndjc_save_deposit_rules(text,boolean,text,integer,text,integer,timestamptz) to service_role;

create function public.ndjc_save_catalog_item_with_deposit(p_store_id text,p_dish jsonb,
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
    if s.store_id is null or not s.enabled or not exists(select 1 from public.appointment_settings
      where store_id=p_store_id and enabled) or not exists(select 1 from public.store_payment_accounts
      where store_id=p_store_id and charges_enabled and payouts_enabled and details_submitted) then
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
revoke all on function public.ndjc_save_catalog_item_with_deposit(text,jsonb,text,text[]) from public,anon;
grant execute on function public.ndjc_save_catalog_item_with_deposit(text,jsonb,text,text[]) to authenticated;

create function ndjc_private.current_deposit(p_store text,p_dish uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('required',true,'amount_minor',x.amount,'currency',s.currency,
    'cancel_notice_hours',s.cancel_notice_hours,'available',x.amount is not null and
    coalesce(a.charges_enabled and a.payouts_enabled and a.details_submitted,false))
  from public.dishes d join public.booking_deposit_settings s on s.store_id=d.store_id and s.enabled
  left join public.store_payment_accounts a on a.store_id=d.store_id
  cross join lateral (select ndjc_private.deposit_minor(coalesce(d.discount_price,d.price),s.currency,
    case when d.booking_deposit_mode='default' then s.default_mode else d.booking_deposit_mode end,
    case when d.booking_deposit_mode='default' then s.default_value else d.booking_deposit_value end) amount) x
  where d.store_id=p_store and d.id=p_dish and d.booking_deposit_required
$$;
revoke all on function ndjc_private.current_deposit(text,uuid) from public,anon,authenticated;
grant usage on schema ndjc_private to service_role;
grant execute on function ndjc_private.current_deposit(text,uuid) to service_role;

create or replace function public.ndjc_booking_deposit_quote(p_store_id text,p_dish_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.can_read_public_store(p_store_id),false) or not exists
    (select 1 from public.dishes where store_id=p_store_id and id=p_dish_id and not coalesce(hidden,false)) then
    raise exception 'Item unavailable' using errcode='42501';
  end if;
  return coalesce(ndjc_private.current_deposit(p_store_id,p_dish_id),jsonb_build_object('required',false));
end $$;

create or replace function public.ndjc_deposit_reserve(p_request_id uuid,p_payload jsonb,p_mode text)
returns jsonb language plpgsql set search_path = '' as $$
declare v_store text := p_payload->>'store_id'; v_dish uuid := nullif(p_payload->>'source_dish_id','')::uuid;
  q jsonb; v_amount integer; v_currency text; v_notice integer; v_account public.store_payment_accounts;
  v_booking public.appointment_requests; v_payment public.booking_deposit_payments;
begin
  if p_mode is null or p_mode not in ('test','live') or not coalesce(public.can_chat_public_store(v_store,p_payload->>'client_id'),false)
    or not coalesce(public.can_write_store(v_store),false) then
    raise exception 'Booking access denied' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || v_store,0));
  perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('deposit-settings:' || v_store,0));
  perform 1 from public.dishes where store_id=v_store and id=v_dish for share;
  q := ndjc_private.current_deposit(v_store,v_dish);
  v_amount := (q->>'amount_minor')::integer; v_currency := q->>'currency'; v_notice := (q->>'cancel_notice_hours')::integer;
  select * into v_account from public.store_payment_accounts where store_id=v_store for share;
  if v_amount is null or not coalesce((q->>'available')::boolean,false) or v_account.stripe_mode is distinct from p_mode then
    raise exception 'Deposit is unavailable' using errcode='22023';
  end if;
  if (p_payload->>'deposit_expected_minor') is distinct from v_amount::text or
    (p_payload->>'deposit_expected_currency') is distinct from v_currency then
    raise exception 'Deposit quote has changed' using errcode='22023';
  end if;
  select * into v_payment from public.booking_deposit_payments where booking_id=p_request_id;
  if not found and exists(select 1 from public.appointment_requests where id=p_request_id) then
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

-- Older deployed clients can still save fixed amounts during rollout.
create or replace function public.ndjc_save_deposit_globals(p_store_id text,p_enabled boolean,p_currency text,
  p_notice integer,p_expected_version timestamptz) returns void language plpgsql set search_path = '' as $$
declare s public.booking_deposit_settings;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('deposit-settings:' || p_store_id,0));
  select * into s from public.booking_deposit_settings where store_id=p_store_id for update;
  perform public.ndjc_save_deposit_rules(p_store_id,p_enabled,p_currency,p_notice,
    coalesce(s.default_mode,'fixed'),coalesce(s.default_value,case when p_currency='jpy' then 20 else 2000 end),p_expected_version);
end $$;
create or replace function public.ndjc_save_deposit_amount(p_store_id text,p_dish_id uuid,p_amount integer,
  p_expected_version timestamptz) returns void language plpgsql set search_path = '' as $$
declare s public.booking_deposit_settings;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('deposit-settings:' || p_store_id,0));
  select * into s from public.booking_deposit_settings where store_id=p_store_id for update;
  if s.store_id is null or s.updated_at is distinct from p_expected_version then
    raise exception 'Deposit settings changed on another device' using errcode='40001';
  end if;
  if p_amount is not null and p_amount not between 1 and 99999999 then
    raise exception 'Invalid deposit amount' using errcode='22023';
  end if;
  update public.dishes set booking_deposit_mode=case when p_amount is null then 'default' else 'fixed' end,
    booking_deposit_value=p_amount
    where store_id=p_store_id and id=p_dish_id and (p_amount is null or booking_deposit_required);
  if not found then raise exception 'Invalid item' using errcode='22023'; end if;
  update public.booking_deposit_settings set updated_at=now() where store_id=p_store_id;
end $$;
