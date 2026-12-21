-- Preserve existing service amounts and historical payment snapshots.
alter table public.dishes add column booking_deposit_required boolean not null default false;
update public.dishes d set booking_deposit_required=true
from public.booking_deposit_services s where s.dish_id=d.id and s.store_id=d.store_id;

alter table public.dishes add column booking_deposit_amount_set boolean not null default false;
update public.dishes d set booking_deposit_amount_set=true from public.booking_deposit_services s
where s.dish_id=d.id and s.store_id=d.store_id;

create function ndjc_private.derive_item_deposit_amount() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.booking_deposit_amount_set := exists(select 1 from public.booking_deposit_services
    where store_id=new.store_id and dish_id=new.id);
  return new;
end $$;
revoke all on function ndjc_private.derive_item_deposit_amount() from public,anon,authenticated;
create trigger ndjc_derive_item_deposit_amount before insert or update of booking_deposit_amount_set on public.dishes
for each row execute function ndjc_private.derive_item_deposit_amount();

create function ndjc_private.sync_item_deposit_amount() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
    update public.dishes set booking_deposit_amount_set=false where id=old.dish_id and store_id=old.store_id;
    return old;
  end if;
  update public.dishes set booking_deposit_amount_set=true where id=new.dish_id and store_id=new.store_id;
  return new;
end $$;
revoke all on function ndjc_private.sync_item_deposit_amount() from public,anon,authenticated;
create trigger ndjc_sync_item_deposit_amount after insert or update or delete on public.booking_deposit_services
for each row execute function ndjc_private.sync_item_deposit_amount();

create function ndjc_private.guard_item_deposit_preference() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.booking_deposit_required and (tg_op='INSERT' or not old.booking_deposit_required) then
    if not exists (select 1 from public.booking_deposit_settings s
      join public.store_payment_accounts a using(store_id)
      where s.store_id=new.store_id and s.enabled and a.charges_enabled and a.payouts_enabled and a.details_submitted) then
      raise exception 'Enable booking deposits and connect Stripe first' using errcode='22023';
    end if;
  end if;
  return new;
end $$;
revoke all on function ndjc_private.guard_item_deposit_preference() from public,anon,authenticated;
create trigger ndjc_item_deposit_preference before insert or update of booking_deposit_required on public.dishes
for each row execute function ndjc_private.guard_item_deposit_preference();

create or replace function public.ndjc_save_catalog_item(
  p_store_id text,
  p_dish jsonb,
  p_category_name text,
  p_image_urls text[]
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_category_id uuid;
  v_category_name text := btrim(coalesce(p_category_name, ''));
  v_name text := btrim(coalesce(p_dish->>'name', ''));
  v_description text := btrim(coalesce(p_dish->>'description', ''));
  v_price numeric;
  v_discount numeric;
  v_duration integer;
  v_existing public.dishes%rowtype;
  v_exists boolean;
  v_expected bigint;
  v_language text := coalesce(p_dish->>'edit_language', 'default');
  v_name_i18n jsonb;
  v_description_i18n jsonb;
  v_version bigint;
begin
  if auth.uid() is null
    or not coalesce(public.can_manage_store(p_store_id), false)
    or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Store access denied' using errcode = '42501';
  end if;

  if p_dish is null or jsonb_typeof(p_dish) <> 'object'
    or coalesce(p_dish->>'id', '') = ''
    or v_name = '' or v_description = '' or length(v_description) > 200
    or v_category_name = '' then
    raise exception 'Invalid item fields' using errcode = '22023';
  end if;

  v_id := (p_dish->>'id')::uuid;
  v_price := (p_dish->>'price')::numeric;
  v_discount := nullif(p_dish->>'discount_price', '')::numeric;
  v_duration := nullif(p_dish->>'booking_duration_minutes', '')::integer;
  if v_price is null or v_price <= 0 or v_price::text in ('NaN','Infinity','-Infinity')
    or (v_discount is not null and (v_discount <= 0 or v_discount >= v_price or v_discount::text in ('NaN','Infinity','-Infinity')))
    or (v_duration is not null and (v_duration < 1 or v_duration > 1440)) then
    raise exception 'Invalid price or duration' using errcode = '22023';
  end if;
  if p_image_urls is null or cardinality(p_image_urls) not between 1 and 9
    or exists (select 1 from unnest(p_image_urls) as u(url) where url is null or btrim(url) = '')
    or (select count(distinct btrim(url)) from unnest(p_image_urls) as u(url)) <> cardinality(p_image_urls) then
    raise exception 'Invalid item images' using errcode = '22023';
  end if;

  -- Serialize category changes and check the version observed when editing began.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_store_id, 0));
  if not (p_dish ? 'expected_updated_at') or not (p_dish ? 'category_id') then
    raise exception 'Refresh the app before saving this item' using errcode = '40001';
  end if;
  v_expected := nullif(p_dish->>'expected_updated_at', '')::bigint;
  select * into v_existing from public.dishes d where d.id = v_id for update;
  v_exists := found;
  if v_exists and (v_existing.store_id <> p_store_id or v_expected is null
      or coalesce(v_existing.updated_at, 0) <> v_expected) then
    raise exception 'Item changed on another device. Refresh and review.' using errcode = '40001';
  end if;
  if not v_exists and v_expected is not null then
    raise exception 'Item no longer exists. Refresh and review.' using errcode = '40001';
  end if;
  v_category_id := (p_dish->>'category_id')::uuid;
  if v_category_id is null or not exists (
    select 1 from public.categories c where c.store_id = p_store_id and c.id = v_category_id
      and (lower(btrim(c.name)) = lower(v_category_name) or exists (
        select 1 from jsonb_each_text(c.name_i18n) t
        where lower(btrim(t.value)) = lower(v_category_name)
      ))
  ) then
    raise exception 'Category changed. Select a current category.' using errcode = '40001';
  end if;
  v_version := greatest(coalesce((p_dish->>'updated_at')::bigint, 1),
    coalesce(v_existing.updated_at, 0) + 1);
  v_name_i18n := coalesce(v_existing.name_i18n, '{}'::jsonb);
  v_description_i18n := coalesce(v_existing.description_i18n, '{}'::jsonb);
  if not v_exists or coalesce((p_dish->>'name_changed')::boolean, true) then
    v_name_i18n := v_name_i18n || jsonb_build_object('default', v_name);
    if v_language ~ '^[a-z]{2}$' then
      v_name_i18n := v_name_i18n || jsonb_build_object(v_language, v_name);
    end if;
  else
    v_name := v_existing.name;
  end if;
  if not v_exists or coalesce((p_dish->>'description_changed')::boolean, true) then
    v_description_i18n := v_description_i18n || jsonb_build_object('default', v_description);
    if v_language ~ '^[a-z]{2}$' then
      v_description_i18n := v_description_i18n || jsonb_build_object(v_language, v_description);
    end if;
  else
    v_description := coalesce(v_existing.description, '');
  end if;

  insert into public.dishes(
    id, store_id, name, name_i18n, description, description_i18n, category_id,
    price, discount_price, booking_duration_minutes, booking_deposit_required, recommended, sold_out, hidden,
    image_url, image_variants, tags, click_count, updated_at
  ) values (
    v_id, p_store_id, v_name, v_name_i18n,
    v_description, v_description_i18n, v_category_id,
    v_price, v_discount, v_duration, coalesce((p_dish->>'booking_deposit_required')::boolean, coalesce(v_existing.booking_deposit_required,false)), coalesce((p_dish->>'recommended')::boolean, false),
    coalesce((p_dish->>'sold_out')::boolean, false), coalesce((p_dish->>'hidden')::boolean, false),
    btrim(p_image_urls[1]), p_dish->'image_variants', coalesce(p_dish->'tags', '[]'::jsonb),
    0, v_version
  )
  on conflict (id) do update set
    name = excluded.name, name_i18n = excluded.name_i18n,
    description = excluded.description, description_i18n = excluded.description_i18n,
    category_id = excluded.category_id, price = excluded.price, discount_price = excluded.discount_price,
    booking_duration_minutes = excluded.booking_duration_minutes, booking_deposit_required = excluded.booking_deposit_required, recommended = excluded.recommended,
    sold_out = excluded.sold_out, hidden = excluded.hidden, image_url = excluded.image_url,
    image_variants = excluded.image_variants, tags = excluded.tags, updated_at = excluded.updated_at
  where public.dishes.store_id = p_store_id
  returning id into v_id;
  if v_id is null then
    raise exception 'Item does not belong to store' using errcode = '42501';
  end if;

  delete from public.dish_images where store_id = p_store_id and dish_id = v_id;
  insert into public.dish_images(store_id, dish_id, image_url, sort_order)
    select p_store_id, v_id, btrim(url), position::integer
    from unnest(p_image_urls) with ordinality as images(url, position);
  return true;
end;
$$;


revoke all on function public.ndjc_save_catalog_item(text,jsonb,text,text[]) from public,anon;
grant execute on function public.ndjc_save_catalog_item(text,jsonb,text,text[]) to authenticated;

create function public.ndjc_save_deposit_globals(p_store_id text,p_enabled boolean,p_currency text,
  p_notice integer,p_expected_version timestamptz) returns void
language plpgsql set search_path = '' as $$
declare s public.booking_deposit_settings;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('deposit-settings:' || p_store_id,0));
  select * into s from public.booking_deposit_settings where store_id=p_store_id for update;
  if s.updated_at is distinct from p_expected_version then
    raise exception 'Deposit settings changed on another device' using errcode='40001';
  end if;
  if p_enabled is null or p_currency is null or p_currency not in ('usd','eur','gbp','jpy','cad','aud')
    or p_notice is null or p_notice not between 0 and 168 then
    raise exception 'Invalid deposit settings' using errcode='22023';
  end if;
  if p_enabled and not exists(select 1 from public.store_payment_accounts where store_id=p_store_id
    and charges_enabled and payouts_enabled and details_submitted) then
    raise exception 'Stripe account is not ready' using errcode='22023';
  end if;
  if s.currency is distinct from p_currency and s.store_id is not null and exists
    (select 1 from public.booking_deposit_services where store_id=p_store_id) then
    raise exception 'Remove existing deposit amounts before changing currency' using errcode='22023';
  end if;
  insert into public.booking_deposit_settings(store_id,enabled,currency,cancel_notice_hours)
    values(p_store_id,p_enabled,p_currency,p_notice)
    on conflict(store_id) do update set enabled=excluded.enabled,currency=excluded.currency,
      cancel_notice_hours=excluded.cancel_notice_hours,updated_at=now();
end $$;
revoke all on function public.ndjc_save_deposit_globals(text,boolean,text,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.ndjc_save_deposit_globals(text,boolean,text,integer,timestamptz) to service_role;

create function public.ndjc_save_deposit_amount(p_store_id text,p_dish_id uuid,p_amount integer,
  p_expected_version timestamptz) returns void language plpgsql set search_path = '' as $$
declare s public.booking_deposit_settings;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('deposit-settings:' || p_store_id,0));
  select * into s from public.booking_deposit_settings where store_id=p_store_id for update;
  if s.updated_at is distinct from p_expected_version or s.store_id is null then
    raise exception 'Deposit settings changed on another device' using errcode='40001';
  end if;
  if (p_amount is not null and p_amount not between 1 and 99999999) or not exists
    (select 1 from public.dishes where store_id=p_store_id and id=p_dish_id and booking_deposit_required) then
    raise exception 'Invalid deposit amount or item' using errcode='22023';
  end if;
  if p_amount is null then
    delete from public.booking_deposit_services where store_id=p_store_id and dish_id=p_dish_id;
  else
    insert into public.booking_deposit_services(store_id,dish_id,amount_minor) values(p_store_id,p_dish_id,p_amount)
      on conflict(store_id,dish_id) do update set amount_minor=excluded.amount_minor;
  end if;
  update public.booking_deposit_settings set updated_at=now() where store_id=p_store_id;
end $$;
revoke all on function public.ndjc_save_deposit_amount(text,uuid,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.ndjc_save_deposit_amount(text,uuid,integer,timestamptz) to service_role;

create function public.ndjc_deposit_items(p_store_id text,p_search text,p_offset integer,p_limit integer)
returns table(id uuid,name text,amount_minor integer) language sql stable set search_path = '' as $$
  select d.id,d.name,s.amount_minor from public.dishes d
  left join public.booking_deposit_services s on s.store_id=d.store_id and s.dish_id=d.id
  where d.store_id=p_store_id and d.booking_deposit_required
    and (coalesce(p_search,'')='' or strpos(lower(d.name),lower(p_search))>0)
  order by d.name,d.id offset greatest(p_offset,0) limit least(greatest(p_limit,1),101)
$$;
revoke all on function public.ndjc_deposit_items(text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.ndjc_deposit_items(text,text,integer,integer) to service_role;

create or replace function public.ndjc_booking_deposit_quote(p_store_id text,p_dish_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not coalesce(public.can_read_public_store(p_store_id),false) then
    raise exception 'Store unavailable' using errcode='42501';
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

