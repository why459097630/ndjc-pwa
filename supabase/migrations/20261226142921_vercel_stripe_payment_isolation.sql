-- Explicit test stores share the database without sharing payment destinations.
create table public.stripe_payment_test_stores (
  store_id text primary key references public.stores(store_id) on delete cascade
);
alter table public.stripe_payment_test_stores enable row level security;
revoke all on public.stripe_payment_test_stores from public, anon, authenticated, service_role;
grant select on public.stripe_payment_test_stores to service_role;

do $$
begin
  if exists (
    select store_id from (
      select store_id, stripe_mode from public.store_payment_accounts
      union all select store_id, stripe_mode from public.store_stripe_account_requests
      union all select store_id, stripe_mode from public.booking_deposit_payments
    ) x group by store_id having count(distinct stripe_mode)>1
  ) then
    raise exception 'Mixed Stripe modes require review before migration';
  end if;
end $$;
insert into public.stripe_payment_test_stores(store_id)
select distinct store_id from (
  select store_id, stripe_mode from public.store_payment_accounts
  union all select store_id, stripe_mode from public.store_stripe_account_requests
  union all select store_id, stripe_mode from public.booking_deposit_payments
) x where stripe_mode='test';

create function public.ndjc_stripe_store_mode(p_store text) returns text
language sql stable security definer set search_path='' as $$
  select case when exists(select 1 from public.stripe_payment_test_stores where store_id=p_store)
    then 'test' else 'live' end
$$;
revoke all on function public.ndjc_stripe_store_mode(text) from public, anon, authenticated;
grant execute on function public.ndjc_stripe_store_mode(text) to service_role;

create function ndjc_private.guard_stripe_store_mode() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-mode:' || new.store_id,0));
  if tg_op='UPDATE' and (new.store_id is distinct from old.store_id or new.stripe_mode is distinct from old.stripe_mode) then
    raise exception 'Stripe store and mode cannot be changed' using errcode='23514';
  end if;
  if new.stripe_mode is distinct from public.ndjc_stripe_store_mode(new.store_id) then
    raise exception 'Stripe store mode mismatch' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function ndjc_private.guard_stripe_store_mode() from public, anon, authenticated;
create trigger ndjc_guard_account_mode before insert or update of store_id,stripe_mode on public.store_payment_accounts
  for each row execute function ndjc_private.guard_stripe_store_mode();
create trigger ndjc_guard_request_mode before insert or update of store_id,stripe_mode on public.store_stripe_account_requests
  for each row execute function ndjc_private.guard_stripe_store_mode();
create trigger ndjc_guard_payment_mode before insert or update of store_id,stripe_mode on public.booking_deposit_payments
  for each row execute function ndjc_private.guard_stripe_store_mode();

-- Register test stores before creating payment records.
create function ndjc_private.guard_stripe_test_store() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_store text;
begin
  if tg_op='UPDATE' then raise exception 'Test store identity cannot be changed' using errcode='23514'; end if;
  v_store := case when tg_op='DELETE' then old.store_id else new.store_id end;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-mode:' || v_store,0));
  if exists(select 1 from public.store_payment_accounts where store_id=v_store)
    or exists(select 1 from public.store_stripe_account_requests where store_id=v_store)
    or exists(select 1 from public.booking_deposit_payments where store_id=v_store) then
    if tg_op='DELETE' and not exists(select 1 from public.stores where store_id=v_store) then return old; end if;
    raise exception 'Register or remove test stores before payment records exist' using errcode='23514';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function ndjc_private.guard_stripe_test_store() from public, anon, authenticated;
create trigger ndjc_guard_test_store before insert or update or delete on public.stripe_payment_test_stores
  for each row execute function ndjc_private.guard_stripe_test_store();

-- Claim only jobs belonging to the worker's Stripe environment, before leasing.
create function public.ndjc_claim_deposit_refunds_v2(p_mode text)
returns setof public.booking_deposit_payments language sql security definer set search_path='' as $$
  update public.booking_deposit_payments p set refund_lease_until=now()+interval '2 minutes'
  where p.booking_id in (select q.booking_id from public.booking_deposit_payments q
    where p_mode in ('test','live') and q.stripe_mode=p_mode and q.state='refund_pending'
      and coalesce(q.refund_lease_until,'-infinity'::timestamptz)<=now()
    order by q.updated_at for update skip locked limit 25) returning p.*
$$;
create function public.ndjc_claim_expired_deposit_holds_v2(p_mode text)
returns setof public.booking_deposit_payments language sql security definer set search_path='' as $$
  with candidates as (
    select booking_id from public.booking_deposit_payments
    where p_mode in ('test','live') and stripe_mode=p_mode and state='awaiting' and expires_at<=now()
      and stripe_session_id is not null and (cleanup_lease_until is null or cleanup_lease_until<=now())
    order by expires_at for update skip locked limit 25
  )
  update public.booking_deposit_payments p set cleanup_lease_until=now()+interval '2 minutes'
  from candidates c where p.booking_id=c.booking_id returning p.*
$$;
create function public.ndjc_claim_deposit_notifications_v2(p_mode text)
returns table(booking_id uuid,store_id text,client_id text)
language sql security definer set search_path='' as $$
  with claimed as (
    update public.booking_deposit_payments p set notify_lease_until=now()+interval '2 minutes'
    where p.booking_id in (select q.booking_id from public.booking_deposit_payments q
      where p_mode in ('test','live') and q.stripe_mode=p_mode and q.notify_pending
        and coalesce(q.notify_lease_until,'-infinity'::timestamptz)<=now()
      order by q.updated_at for update skip locked limit 25)
    returning p.booking_id,p.store_id
  ) select c.booking_id,c.store_id,b.client_id from claimed c join public.appointment_requests b on b.id=c.booking_id
    where b.status='pending'
$$;
revoke all on function public.ndjc_claim_deposit_refunds_v2(text),
  public.ndjc_claim_expired_deposit_holds_v2(text),public.ndjc_claim_deposit_notifications_v2(text)
  from public, anon, authenticated;
grant execute on function public.ndjc_claim_deposit_refunds_v2(text),
  public.ndjc_claim_expired_deposit_holds_v2(text),public.ndjc_claim_deposit_notifications_v2(text)
  to service_role;
