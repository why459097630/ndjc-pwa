-- Backward-compatible retry delays. A provider authorization error can affect every subscription.
create function ndjc_private.push_retry_delay(p_status integer, p_attempt integer)
returns interval language sql immutable set search_path = '' as $$
  select make_interval(mins => case
    when p_status in (401,403) then least(60,15 * greatest(1,p_attempt))
    when p_status = 429 then least(30,5 * greatest(1,p_attempt))
    else least(15, (1 << least(4,greatest(0,coalesce(p_attempt,1)-1)))) end)
$$;
revoke all on function ndjc_private.push_retry_delay(integer,integer) from public,anon,authenticated;

create or replace function public.ndjc_finish_activity_push(p_id uuid,p_lease uuid,p_result text,p_status integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result is null or p_result not in ('sent','retry','dead','cancelled')
  then raise exception 'Invalid outcome' using errcode='22023'; end if;
  update ndjc_private.activity_push_deliveries d
    set state=case when p_result='retry' and d.attempts<5 then 'pending'
      when p_result='retry' then 'dead' else p_result end,
      next_attempt_at=now()+ndjc_private.push_retry_delay(p_status,d.attempts),
      last_status=p_status,lease_id=null,lease_until=null
    where d.id=p_id and d.lease_id=p_lease and d.state='leased';
end $$;

create or replace function public.ndjc_finish_announcement_push(p_id uuid,p_lease uuid,p_result text,p_status integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result is null or p_result not in ('sent','retry','dead','cancelled')
  then raise exception 'Invalid outcome' using errcode='22023'; end if;
  update ndjc_private.announcement_push_deliveries d
    set state=case when p_result='retry' and d.attempts<5 then 'pending'
      when p_result='retry' then 'dead' else p_result end,
      next_attempt_at=now()+ndjc_private.push_retry_delay(p_status,d.attempts),
      last_status=p_status,lease_id=null,lease_until=null
    where d.id=p_id and d.lease_id=p_lease and d.state='leased';
end $$;

alter table ndjc_private.booking_reminder_deliveries add column last_status integer;
-- Keep the old RPC available while the worker is being deployed.
create function public.ndjc_finish_booking_reminder_status(p_id uuid,p_lease uuid,p_result text,p_status integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result is null or p_result not in ('sent','retry','dead')
  then raise exception 'Invalid reminder result' using errcode='22023'; end if;
  update ndjc_private.booking_reminder_deliveries r
    set state=case when p_result='retry' and r.attempts<5 then 'pending'
      when p_result='sent' then 'sent' else 'dead' end,
      next_attempt_at=now()+ndjc_private.push_retry_delay(p_status,r.attempts),
      last_status=p_status,lease_id=null,lease_until=null
    where r.id=p_id and r.lease_id=p_lease and r.state='leased';
end $$;
revoke all on function public.ndjc_finish_booking_reminder_status(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.ndjc_finish_booking_reminder_status(uuid,uuid,text,integer) to service_role;
