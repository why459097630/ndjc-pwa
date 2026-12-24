create or replace function public.ndjc_save_catalog_item(
  p_store_id text,
  p_dish jsonb,
  p_category_name text,
  p_image_urls text[]
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_category_id uuid;
  v_category_name text := btrim(coalesce(p_category_name, ''));
  v_name text := btrim(coalesce(p_dish->>'name', ''));
  v_description text := btrim(coalesce(p_dish->>'description', ''));
  v_price numeric;
  v_discount numeric;
  v_duration integer;
  v_existing public.dishes%rowtype;
  v_exists boolean;
  v_expected bigint;
  v_language text := coalesce(p_dish->>'edit_language', 'default');
  v_name_i18n jsonb;
  v_description_i18n jsonb;
  v_version bigint;
begin
  if auth.uid() is null
    or not coalesce(public.can_manage_store(p_store_id), false)
    or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Store access denied' using errcode = '42501';
  end if;

  if p_dish is null or jsonb_typeof(p_dish) <> 'object'
    or coalesce(p_dish->>'id', '') = ''
    or v_name = '' or v_description = '' or length(v_description) > 200
    or v_category_name = '' then
    raise exception 'Invalid item fields' using errcode = '22023';
  end if;

  v_id := (p_dish->>'id')::uuid;
  v_price := (p_dish->>'price')::numeric;
  v_discount := nullif(p_dish->>'discount_price', '')::numeric;
  v_duration := nullif(p_dish->>'booking_duration_minutes', '')::integer;
  if v_price is null or v_price <= 0 or v_price::text in ('NaN','Infinity','-Infinity')
    or (v_discount is not null and (v_discount <= 0 or v_discount >= v_price or v_discount::text in ('NaN','Infinity','-Infinity')))
    or (v_duration is not null and (v_duration < 1 or v_duration > 1440)) then
    raise exception 'Invalid price or duration' using errcode = '22023';
  end if;
  if p_image_urls is null or cardinality(p_image_urls) not between 1 and 9
    or exists (select 1 from unnest(p_image_urls) as u(url) where url is null or btrim(url) = '')
    or (select count(distinct btrim(url)) from unnest(p_image_urls) as u(url)) <> cardinality(p_image_urls) then
    raise exception 'Invalid item images' using errcode = '22023';
  end if;

  -- Serialize category changes and check the version observed when editing began.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_store_id, 0));
  if not (p_dish ? 'expected_updated_at') or not (p_dish ? 'category_id') then
    raise exception 'Refresh the app before saving this item' using errcode = '40001';
  end if;
  v_expected := nullif(p_dish->>'expected_updated_at', '')::bigint;
  select * into v_existing from public.dishes d where d.id = v_id for update;
  v_exists := found;
  if v_exists and (v_existing.store_id <> p_store_id or v_expected is null
      or coalesce(v_existing.updated_at, 0) <> v_expected) then
    raise exception 'Item changed on another device. Refresh and review.' using errcode = '40001';
  end if;
  if not v_exists and v_expected is not null then
    raise exception 'Item no longer exists. Refresh and review.' using errcode = '40001';
  end if;
  v_category_id := (p_dish->>'category_id')::uuid;
  if v_category_id is null or not exists (
    select 1 from public.categories c where c.store_id = p_store_id and c.id = v_category_id
      and (lower(btrim(c.name)) = lower(v_category_name) or exists (
        select 1 from jsonb_each_text(c.name_i18n) t
        where lower(btrim(t.value)) = lower(v_category_name)
      ))
  ) then
    raise exception 'Category changed. Select a current category.' using errcode = '40001';
  end if;
  v_version := greatest(coalesce((p_dish->>'updated_at')::bigint, 1),
    coalesce(v_existing.updated_at, 0) + 1);
  v_name_i18n := coalesce(v_existing.name_i18n, '{}'::jsonb);
  v_description_i18n := coalesce(v_existing.description_i18n, '{}'::jsonb);
  if not v_exists or coalesce((p_dish->>'name_changed')::boolean, true) then
    v_name_i18n := v_name_i18n || jsonb_build_object('default', v_name);
    if v_language ~ '^[a-z]{2}$' then
      v_name_i18n := v_name_i18n || jsonb_build_object(v_language, v_name);
    end if;
  else
    v_name := v_existing.name;
  end if;
  if not v_exists or coalesce((p_dish->>'description_changed')::boolean, true) then
    v_description_i18n := v_description_i18n || jsonb_build_object('default', v_description);
    if v_language ~ '^[a-z]{2}$' then
      v_description_i18n := v_description_i18n || jsonb_build_object(v_language, v_description);
    end if;
  else
    v_description := coalesce(v_existing.description, '');
  end if;

  insert into public.dishes(
    id, store_id, name, name_i18n, description, description_i18n, category_id,
    price, discount_price, booking_duration_minutes, recommended, sold_out, hidden,
    image_url, image_variants, tags, click_count, updated_at
  ) values (
    v_id, p_store_id, v_name, v_name_i18n,
    v_description, v_description_i18n, v_category_id,
    v_price, v_discount, v_duration, coalesce((p_dish->>'recommended')::boolean, false),
    coalesce((p_dish->>'sold_out')::boolean, false), coalesce((p_dish->>'hidden')::boolean, false),
    btrim(p_image_urls[1]), p_dish->'image_variants', coalesce(p_dish->'tags', '[]'::jsonb),
    0, v_version
  )
  on conflict (id) do update set
    name = excluded.name, name_i18n = excluded.name_i18n,
    description = excluded.description, description_i18n = excluded.description_i18n,
    category_id = excluded.category_id, price = excluded.price, discount_price = excluded.discount_price,
    booking_duration_minutes = excluded.booking_duration_minutes, recommended = excluded.recommended,
    sold_out = excluded.sold_out, hidden = excluded.hidden, image_url = excluded.image_url,
    image_variants = excluded.image_variants, tags = excluded.tags, updated_at = excluded.updated_at
  where public.dishes.store_id = p_store_id
  returning id into v_id;
  if v_id is null then
    raise exception 'Item does not belong to store' using errcode = '42501';
  end if;

  delete from public.dish_images where store_id = p_store_id and dish_id = v_id;
  insert into public.dish_images(store_id, dish_id, image_url, sort_order)
    select p_store_id, v_id, btrim(url), position::integer
    from unnest(p_image_urls) with ordinality as images(url, position);
  return true;
end;
$$;

revoke all on function public.ndjc_save_catalog_item(text, jsonb, text, text[]) from public, anon;
grant execute on function public.ndjc_save_catalog_item(text, jsonb, text, text[]) to authenticated;

create or replace function public.ndjc_delete_catalog_item(
  p_store_id text, p_id uuid, p_expected_updated_at bigint
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_version bigint;
begin
  if auth.uid() is null or not coalesce(public.can_manage_store(p_store_id), false)
    or not coalesce(public.can_write_store(p_store_id), false) then
    raise exception 'Store access denied' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_store_id, 0));
  select coalesce(updated_at, 0) into v_version from public.dishes
    where store_id = p_store_id and id = p_id for update;
  if not found or p_expected_updated_at is null or v_version <> p_expected_updated_at then
    raise exception 'Item changed or was removed. Refresh and review.' using errcode = '40001';
  end if;
  delete from public.dishes where store_id = p_store_id and id = p_id;
  if not found then raise exception 'Item was not deleted' using errcode = '42501'; end if;
  return true;
end $$;
revoke all on function public.ndjc_delete_catalog_item(text,uuid,bigint) from public, anon;
grant execute on function public.ndjc_delete_catalog_item(text,uuid,bigint) to authenticated;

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
    if v_category.name is distinct from btrim(p_expected_name) and not exists (
      select 1 from jsonb_each_text(v_category.name_i18n) t where t.value = btrim(p_expected_name)
    ) then
      raise exception 'Category changed. Refresh and try again.' using errcode = '40001';
    end if;
    if p_action = 'rename' then
      update public.categories set name = v_name, name_i18n = coalesce((
        select jsonb_object_agg(t.key, case when t.value = btrim(p_expected_name) then v_name else t.value end)
        from jsonb_each_text(v_category.name_i18n) t
      ), '{}'::jsonb) || jsonb_build_object('default', v_name)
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
