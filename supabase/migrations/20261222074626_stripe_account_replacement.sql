-- Keep the existing store_payment_accounts row as the sole payment destination.
create table public.store_stripe_account_requests (
  id uuid primary key default gen_random_uuid(),
  store_id text not null references public.stores(store_id) on delete cascade,
  stripe_mode text not null check (stripe_mode in ('test','live')),
  country text check (country ~ '^[A-Z]{2}$'),
  stripe_account_id text unique,
  expected_account_id text,
  state text not null check (state in ('creating','pending','active','retired','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.store_stripe_account_requests enable row level security;
revoke all on public.store_stripe_account_requests from public, anon, authenticated;
grant all on public.store_stripe_account_requests to service_role;
create unique index ndjc_one_pending_stripe_request on public.store_stripe_account_requests(store_id)
  where state in ('creating','pending');
create unique index ndjc_one_active_stripe_request on public.store_stripe_account_requests(store_id)
  where state='active';
insert into public.store_stripe_account_requests(store_id,stripe_mode,stripe_account_id,state)
  select store_id,stripe_mode,stripe_account_id,'active' from public.store_payment_accounts;

-- Serialize account changes with each other. Payment reservations lock the current row.
create function public.ndjc_begin_stripe_account(p_store text,p_mode text,p_country text,
  p_replace boolean,p_expected text) returns jsonb language plpgsql set search_path='' as $$
declare a public.store_payment_accounts; r public.store_stripe_account_requests;
begin
  if p_mode not in ('test','live') or p_mode is null or p_country is null or p_country !~ '^[A-Z]{2}$'
    or p_replace is null then raise exception 'Invalid account request' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-account:' || p_store,0));
  if not exists(select 1 from public.stores where store_id=p_store and service_status<>'deleted') then
    raise exception 'Store unavailable' using errcode='42501'; end if;
  select * into a from public.store_payment_accounts where store_id=p_store for update;
  if a.stripe_account_id is distinct from p_expected or
    (a.store_id is not null and a.stripe_mode<>p_mode) or p_replace <> (a.store_id is not null) then
    raise exception 'Current account changed' using errcode='40001'; end if;
  select * into r from public.store_stripe_account_requests where store_id=p_store and state in ('creating','pending') for update;
  if found then
    if r.stripe_mode<>p_mode or r.country<>p_country or r.expected_account_id is distinct from p_expected then
      raise exception 'An account request is already pending' using errcode='40001'; end if;
    return to_jsonb(r);
  end if;
  insert into public.store_stripe_account_requests(store_id,stripe_mode,country,expected_account_id,state)
    values(p_store,p_mode,p_country,p_expected,'creating') returning * into r;
  return to_jsonb(r);
end $$;

create function public.ndjc_attach_stripe_account(p_store text,p_request uuid,p_account text,
  p_charges boolean,p_payouts boolean,p_details boolean) returns jsonb
language plpgsql set search_path='' as $$
declare r public.store_stripe_account_requests; a public.store_payment_accounts;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-account:' || p_store,0));
  select * into r from public.store_stripe_account_requests where id=p_request and store_id=p_store for update;
  if not found or p_account is null or p_account !~ '^acct_[A-Za-z0-9]+$' then
    raise exception 'Invalid request' using errcode='22023'; end if;
  if r.stripe_account_id is not null then
    if r.stripe_account_id<>p_account then raise exception 'Account changed' using errcode='40001'; end if;
    return to_jsonb(r);
  end if;
  if r.state<>'creating' then raise exception 'Request closed' using errcode='40001'; end if;
  select * into a from public.store_payment_accounts where store_id=p_store for update;
  if a.stripe_account_id is distinct from r.expected_account_id then
    raise exception 'Current account changed' using errcode='40001'; end if;
  if r.expected_account_id is null then
    insert into public.store_payment_accounts(store_id,stripe_account_id,stripe_mode,charges_enabled,payouts_enabled,details_submitted)
      values(p_store,p_account,r.stripe_mode,p_charges,p_payouts,p_details);
  end if;
  update public.store_stripe_account_requests set stripe_account_id=p_account,
    state=case when r.expected_account_id is null then 'active' else 'pending' end,updated_at=now()
    where id=r.id returning * into r;
  return to_jsonb(r);
end $$;

create function public.ndjc_finish_stripe_account(p_store text,p_request uuid,p_expected text,
  p_mode text,p_activate boolean) returns void language plpgsql set search_path='' as $$
declare r public.store_stripe_account_requests; a public.store_payment_accounts;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-account:' || p_store,0));
  select * into a from public.store_payment_accounts where store_id=p_store for update;
  select * into r from public.store_stripe_account_requests where id=p_request and store_id=p_store for update;
  if not found or r.state<>'pending' or r.stripe_account_id is null or r.stripe_mode<>p_mode
    or a.stripe_account_id is distinct from p_expected or r.expected_account_id is distinct from p_expected
    or a.stripe_mode is distinct from p_mode then
    raise exception 'Account request changed' using errcode='40001'; end if;
  if p_activate then
    -- Caller must verify the new Stripe account immediately before this RPC.
    update public.store_stripe_account_requests set state='retired',updated_at=now()
      where store_id=p_store and state='active' and stripe_account_id=a.stripe_account_id;
    if not found then raise exception 'Current account record missing' using errcode='40001'; end if;
    update public.store_payment_accounts set stripe_account_id=r.stripe_account_id,
      charges_enabled=true,payouts_enabled=true,details_submitted=true,updated_at=now() where store_id=p_store;
    update public.store_stripe_account_requests set state='active',updated_at=now() where id=r.id;
  else
    update public.store_stripe_account_requests set state='cancelled',updated_at=now() where id=r.id;
  end if;
end $$;

-- Store cleanup is a soft delete. Remove the new records with the existing cleanup.
create function ndjc_private.cleanup_stripe_account_requests() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.service_status='deleted' and old.service_status is distinct from new.service_status then
    delete from public.store_stripe_account_requests where store_id=new.store_id;
  end if;
  return new;
end $$;
revoke all on function ndjc_private.cleanup_stripe_account_requests() from public,anon,authenticated;
create trigger ndjc_cleanup_stripe_account_requests after update of service_status on public.stores
  for each row execute function ndjc_private.cleanup_stripe_account_requests();

revoke all on function public.ndjc_begin_stripe_account(text,text,text,boolean,text),
  public.ndjc_attach_stripe_account(text,uuid,text,boolean,boolean,boolean),
  public.ndjc_finish_stripe_account(text,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.ndjc_begin_stripe_account(text,text,text,boolean,text),
  public.ndjc_attach_stripe_account(text,uuid,text,boolean,boolean,boolean),
  public.ndjc_finish_stripe_account(text,uuid,text,text,boolean) to service_role;
