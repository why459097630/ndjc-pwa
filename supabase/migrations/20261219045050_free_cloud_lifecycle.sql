-- App Cloud project. Run as the database owner.
begin;

-- Keep historical identifiers and service periods while unifying the store type.
alter table public.stores drop constraint stores_plan_type_check;
update public.stores set
  service_status=case when plan_type='trial' and service_status <> 'deleted'
    then case when service_start_at + interval '336 hours' > now() then 'active' else 'read_only' end
    else service_status end,
  is_write_allowed=case when plan_type='trial' and service_status <> 'deleted'
    then service_start_at + interval '336 hours' > now() else is_write_allowed end,
  service_end_at=case when plan_type='trial' and service_status <> 'deleted'
    then service_start_at + interval '336 hours' else service_end_at end,
  delete_at=case when plan_type='trial' and service_status <> 'deleted'
    then service_start_at + interval '672 hours'
    when service_status <> 'deleted' and service_end_at is not null
    then service_end_at + interval '336 hours' else delete_at end,
  plan_type='standard';
alter table public.stores add constraint stores_plan_type_check check (plan_type='standard');
-- Accept legacy server inserts during deployment and store the unified type.
create function public.ndjc_normalize_store_type() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.plan_type in ('trial','paid') then new.plan_type := 'standard'; end if;
  return new;
end $$;
create trigger ndjc_normalize_store_type before insert or update of plan_type on public.stores
  for each row execute function public.ndjc_normalize_store_type();

create sequence if not exists public.ndjc_store_number_seq as bigint;
select setval('public.ndjc_store_number_seq',
  greatest(coalesce((select max(substring(store_id from 7)::bigint)
    from public.stores where store_id ~ '^store_[0-9]{1,18}$'), 0), 1),
  exists(select 1 from public.stores where store_id ~ '^store_[0-9]{1,18}$'));

create table public.ndjc_store_number_registry (
  store_id text primary key,
  allocated_at timestamptz not null default now()
);
insert into public.ndjc_store_number_registry(store_id) select store_id from public.stores;
create table public.ndjc_generation_reservations (
  request_id uuid primary key,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  store_id text unique
);
create index on public.ndjc_generation_reservations(user_id, created_at);
create table public.ndjc_renewal_holds (
  order_id text primary key,
  store_id text not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index on public.ndjc_renewal_holds(store_id);
create table public.ndjc_cleanup_claims (
  store_id text primary key,
  claimed_at timestamptz not null default now()
);

alter table public.ndjc_store_number_registry enable row level security;
alter table public.ndjc_generation_reservations enable row level security;
alter table public.ndjc_renewal_holds enable row level security;
alter table public.ndjc_cleanup_claims enable row level security;
revoke all on public.ndjc_store_number_registry, public.ndjc_generation_reservations,
  public.ndjc_renewal_holds, public.ndjc_cleanup_claims from public, anon, authenticated;
grant all on public.ndjc_store_number_registry, public.ndjc_generation_reservations,
  public.ndjc_renewal_holds, public.ndjc_cleanup_claims to service_role;
revoke all on sequence public.ndjc_store_number_seq from public, anon, authenticated;

create or replace function public.allocate_store_id(p_module_type text, p_plan_type text)
returns json language plpgsql security definer set search_path = '' as $$
declare n bigint; sid text;
begin
  if nullif(btrim(p_module_type), '') is null or p_plan_type not in ('trial','paid','standard') then
    raise exception 'Invalid store type';
  end if;
  loop
    n := nextval('public.ndjc_store_number_seq');
    sid := 'store_' || lpad(n::text, greatest(6, length(n::text)), '0');
    insert into public.ndjc_store_number_registry(store_id) values(sid) on conflict do nothing;
    exit when found;
  end loop;
  return json_build_object('store_id', sid, 'seq', n, 'module_type', p_module_type, 'plan_type', p_plan_type);
end $$;

create function public.ndjc_reserve_generation(p_user_id uuid, p_request_id uuid, p_unlimited boolean, p_existing_store_ids text[])
returns boolean language plpgsql security definer set search_path = '' as $$
declare used_count bigint; legacy_count bigint;
begin
  if p_user_id is null or p_request_id is null then raise exception 'Missing identity'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  if not coalesce(p_unlimited, false) then
    select count(*) into used_count from public.ndjc_generation_reservations
      where user_id=p_user_id and (completed_at > now() - interval '24 hours' or completed_at is null);
    select count(*) into legacy_count from (select distinct unnest(coalesce(p_existing_store_ids, array[]::text[])) sid) x
      where not exists(select 1 from public.ndjc_generation_reservations r
        where r.user_id=p_user_id and r.store_id=x.sid);
    if used_count + legacy_count >= 3 then return false; end if;
  end if;
  insert into public.ndjc_generation_reservations(request_id,user_id) values(p_request_id,p_user_id);
  return true;
end $$;

create function public.ndjc_attach_generation(p_request_id uuid, p_store_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.ndjc_generation_reservations set store_id=p_store_id
    where request_id=p_request_id and completed_at is null and store_id is null;
  if not found then raise exception 'Generation reservation unavailable'; end if;
end $$;

create function public.ndjc_activate_store(p_store_id text, p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.ndjc_generation_reservations%rowtype; s public.stores%rowtype; t timestamptz;
begin
  select * into r from public.ndjc_generation_reservations where request_id=p_request_id for update;
  if not found then raise exception 'Generation reservation missing'; end if;
  if r.completed_at is not null then
    if r.store_id <> p_store_id then raise exception 'Reservation mismatch'; end if;
    return;
  end if;
  if r.store_id is distinct from p_store_id then raise exception 'Reservation mismatch'; end if;
  select * into s from public.stores where store_id=p_store_id for update;
  if not found or s.service_status <> 'read_only' or s.service_end_at is not null
    or exists(select 1 from public.ndjc_cleanup_claims where store_id=p_store_id) then
    raise exception 'Store cannot be activated';
  end if;
  t := clock_timestamp();
  update public.stores set service_status='active', is_write_allowed=true, service_start_at=t,
    service_end_at=t + interval '336 hours', delete_at=t + interval '672 hours'
    where store_id=p_store_id;
  update public.ndjc_generation_reservations set completed_at=t, store_id=p_store_id
    where request_id=p_request_id;
end $$;

create function public.ndjc_abort_generation(p_request_id uuid, p_store_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_store_id is not null then
    update public.stores set delete_at=now(), is_write_allowed=false
      where store_id=p_store_id and service_status='read_only' and service_end_at is null;
  end if;
  delete from public.ndjc_generation_reservations where request_id=p_request_id and completed_at is null;
end $$;

-- Status changes are safe to run frequently. Physical deletion is performed by the server worker.
create or replace function public.sync_store_lifecycle()
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.stores set service_status='read_only', is_write_allowed=false
    where service_status='active' and service_end_at <= now();
end $$;

create function public.ndjc_begin_cloud_renewal(p_order_id text, p_store_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.stores%rowtype;
begin
  if nullif(btrim(p_order_id),'') is null then raise exception 'Order required'; end if;
  select * into s from public.stores where store_id=p_store_id for update;
  if exists(select 1 from public.ndjc_renewal_holds where order_id=p_order_id and store_id=p_store_id) then return; end if;
  if not found or s.service_status='deleted' or s.delete_at is null or s.delete_at <= clock_timestamp()
    or exists(select 1 from public.ndjc_cleanup_claims where store_id=p_store_id) then
    raise exception 'Store cannot be renewed';
  end if;
  insert into public.ndjc_renewal_holds(order_id,store_id) values(p_order_id,p_store_id)
    on conflict(order_id) do nothing;
  if not exists(select 1 from public.ndjc_renewal_holds where order_id=p_order_id and store_id=p_store_id) then
    raise exception 'Order mismatch';
  end if;
end $$;

create function public.ndjc_record_renewal_payment(p_order_id text, p_store_id text, p_paid_at timestamptz)
returns void language sql security definer set search_path = '' as $$
  update public.ndjc_renewal_holds set paid_at=coalesce(paid_at,least(p_paid_at,now()))
    where order_id=p_order_id and store_id=p_store_id
$$;

create or replace function public.apply_cloud_renewal(p_order_id text, p_store_id text, p_renew_id text)
returns table(service_end_at timestamptz, delete_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare s public.stores%rowtype; receipt public.cloud_renewal_applications%rowtype;
  days integer; t timestamptz; ending timestamptz; deletion timestamptz;
begin
  days := case p_renew_id when '30d' then 30 when '90d' then 90 when '180d' then 180 else null end;
  if days is null or nullif(btrim(p_order_id),'') is null then raise exception 'Invalid renewal'; end if;
  select * into s from public.stores where store_id=p_store_id for update;
  if not found then raise exception 'Store missing'; end if;
  select * into receipt from public.cloud_renewal_applications where order_id=p_order_id;
  if found then
    if receipt.store_id <> p_store_id or receipt.renew_id <> p_renew_id then raise exception 'Order mismatch'; end if;
    return query select receipt.service_end_at, receipt.delete_at;
    return;
  end if;
  t := coalesce((select paid_at from public.ndjc_renewal_holds
    where order_id=p_order_id and store_id=p_store_id),clock_timestamp());
  if s.service_status='deleted' or exists(select 1 from public.ndjc_cleanup_claims where store_id=p_store_id)
    or (s.delete_at <= t and not exists(select 1 from public.ndjc_renewal_holds
      where order_id=p_order_id and store_id=p_store_id)) then raise exception 'Store cannot be renewed'; end if;
  ending := greatest(coalesce(s.service_end_at,t),t) + days * interval '24 hours';
  deletion := ending + interval '336 hours';
  update public.stores set service_status='active', is_write_allowed=true,
    service_end_at=ending, delete_at=deletion where store_id=p_store_id;
  insert into public.cloud_renewal_applications(order_id,store_id,renew_id,service_end_at,delete_at)
    values(p_order_id,p_store_id,p_renew_id,ending,deletion);
  delete from public.ndjc_renewal_holds where order_id=p_order_id and store_id=p_store_id;
  delete from public.ndjc_cleanup_claims where store_id=p_store_id;
  return query select ending,deletion;
end $$;

create function public.ndjc_claim_cleanup(p_limit integer)
returns setof text language plpgsql security definer set search_path = '' as $$
declare sid text;
begin
  perform public.sync_store_lifecycle();
  -- Recover abandoned provisioning for the new ID format only.
  update public.stores set delete_at=now() where store_id ~ '^store_[0-9]+$'
    and service_status='read_only' and service_end_at is null and delete_at is null
    and created_at < now() - interval '1 hour'
    and not exists(select 1 from public.ndjc_generation_reservations r where r.store_id=stores.store_id);
  for sid in
    select s.store_id from public.stores s
    where s.service_status <> 'deleted' and s.delete_at <= now()
      and not exists(select 1 from public.ndjc_renewal_holds h where h.store_id=s.store_id)
    order by s.delete_at limit greatest(1,least(coalesce(p_limit,10),50)) for update skip locked
  loop
    insert into public.ndjc_cleanup_claims(store_id) values(sid) on conflict do nothing;
    return next sid;
  end loop;
end $$;

create function public.ndjc_cleanup_objects(p_store_id text)
returns table(bucket_id text, object_name text) language sql security definer set search_path = '' as $$
  select o.bucket_id::text, o.name::text from storage.objects o
  where exists(select 1 from public.ndjc_cleanup_claims c where c.store_id=p_store_id)
    and o.bucket_id in ('store-images','dish-images','announcement-images','chat-images')
    and left(o.name, length(p_store_id)+1) = p_store_id || '/'
$$;

create function public.ndjc_finish_cleanup(p_store_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.stores%rowtype;
begin
  select * into s from public.stores where store_id=p_store_id for update;
  if not found or s.service_status='deleted' then return; end if;
  if s.delete_at is null or s.delete_at > now()
    or not exists(select 1 from public.ndjc_cleanup_claims where store_id=p_store_id)
    or exists(select 1 from public.ndjc_renewal_holds where store_id=p_store_id) then
    raise exception 'Cleanup not authorized';
  end if;
  if exists(select 1 from public.ndjc_cleanup_objects(p_store_id)) then
    raise exception 'Storage cleanup is incomplete';
  end if;
  delete from public.booking_deposit_payments where store_id=p_store_id;
  delete from public.appointment_requests where store_id=p_store_id;
  delete from public.appointment_settings where store_id=p_store_id;
  delete from public.booking_deposit_services where store_id=p_store_id;
  delete from public.booking_deposit_settings where store_id=p_store_id;
  delete from public.store_employees where store_id=p_store_id;
  delete from public.push_devices where store_id=p_store_id;
  delete from public.chat_relay where store_id=p_store_id;
  delete from public.chat_messages where store_id=p_store_id;
  delete from public.chat_thread_meta where store_id=p_store_id;
  delete from public.chat_conversations where store_id=p_store_id;
  delete from public.leads where store_id=p_store_id;
  delete from public.announcements where store_id=p_store_id;
  delete from public.dish_images where store_id=p_store_id;
  delete from public.dishes where store_id=p_store_id;
  delete from public.categories where store_id=p_store_id;
  delete from public.store_profiles where store_id=p_store_id;
  delete from public.store_pwa_profiles where store_id=p_store_id;
  delete from public.store_payment_accounts where store_id=p_store_id;
  delete from public.store_usage_stats where store_id=p_store_id;
  delete from public.store_memberships where store_id=p_store_id;
  update public.stores set service_status='deleted',is_write_allowed=false where store_id=p_store_id;
  delete from public.ndjc_cleanup_claims where store_id=p_store_id;
end $$;

drop policy if exists store_memberships_update_self on public.store_memberships;
revoke insert, update, delete, truncate, references, trigger on public.store_memberships, public.stores from anon, authenticated;
revoke all on function public.ndjc_normalize_store_type() from public, anon, authenticated;
revoke all on function public.allocate_store_id(text,text), public.sync_store_lifecycle(),
  public.ndjc_reserve_generation(uuid,uuid,boolean,text[]), public.ndjc_attach_generation(uuid,text), public.ndjc_activate_store(text,uuid),
  public.ndjc_abort_generation(uuid,text), public.ndjc_begin_cloud_renewal(text,text),
  public.apply_cloud_renewal(text,text,text), public.ndjc_record_renewal_payment(text,text,timestamptz), public.ndjc_claim_cleanup(integer),
  public.ndjc_cleanup_objects(text), public.ndjc_finish_cleanup(text) from public, anon, authenticated;
grant execute on function public.allocate_store_id(text,text), public.sync_store_lifecycle(),
  public.ndjc_reserve_generation(uuid,uuid,boolean,text[]), public.ndjc_attach_generation(uuid,text), public.ndjc_activate_store(text,uuid),
  public.ndjc_abort_generation(uuid,text), public.ndjc_begin_cloud_renewal(text,text),
  public.apply_cloud_renewal(text,text,text), public.ndjc_record_renewal_payment(text,text,timestamptz), public.ndjc_claim_cleanup(integer),
  public.ndjc_cleanup_objects(text), public.ndjc_finish_cleanup(text) to service_role;
commit;
