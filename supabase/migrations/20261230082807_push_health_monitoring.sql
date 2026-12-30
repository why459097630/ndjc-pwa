-- Aggregate operational signals only. No tokens, message bodies or merchant identifiers.
alter table ndjc_private.activity_push_deliveries add column last_attempt_at timestamptz;
alter table ndjc_private.announcement_push_deliveries add column last_attempt_at timestamptz;
alter table ndjc_private.booking_reminder_deliveries add column last_attempt_at timestamptz;
create index activity_push_attempt_health_idx on ndjc_private.activity_push_deliveries(last_attempt_at)
  where last_attempt_at is not null;
create index announcement_push_attempt_health_idx on ndjc_private.announcement_push_deliveries(last_attempt_at)
  where last_attempt_at is not null;
create index reminder_push_attempt_health_idx on ndjc_private.booking_reminder_deliveries(last_attempt_at)
  where last_attempt_at is not null;

create or replace function public.ndjc_finish_activity_push(p_id uuid,p_lease uuid,p_result text,p_status integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result is null or p_result not in ('sent','retry','dead','cancelled')
  then raise exception 'Invalid outcome' using errcode='22023'; end if;
  update ndjc_private.activity_push_deliveries d
    set state=case when p_result='retry' and d.attempts<5 then 'pending'
      when p_result='retry' then 'dead' else p_result end,
      next_attempt_at=now()+ndjc_private.push_retry_delay(p_status,d.attempts),
      last_status=p_status,last_attempt_at=now(),lease_id=null,lease_until=null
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
      last_status=p_status,last_attempt_at=now(),lease_id=null,lease_until=null
    where d.id=p_id and d.lease_id=p_lease and d.state='leased';
end $$;

create or replace function public.ndjc_finish_booking_reminder_status(p_id uuid,p_lease uuid,p_result text,p_status integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result is null or p_result not in ('sent','retry','dead')
  then raise exception 'Invalid reminder result' using errcode='22023'; end if;
  update ndjc_private.booking_reminder_deliveries r
    set state=case when p_result='retry' and r.attempts<5 then 'pending'
      when p_result='sent' then 'sent' else 'dead' end,
      next_attempt_at=now()+ndjc_private.push_retry_delay(p_status,r.attempts),
      last_status=p_status,last_attempt_at=now(),lease_id=null,lease_until=null
    where r.id=p_id and r.lease_id=p_lease and r.state='leased';
end $$;

create table ndjc_private.push_health_incidents (
  component text primary key,
  is_open boolean not null,
  opened_at timestamptz not null,
  resolved_at timestamptz,
  last_checked_at timestamptz not null,
  details jsonb not null
);
alter table ndjc_private.push_health_incidents enable row level security;
revoke all on ndjc_private.push_health_incidents from public,anon,authenticated;

create function ndjc_private.push_health_snapshot()
returns table(component text, unhealthy boolean, details jsonb)
language sql stable set search_path = '' as $$
  with queues as (
    select 'activity'::text as queue,state,next_attempt_at,lease_until,last_status,last_attempt_at
    from ndjc_private.activity_push_deliveries
    where state in ('pending','leased') or last_attempt_at >= now()-interval '15 minutes'
    union all
    select 'announcement',state,next_attempt_at,lease_until,last_status,last_attempt_at
    from ndjc_private.announcement_push_deliveries
    where state in ('pending','leased') or last_attempt_at >= now()-interval '15 minutes'
    union all
    select 'reminder',state,next_attempt_at,lease_until,last_status,last_attempt_at
    from ndjc_private.booking_reminder_deliveries
    where state in ('pending','leased') or last_attempt_at >= now()-interval '15 minutes'
  ), metrics as (
    select queue,
      count(*) filter(where state='pending' and next_attempt_at < now()-interval '5 minutes') as overdue,
      count(*) filter(where state='leased' and lease_until < now()) as expired,
      count(*) filter(where last_attempt_at >= now()-interval '15 minutes'
        and (last_status in (0,400,401,403,413,422,429) or last_status >= 500)) as errors,
      count(*) filter(where last_attempt_at >= now()-interval '15 minutes' and last_status in (401,403)) as auth_errors
    from queues group by queue
  ), queue_health as (
    select q.name as component,coalesce(m.overdue,0) as overdue,coalesce(m.expired,0) as expired,
      coalesce(m.errors,0) as errors,coalesce(m.auth_errors,0) as auth_errors
    from (values ('activity'),('announcement'),('reminder')) q(name)
    left join metrics m on m.queue=q.name
  ), jobs as (
    select n.name,coalesce(j.active,false) as active,
      exists(select 1 from cron.job_run_details r where r.jobid=j.jobid
        and r.status='succeeded' and r.start_time >= now()-interval '10 minutes') as recent_success,
      (select count(*) from cron.job_run_details r where r.jobid=j.jobid
        and r.status='failed' and r.start_time >= now()-interval '15 minutes') as failures
    from (values ('ndjc_activity_push'),('ndjc_announcement_push'),('ndjc_booking_push_outbox'),
      ('ndjc_booking_reminders')) n(name)
    left join cron.job j on j.jobname=n.name
  )
  select component,(overdue>0 or expired>0 or errors>=3 or auth_errors>0),
    jsonb_build_object('overdue',overdue,'expired_leases',expired,'errors_15m',errors,'auth_errors_15m',auth_errors)
  from queue_health
  union all
  select 'booking_outbox',count(*)>0,jsonb_build_object('overdue',count(*))
  from ndjc_private.booking_push_outbox where dispatched_at is null and next_attempt_at < now()-interval '5 minutes'
  union all
  select 'cron:'||name,(not active or not recent_success or failures>=3),
    jsonb_build_object('active',active,'recent_success',recent_success,'failures_15m',failures)
  from jobs
$$;
revoke all on function ndjc_private.push_health_snapshot() from public,anon,authenticated;

create function ndjc_private.check_push_health()
returns void language plpgsql security definer set search_path = '' as $$
declare s record; was_open boolean;
begin
  for s in select * from ndjc_private.push_health_snapshot() loop
    select i.is_open into was_open from ndjc_private.push_health_incidents i where i.component=s.component;
    if s.unhealthy then
      insert into ndjc_private.push_health_incidents(component,is_open,opened_at,resolved_at,last_checked_at,details)
      values(s.component,true,now(),null,now(),s.details)
      on conflict(component) do update set is_open=true,
        opened_at=case when push_health_incidents.is_open then push_health_incidents.opened_at else now() end,
        resolved_at=null,last_checked_at=now(),details=excluded.details;
      if not coalesce(was_open,false) then
        raise warning 'NDJC push health incident: % %',s.component,s.details;
        perform pg_notify('ndjc_push_health',jsonb_build_object('component',s.component,'open',true)::text);
      end if;
    elsif coalesce(was_open,false) then
      update ndjc_private.push_health_incidents set is_open=false,resolved_at=now(),
        last_checked_at=now(),details=s.details where component=s.component;
      raise notice 'NDJC push health recovered: %',s.component;
      perform pg_notify('ndjc_push_health',jsonb_build_object('component',s.component,'open',false)::text);
    end if;
  end loop;
end $$;
revoke all on function ndjc_private.check_push_health() from public,anon,authenticated;

create function public.ndjc_push_health()
returns table(component text, unhealthy boolean, details jsonb)
language sql security definer set search_path = '' as $$
  select * from ndjc_private.push_health_snapshot()
$$;
revoke all on function public.ndjc_push_health() from public,anon,authenticated;
grant execute on function public.ndjc_push_health() to service_role;

-- The scheduler writes transitions to the private incident table and database logs.
select cron.schedule('ndjc_push_health','*/5 * * * *','select ndjc_private.check_push_health()');
