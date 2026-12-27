-- A request header selects a storefront. Membership is checked separately.
create or replace function public.can_read_public_store(p_store_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_store_id is not null
    and p_store_id = public.ndjc_current_store_id()
    and exists (
      select 1 from public.stores s where s.store_id = p_store_id
        and s.service_status in ('active', 'read_only')
        and (s.delete_at is null or s.delete_at > now())
    )
$$;

-- Employee selection is a merchant operation.
create or replace function public.ndjc_booking_employees(p_store_id text)
returns table(id uuid, name text)
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.can_manage_store(p_store_id), false) then
    raise exception 'Employee access denied' using errcode = '42501';
  end if;
  return query select e.id, e.name from public.store_employees e
    where e.store_id = p_store_id and e.active and not coalesce(e.is_archived, false)
      and exists (select 1 from public.appointment_settings s
        where s.store_id = p_store_id and s.employee_booking_enabled)
    order by e.name, e.id;
end
$$;

create or replace function public.ndjc_booking_employees(p_store_id text, p_dish_id uuid)
returns table(id uuid, name text)
language sql security definer set search_path = '' as $$
  select visible.id, visible.name
  from public.ndjc_booking_employees(p_store_id) visible
  join public.store_employees e on e.id = visible.id and e.store_id = p_store_id
  where exists (select 1 from public.dishes d where d.id = p_dish_id and d.store_id = p_store_id
    and not coalesce(d.hidden, false) and not coalesce(d.sold_out, false))
    and (e.service_ids is null or p_dish_id = any(e.service_ids))
$$;
revoke all on function public.ndjc_booking_employees(text), public.ndjc_booking_employees(text,uuid)
  from public, anon;
grant execute on function public.ndjc_booking_employees(text), public.ndjc_booking_employees(text,uuid)
  to authenticated, service_role;

create or replace function public.ndjc_inc_dish_click_count(p_store_id text, p_dish_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.can_read_public_store(p_store_id), false) then
    update public.dishes set click_count = coalesce(click_count, 0) + 1
    where id = p_dish_id and store_id = p_store_id and not coalesce(hidden, false);
  end if;
end
$$;

create or replace function public.ndjc_inc_dish_view_count(p_store_id text, p_dish_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.can_read_public_store(p_store_id), false) then
    update public.dishes set view_count = coalesce(view_count, 0) + 1
    where id = p_dish_id and store_id = p_store_id and not coalesce(hidden, false);
  end if;
end
$$;
