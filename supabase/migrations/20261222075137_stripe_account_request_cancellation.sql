-- A failed or abandoned creation can be cancelled. A late Stripe response is retained
-- as a cancelled record, never promoted to the current account.
create or replace function public.ndjc_attach_stripe_account(p_store text,p_request uuid,p_account text,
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
  if r.state='cancelled' then
    update public.store_stripe_account_requests set stripe_account_id=p_account,updated_at=now()
      where id=r.id returning * into r;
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

create function public.ndjc_cancel_stripe_account(p_store text,p_request uuid,p_expected text,p_mode text)
returns void language plpgsql set search_path='' as $$
declare r public.store_stripe_account_requests; a public.store_payment_accounts;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-account:' || p_store,0));
  select * into a from public.store_payment_accounts where store_id=p_store for update;
  select * into r from public.store_stripe_account_requests where id=p_request and store_id=p_store for update;
  if not found or r.state not in ('creating','pending') or r.stripe_mode<>p_mode
    or a.stripe_account_id is distinct from p_expected or r.expected_account_id is distinct from p_expected then
    raise exception 'Account request changed' using errcode='40001'; end if;
  update public.store_stripe_account_requests set state='cancelled',updated_at=now() where id=r.id;
end $$;
revoke all on function public.ndjc_cancel_stripe_account(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.ndjc_cancel_stripe_account(text,uuid,text,text) to service_role;
