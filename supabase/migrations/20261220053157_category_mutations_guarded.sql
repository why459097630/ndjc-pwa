-- A referenced category must never be removed from its items implicitly.
alter table public.dishes drop constraint dishes_store_category_fkey;
alter table public.dishes add constraint dishes_store_category_fkey
  foreign key (store_id, category_id) references public.categories(store_id, id)
  on delete no action deferrable initially immediate;

create or replace function public.ndjc_mutate_category(
  p_store_id text,
  p_action text,
  p_category_id uuid,
  p_expected_name text,
  p_name text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_category public.categories%rowtype;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if auth.uid() is null
    or not coalesce(public.can_manage_store(p_store_id), false)
    or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Store access denied' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('create', 'rename', 'delete') then
    raise exception 'Invalid category action' using errcode = '22023';
  end if;
  if p_action in ('create', 'rename') and v_name = '' then
    raise exception 'Category name is required' using errcode = '22023';
  end if;

  -- Same lock as catalog saves and category reordering.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_store_id, 0));

  if p_action = 'create' then
    insert into public.categories(id, store_id, name, name_i18n, sort_order)
      select gen_random_uuid(), p_store_id, v_name,
        jsonb_build_object('default', v_name), coalesce(max(c.sort_order), 0) + 1
      from public.categories c where c.store_id = p_store_id
      returning * into v_category;
  else
    select * into v_category from public.categories c
      where c.store_id = p_store_id and c.id = p_category_id for update;
    if not found then
      raise exception 'Category no longer exists' using errcode = 'P0002';
    end if;
    if v_category.name is distinct from btrim(p_expected_name) then
      raise exception 'Category changed. Refresh and try again.' using errcode = '40001';
    end if;
    if p_action = 'rename' then
      update public.categories set name = v_name, name_i18n = jsonb_build_object('default', v_name)
        where store_id = p_store_id and id = p_category_id returning * into v_category;
    else
      if exists (select 1 from public.dishes d
        where d.store_id = p_store_id and d.category_id = p_category_id) then
        raise exception 'Category is in use' using errcode = '23503';
      end if;
      delete from public.categories where store_id = p_store_id and id = p_category_id;
    end if;
  end if;
  return to_jsonb(v_category);
end;
$$;

revoke all on function public.ndjc_mutate_category(text,text,uuid,text,text) from public, anon;
grant execute on function public.ndjc_mutate_category(text,text,uuid,text,text) to authenticated;
