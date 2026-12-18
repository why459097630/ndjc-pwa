begin;

-- Employees are managed by the merchant and have no authentication accounts.
create table public.store_employees (
  id uuid primary key default gen_random_uuid(),
  store_id text not null references public.stores(store_id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  active boolean not null default true,
  weekly_schedule jsonb not null default '[]'::jsonb,
  date_exceptions jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (store_id, id)
);

create function ndjc_private.valid_employee_shift(p_shift jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  a text := p_shift ->> 'start';
  b text := p_shift ->> 'end';
  c text := p_shift ->> 'breakStart';
  d text := p_shift ->> 'breakEnd';
  pattern text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
  return coalesce(a ~ pattern and b ~ pattern and a < b
    and ((c is null and d is null) or
         (c ~ pattern and d ~ pattern and a <= c and c < d and d <= b)), false);
end
$$;

create function ndjc_private.validate_employee_schedule()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  key text;
  seen text[] := '{}';
begin
  if jsonb_typeof(new.weekly_schedule) is distinct from 'array'
     or jsonb_typeof(new.date_exceptions) is distinct from 'array' then
    raise exception 'Invalid employee schedule' using errcode = '22023';
  end if;
  if jsonb_array_length(new.weekly_schedule) > 7 or jsonb_array_length(new.date_exceptions) > 366 then
    raise exception 'Too many schedule entries' using errcode = '22023';
  end if;
  for item in select value from jsonb_array_elements(new.weekly_schedule) loop
    key := item ->> 'weekday';
    if key is null or key !~ '^[0-6]$' or key = any(seen)
       or not ndjc_private.valid_employee_shift(item) then
      raise exception 'Invalid weekly shift' using errcode = '22023';
    end if;
    seen := array_append(seen, key);
  end loop;
  seen := '{}';
  for item in select value from jsonb_array_elements(new.date_exceptions) loop
    key := item ->> 'date';
    if key is null or key !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or key = any(seen) then
      raise exception 'Invalid exception date' using errcode = '22023';
    end if;
    perform key::date;
    if coalesce(item ->> 'kind', '') not in ('off', 'work')
       or (item ->> 'kind' = 'work' and not ndjc_private.valid_employee_shift(item))
       or (item ->> 'kind' = 'off' and
           (item ->> 'start' is not null or item ->> 'end' is not null
            or item ->> 'breakStart' is not null or item ->> 'breakEnd' is not null)) then
      raise exception 'Invalid date exception' using errcode = '22023';
    end if;
    seen := array_append(seen, key);
  end loop;
  if tg_op = 'UPDATE' and (new.id <> old.id or new.store_id <> old.store_id) then
    raise exception 'Employee identity cannot be changed' using errcode = '22023';
  end if;
  new.updated_at := now();
  return new;
end
$$;

create trigger validate_employee_schedule before insert or update on public.store_employees
for each row execute function ndjc_private.validate_employee_schedule();

alter table public.store_employees enable row level security;
revoke all on public.store_employees from public, anon, authenticated;
grant select, insert, update on public.store_employees to authenticated;
create policy employee_read on public.store_employees for select to authenticated
using (public.can_manage_store(store_id));
create policy employee_insert on public.store_employees for insert to authenticated
with check (public.can_manage_store(store_id) and public.can_write_store(store_id));
create policy employee_update on public.store_employees for update to authenticated
using (public.can_manage_store(store_id) and public.can_write_store(store_id))
with check (public.can_manage_store(store_id) and public.can_write_store(store_id));

revoke all on function ndjc_private.valid_employee_shift(jsonb) from public, anon, authenticated;
revoke all on function ndjc_private.validate_employee_schedule() from public, anon, authenticated;
commit;
