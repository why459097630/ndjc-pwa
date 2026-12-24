create or replace function public.ndjc_reorder_categories(
  p_store_id text,
  p_expected_ids uuid[],
  p_ordered_ids uuid[]
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_ids uuid[];
begin
  if auth.uid() is null
    or not coalesce(public.can_manage_store(p_store_id), false)
    or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Store access denied' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_store_id, 0));
  perform c.id from public.categories c
    where c.store_id = p_store_id
    order by c.id for update;

  select coalesce(array_agg(c.id order by c.sort_order asc nulls last, c.created_at asc nulls last, c.id), '{}'::uuid[])
    into current_ids from public.categories c where c.store_id = p_store_id;

  if p_expected_ids is distinct from current_ids then
    raise exception 'Category order changed. Refresh and try again.' using errcode = '40001';
  end if;
  if p_ordered_ids is null
    or cardinality(p_ordered_ids) <> cardinality(current_ids)
    or (select count(distinct id) from unnest(p_ordered_ids) as t(id)) <> cardinality(current_ids)
    or not (p_ordered_ids @> current_ids) then
    raise exception 'Invalid category order' using errcode = '22023';
  end if;

  update public.categories c set sort_order = ordered.position::integer
    from unnest(p_ordered_ids) with ordinality as ordered(id, position)
    where c.store_id = p_store_id and c.id = ordered.id;
  return true;
end;
$$;

revoke all on function public.ndjc_reorder_categories(text, uuid[], uuid[]) from public, anon;
grant execute on function public.ndjc_reorder_categories(text, uuid[], uuid[]) to authenticated;
