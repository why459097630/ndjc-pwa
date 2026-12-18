-- Service-only receipt ledger. A payment order may extend a store only once.
create table public.cloud_renewal_applications (
  order_id text primary key,
  store_id text not null,
  renew_id text not null check (renew_id in ('30d', '90d', '180d')),
  service_end_at timestamptz not null,
  delete_at timestamptz not null,
  applied_at timestamptz not null default now()
);
alter table public.cloud_renewal_applications enable row level security;
revoke all on public.cloud_renewal_applications from public, anon, authenticated;
grant select, insert on public.cloud_renewal_applications to service_role;

create function public.apply_cloud_renewal(p_order_id text, p_store_id text, p_renew_id text)
returns table (service_end_at timestamptz, delete_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store public.stores%rowtype;
  v_receipt public.cloud_renewal_applications%rowtype;
  v_days integer;
  v_now timestamptz;
  v_end timestamptz;
  v_delete timestamptz;
begin
  if nullif(btrim(p_order_id), '') is null or nullif(btrim(p_store_id), '') is null then
    raise exception 'Order and store are required';
  end if;
  v_days := case p_renew_id when '30d' then 30 when '90d' then 90 when '180d' then 180 else null end;
  if v_days is null then raise exception 'Invalid renewal period'; end if;

  select s.* into v_store from public.stores s where s.store_id = p_store_id for update;
  if not found then raise exception 'Store not found'; end if;

  select r.* into v_receipt from public.cloud_renewal_applications r where r.order_id = p_order_id;
  if found then
    if v_receipt.store_id <> p_store_id or v_receipt.renew_id <> p_renew_id then
      raise exception 'Renewal order mismatch';
    end if;
    return query select v_receipt.service_end_at, v_receipt.delete_at;
    return;
  end if;

  v_now := clock_timestamp();
  if v_store.plan_type <> 'paid' or v_store.service_status = 'deleted'
    or (v_store.delete_at is not null and v_store.delete_at <= v_now) then
    raise exception 'Store cannot be renewed';
  end if;
  v_end := greatest(coalesce(v_store.service_end_at, v_now), v_now) + v_days * interval '24 hours';
  v_delete := v_end + interval '1440 hours';
  update public.stores s set service_status = 'active', is_write_allowed = true,
    service_end_at = v_end, delete_at = v_delete where s.store_id = p_store_id;
  insert into public.cloud_renewal_applications(order_id, store_id, renew_id, service_end_at, delete_at)
    values (p_order_id, p_store_id, p_renew_id, v_end, v_delete);
  return query select v_end, v_delete;
end;
$$;
revoke all on function public.apply_cloud_renewal(text, text, text) from public, anon, authenticated;
grant execute on function public.apply_cloud_renewal(text, text, text) to service_role;
