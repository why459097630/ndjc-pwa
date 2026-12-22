-- Replace only the pending request. The current payment destination stays unchanged.
create function public.ndjc_replace_pending_stripe_request(
  p_store text,p_mode text,p_country text,p_expected text,p_request uuid
) returns jsonb language plpgsql set search_path='' as $$
declare a public.store_payment_accounts; r public.store_stripe_account_requests;
begin
  if p_request is null then raise exception 'Missing request' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-stripe-account:' || p_store,0));
  select * into a from public.store_payment_accounts where store_id=p_store for update;
  if a.stripe_account_id is distinct from p_expected or
    (a.store_id is not null and a.stripe_mode is distinct from p_mode) then
    raise exception 'Current account changed' using errcode='40001'; end if;
  select * into r from public.store_stripe_account_requests where id=p_request and store_id=p_store for update;
  if not found or r.state not in ('creating','pending') or r.stripe_mode is distinct from p_mode
    or r.expected_account_id is distinct from p_expected then
    raise exception 'Account request changed' using errcode='40001'; end if;
  update public.store_stripe_account_requests set state='cancelled',updated_at=now() where id=r.id;
  -- The existing function validates the store and country and inserts the new request.
  -- Any error rolls back the cancellation in the same transaction.
  return public.ndjc_begin_stripe_account(p_store,p_mode,p_country,a.store_id is not null,p_expected);
end $$;
revoke all on function public.ndjc_replace_pending_stripe_request(text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.ndjc_replace_pending_stripe_request(text,text,text,text,uuid) to service_role;
