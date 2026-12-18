-- Booking deposits are isolated from ordinary booking and platform subscriptions.
create table public.store_payment_accounts (
  store_id text primary key references public.stores(store_id) on delete cascade,
  stripe_account_id text not null unique,
  stripe_mode text not null check (stripe_mode in ('test','live')),
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.booking_deposit_settings (
  store_id text primary key references public.stores(store_id) on delete cascade,
  enabled boolean not null default false,
  currency text not null default 'usd' check (currency in ('usd','eur','gbp','jpy','cad','aud')),
  cancel_notice_hours integer not null default 24 check (cancel_notice_hours between 0 and 168),
  updated_at timestamptz not null default now()
);
create table public.booking_deposit_services (
  store_id text not null references public.stores(store_id) on delete cascade,
  dish_id uuid not null references public.dishes(id) on delete cascade,
  amount_minor integer not null check (amount_minor between 1 and 99999999),
  primary key (store_id, dish_id)
);
create table public.booking_deposit_payments (
  booking_id uuid primary key references public.appointment_requests(id) on delete cascade,
  store_id text not null references public.stores(store_id) on delete cascade,
  stripe_account_id text not null,
  stripe_mode text not null check (stripe_mode in ('test','live')),
  amount_minor integer not null check (amount_minor > 0),
  currency text not null check (currency in ('usd','eur','gbp','jpy','cad','aud')),
  cancel_notice_hours integer not null check (cancel_notice_hours between 0 and 168),
  state text not null check (state in ('awaiting','paid','expired','refund_pending','refunded','retained','refund_failed')),
  expires_at timestamptz not null,
  stripe_session_id text unique,
  stripe_payment_intent_id text unique,
  stripe_refund_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index booking_deposit_payments_store_idx on public.booking_deposit_payments(store_id, created_at desc);
create index booking_deposit_payments_work_idx on public.booking_deposit_payments(state, expires_at)
  where state in ('awaiting','refund_pending','refund_failed');
alter table public.store_payment_accounts enable row level security;
alter table public.booking_deposit_settings enable row level security;
alter table public.booking_deposit_services enable row level security;
alter table public.booking_deposit_payments enable row level security;
revoke all on public.store_payment_accounts, public.booking_deposit_settings,
  public.booking_deposit_services, public.booking_deposit_payments from public, anon, authenticated;
grant all on public.store_payment_accounts, public.booking_deposit_settings,
  public.booking_deposit_services, public.booking_deposit_payments to service_role;

-- Called only by the authenticated Edge endpoint after checking store ownership.
create function public.ndjc_save_deposit_settings(p_store_id text, p_enabled boolean, p_currency text,
  p_notice integer, p_services jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('deposit-settings:' || p_store_id, 0));
  if p_enabled is null or p_currency not in ('usd','eur','gbp','jpy','cad','aud')
     or p_notice is null or p_notice not between 0 and 168
     or p_services is null or jsonb_typeof(p_services) <> 'array' or jsonb_array_length(p_services) > 500 then
    raise exception 'Invalid deposit settings' using errcode = '22023';
  end if;
  if p_enabled and not exists (select 1 from public.store_payment_accounts
      where store_id=p_store_id and charges_enabled and payouts_enabled and details_submitted) then
    raise exception 'Stripe account is not ready' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_services) as x(dish_id uuid, amount_minor integer)
      left join public.dishes d on d.id=x.dish_id and d.store_id=p_store_id
      where d.id is null or x.amount_minor is null or x.amount_minor not between 1 and 99999999)
     or (select count(*) <> count(distinct dish_id) from jsonb_to_recordset(p_services) as x(dish_id uuid, amount_minor integer)) then
    raise exception 'Invalid deposit service' using errcode = '22023';
  end if;
  insert into public.booking_deposit_settings(store_id,enabled,currency,cancel_notice_hours)
    values(p_store_id,p_enabled,p_currency,p_notice)
    on conflict(store_id) do update set enabled=excluded.enabled,currency=excluded.currency,
      cancel_notice_hours=excluded.cancel_notice_hours,updated_at=now();
  delete from public.booking_deposit_services where store_id=p_store_id;
  insert into public.booking_deposit_services(store_id,dish_id,amount_minor)
    select p_store_id,x.dish_id,x.amount_minor from jsonb_to_recordset(p_services) as x(dish_id uuid, amount_minor integer);
end $$;
revoke all on function public.ndjc_save_deposit_settings(text,boolean,text,integer,jsonb) from public, anon, authenticated;
grant execute on function public.ndjc_save_deposit_settings(text,boolean,text,integer,jsonb) to service_role;

-- Public quote contains no account identifiers or customer data.
create function public.ndjc_booking_deposit_quote(p_store_id text, p_dish_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not coalesce(public.can_read_public_store(p_store_id),false) then
    raise exception 'Store unavailable' using errcode = '42501';
  end if;
  select jsonb_build_object('required',true,'amount_minor',s.amount_minor,'currency',c.currency,
    'cancel_notice_hours',c.cancel_notice_hours,'available',
    coalesce(a.charges_enabled and a.payouts_enabled and a.details_submitted,false))
    into v from public.booking_deposit_services s
    join public.booking_deposit_settings c on c.store_id=s.store_id and c.enabled
    join public.dishes d on d.id=s.dish_id and d.store_id=s.store_id
    left join public.store_payment_accounts a on a.store_id=s.store_id
    where s.store_id=p_store_id and s.dish_id=p_dish_id;
  return coalesce(v,jsonb_build_object('required',false));
end $$;
revoke all on function public.ndjc_booking_deposit_quote(text,uuid) from public;
grant execute on function public.ndjc_booking_deposit_quote(text,uuid) to anon, authenticated, service_role;
