begin;

alter table public.store_employees
  add column is_archived boolean not null default false,
  add constraint archived_employee_inactive check (not is_archived or not active);

create function ndjc_private.prevent_archived_employee_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.is_archived then
    raise exception 'Archived employee cannot be modified' using errcode = '22023';
  end if;
  return new;
end
$$;

create trigger prevent_archived_employee_update before update on public.store_employees
for each row execute function ndjc_private.prevent_archived_employee_update();

revoke all on function ndjc_private.prevent_archived_employee_update() from public, anon, authenticated;

commit;
