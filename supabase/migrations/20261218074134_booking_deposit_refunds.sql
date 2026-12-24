-- Refunds and payment notifications are processed independently of ordinary bookings.
alter table public.booking_deposit_payments
  drop constraint booking_deposit_payments_state_check,
  add constraint booking_deposit_payments_state_check check
    (state in ('awaiting','paid','expired','refund_pending','refunded','retained','refund_failed','partially_refunded')),
  add column refunded_minor integer not null default 0 check (refunded_minor >= 0 and refunded_minor <= amount_minor),
  add column refund_attempts integer not null default 0,
  add column refund_generation integer not null default 0,
  add column refund_lease_until timestamptz,
  add column notify_pending boolean not null default false,
  add column notify_lease_until timestamptz;

create function ndjc_private.booking_deposit_transition() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.booking_deposit_payments; starts_at timestamptz;
begin
  if new.status is not distinct from old.status then return new; end if;
  update public.booking_deposit_payments set notify_pending=false,notify_lease_until=null where booking_id=new.id;
  select * into p from public.booking_deposit_payments where booking_id=new.id for update;
  if not found then return new; end if;
  if new.status='cancelled' then
    if p.state in ('paid','retained','partially_refunded') and p.refunded_minor < p.amount_minor then
      starts_at := coalesce(old.booking_start_local, (old.preferred_date::text || ' ' || old.preferred_time::text)::timestamp)
        at time zone coalesce(nullif(old.booking_time_zone,''),'UTC');
      if new.cancelled_by is distinct from 'customer' or
        (starts_at is not null and now() <= starts_at - make_interval(hours => p.cancel_notice_hours)) then
        update public.booking_deposit_payments set state='refund_pending',refund_lease_until=null,updated_at=now()
          where booking_id=new.id;
      else
        update public.booking_deposit_payments set state='retained',updated_at=now() where booking_id=new.id;
      end if;
    elsif p.state='awaiting' then
      update public.booking_deposit_payments set state='expired',updated_at=now() where booking_id=new.id;
    end if;
  elsif new.status='no_show' and p.state='paid' then
    update public.booking_deposit_payments set state='retained',updated_at=now() where booking_id=new.id;
  end if;
  return new;
end $$;
revoke all on function ndjc_private.booking_deposit_transition() from public;
create trigger ndjc_booking_deposit_transition after update of status on public.appointment_requests
  for each row execute function ndjc_private.booking_deposit_transition();

create function ndjc_private.booking_deposit_notify() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.state='paid' and old.state is distinct from new.state then new.notify_pending := true; end if;
  return new;
end $$;
revoke all on function ndjc_private.booking_deposit_notify() from public;
create trigger ndjc_booking_deposit_notify before update of state on public.booking_deposit_payments
  for each row execute function ndjc_private.booking_deposit_notify();

create function public.ndjc_booking_deposit_summary(p_store_id text,p_ids uuid[])
returns table(booking_id uuid,state text,amount_minor integer,currency text,refunded_minor integer)
language sql stable security definer set search_path = '' as $$
  select p.booking_id,p.state,p.amount_minor,p.currency,p.refunded_minor
  from public.booking_deposit_payments p join public.appointment_requests b on b.id=p.booking_id
  where p.store_id=p_store_id and cardinality(p_ids)<=200 and p.booking_id=any(p_ids)
    and (public.can_manage_store(p_store_id) or public.can_chat_public_store(p_store_id,b.client_id))
$$;
revoke all on function public.ndjc_booking_deposit_summary(text,uuid[]) from public;
grant execute on function public.ndjc_booking_deposit_summary(text,uuid[]) to anon,authenticated,service_role;

create function public.ndjc_claim_deposit_refunds() returns setof public.booking_deposit_payments
language sql security definer set search_path = '' as $$
  update public.booking_deposit_payments p set refund_lease_until=now()+interval '2 minutes'
  where p.booking_id in (select q.booking_id from public.booking_deposit_payments q
    where q.state='refund_pending' and coalesce(q.refund_lease_until,'-infinity'::timestamptz)<=now()
    order by q.updated_at for update skip locked limit 25)
  returning p.*
$$;
create function public.ndjc_deposit_refund_result(p_id uuid,p_refund text,p_result text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.booking_deposit_payments;
begin
  select * into p from public.booking_deposit_payments where booking_id=p_id for update;
  if not found or p.state <> 'refund_pending' then return; end if;
  if p.stripe_refund_id is not null and p_refund is distinct from p.stripe_refund_id then return; end if;
  if p_result='succeeded' and nullif(p_refund,'') is not null then
    update public.booking_deposit_payments set state='refunded',refunded_minor=amount_minor,
      stripe_refund_id=p_refund,refund_lease_until=null,updated_at=now() where booking_id=p_id;
  elsif p_result='pending' and nullif(p_refund,'') is not null then
    update public.booking_deposit_payments set stripe_refund_id=p_refund,refund_lease_until=now()+interval '1 hour',
      updated_at=now() where booking_id=p_id;
  elsif p_result in ('failed','transport_error') then
    update public.booking_deposit_payments set
      state=case when refund_attempts>=9 then 'refund_failed' else 'refund_pending' end,
      refund_attempts=refund_attempts+1,
      refund_generation=refund_generation+case when p_result='failed' then 1 else 0 end,
      stripe_refund_id=case when p_result='failed' then null else stripe_refund_id end,
      refund_lease_until=now()+interval '5 minutes',updated_at=now() where booking_id=p_id;
  end if;
end $$;
create function public.ndjc_deposit_sync_refund(p_account text,p_intent text,p_amount integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_deposit_payments set refunded_minor=greatest(refunded_minor,p_amount),
    state=case when p_amount=amount_minor then 'refunded'
      when state='refund_pending' then state else 'partially_refunded' end,
    updated_at=now()
  where stripe_account_id=p_account and stripe_payment_intent_id=p_intent
    and p_amount between 1 and amount_minor and state in ('paid','retained','refund_pending','refund_failed','partially_refunded','refunded')
    and p_amount>=refunded_minor;
end $$;
create function public.ndjc_retry_deposit_refund(p_store text,p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_deposit_payments set state='refund_pending',refund_attempts=0,
    refund_lease_until=null,updated_at=now()
    where store_id=p_store and booking_id=p_id and state='refund_failed';
  return found;
end $$;
create function public.ndjc_claim_deposit_notifications()
returns table(booking_id uuid,store_id text,client_id text)
language sql security definer set search_path = '' as $$
  with claimed as (
    update public.booking_deposit_payments p set notify_lease_until=now()+interval '2 minutes'
    where p.booking_id in (select q.booking_id from public.booking_deposit_payments q
      where q.notify_pending and coalesce(q.notify_lease_until,'-infinity'::timestamptz)<=now()
      order by q.updated_at for update skip locked limit 25)
    returning p.booking_id,p.store_id
  ) select c.booking_id,c.store_id,b.client_id from claimed c join public.appointment_requests b on b.id=c.booking_id
    where b.status='pending'
$$;
create function public.ndjc_finish_deposit_notification(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.booking_deposit_payments set notify_pending=false,notify_lease_until=null where booking_id=p_id
$$;
revoke all on function public.ndjc_claim_deposit_refunds(),public.ndjc_deposit_refund_result(uuid,text,text),
  public.ndjc_deposit_sync_refund(text,text,integer),public.ndjc_retry_deposit_refund(text,uuid),
  public.ndjc_claim_deposit_notifications(),public.ndjc_finish_deposit_notification(uuid) from public,anon,authenticated;
grant execute on function public.ndjc_claim_deposit_refunds(),public.ndjc_deposit_refund_result(uuid,text,text),
  public.ndjc_deposit_sync_refund(text,text,integer),public.ndjc_retry_deposit_refund(text,uuid),
  public.ndjc_claim_deposit_notifications(),public.ndjc_finish_deposit_notification(uuid) to service_role;

-- The scheduler authenticates with a generated Vault secret. No secret is stored in Git.
select vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text,
  'ndjc_booking_payments_worker_token') where not exists
    (select 1 from vault.decrypted_secrets where name='ndjc_booking_payments_worker_token');
select vault.create_secret('https://zcqsbepgztabcoykufoc.supabase.co/functions/v1/booking_payments/worker',
  'ndjc_booking_payments_worker_url') where not exists
    (select 1 from vault.decrypted_secrets where name='ndjc_booking_payments_worker_url');
create function public.ndjc_verify_deposit_worker(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_token=(select decrypted_secret from vault.decrypted_secrets
    where name='ndjc_booking_payments_worker_token' limit 1),false)
$$;
revoke all on function public.ndjc_verify_deposit_worker(text) from public,anon,authenticated;
grant execute on function public.ndjc_verify_deposit_worker(text) to service_role;
select cron.schedule('ndjc-booking-payment-worker','* * * * *',
  $job$select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='ndjc_booking_payments_worker_url' limit 1),
    headers := jsonb_build_object('Content-Type','application/json','x-ndjc-worker-token',
      (select decrypted_secret from vault.decrypted_secrets where name='ndjc_booking_payments_worker_token' limit 1)),
    body := '{}'::jsonb)$job$);

-- Repeated payment events must preserve externally partially refunded payments.
create or replace function public.ndjc_deposit_apply_payment(p_booking_id uuid,p_account text,p_session text,
  p_intent text,p_amount integer,p_currency text) returns text
language plpgsql set search_path = '' as $$
declare p public.booking_deposit_payments; b public.appointment_requests;
begin
  select * into p from public.booking_deposit_payments where booking_id=p_booking_id;
  if not found then raise exception 'Unknown deposit' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc-booking-store:' || p.store_id,0));
  select * into p from public.booking_deposit_payments where booking_id=p_booking_id for update;
  select * into b from public.appointment_requests where id=p_booking_id for update;
  if p.stripe_account_id <> p_account or p.amount_minor <> p_amount or p.currency <> p_currency or
     (p.stripe_session_id is not null and p.stripe_session_id <> p_session) or
     (p.stripe_payment_intent_id is not null and p.stripe_payment_intent_id <> p_intent) or
     nullif(p_session,'') is null or nullif(p_intent,'') is null then
    raise exception 'Payment details mismatch' using errcode='22023';
  end if;
  if p.state in ('paid','refund_pending','refunded','retained','refund_failed','partially_refunded') then return p.state; end if;
  if p.state='awaiting' and p.expires_at > now() and b.status='pending' then
    update public.booking_deposit_payments set state='paid',stripe_session_id=p_session,
      stripe_payment_intent_id=p_intent,updated_at=now() where booking_id=p_booking_id;
    return 'paid';
  end if;
  update public.booking_deposit_payments set state='refund_pending',stripe_session_id=p_session,
    stripe_payment_intent_id=p_intent,updated_at=now() where booking_id=p_booking_id;
  if b.status in ('pending','confirmed') then
    update public.appointment_requests set status='cancelled',cancelled_by='system' where id=p_booking_id;
  end if;
  return 'refund_pending';
end $$;
