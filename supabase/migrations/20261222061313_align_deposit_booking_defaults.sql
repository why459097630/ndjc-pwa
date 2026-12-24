-- Missing appointment settings use the existing booking default: enabled.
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
  if p_enabled and (exists(select 1 from public.appointment_settings where store_id=p_store_id and enabled is false)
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
    if s.store_id is null or not s.enabled or exists(select 1 from public.appointment_settings where store_id=p_store_id and enabled is false) or not exists(select 1 from public.store_payment_accounts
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

create function ndjc_private.validate_deposit_default() returns trigger language plpgsql
security definer set search_path = '' as $$
begin
  if new.enabled and exists (
    select 1 from public.dishes d where d.store_id=new.store_id and d.booking_deposit_required
      and d.booking_deposit_mode='default' and ndjc_private.deposit_minor(
        coalesce(d.discount_price,d.price),new.currency,new.default_mode,new.default_value) is null
  ) then
    raise exception 'Default deposit exceeds a service price; set a custom rule for that service first' using errcode='22023';
  end if;
  return new;
end $$;
revoke all on function ndjc_private.validate_deposit_default() from public,anon,authenticated;
create trigger ndjc_validate_deposit_default before insert or update on public.booking_deposit_settings
for each row execute function ndjc_private.validate_deposit_default();
