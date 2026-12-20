-- Fail safely if historical rows cannot satisfy the new constraints.
create unique index if not exists uq_categories_store_normalized_name
  on public.categories(store_id, (lower(btrim(name))));
alter table public.categories add constraint uq_categories_store_id_id unique (store_id, id);

alter table public.dishes drop constraint if exists dishes_category_id_fkey;
alter table public.dishes add constraint dishes_store_category_fkey
  foreign key (store_id, category_id) references public.categories(store_id, id)
  on delete set null (category_id);

alter table public.dish_images drop constraint if exists dish_images_dish_id_fkey;
alter table public.dish_images alter column dish_id set not null;
alter table public.dish_images add constraint dish_images_store_dish_fkey
  foreign key (store_id, dish_id) references public.dishes(store_id, id) on delete cascade;

drop policy if exists "pwa scoped read dish_images" on public.dish_images;
create policy "pwa scoped read dish_images" on public.dish_images for select
  using (
    public.can_manage_store(store_id)
    or (
      public.can_read_public_store(store_id)
      and exists (
        select 1 from public.dishes d
        where d.id = dish_images.dish_id and d.store_id = dish_images.store_id
          and not coalesce(d.hidden, false)
      )
    )
  );

-- A concurrent direct category creation may win the unique-index race.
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

  -- Share the category ordering lock used by ndjc_reorder_categories.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_store_id, 0));
  select c.id into v_category_id from public.categories c
    where c.store_id = p_store_id and lower(btrim(c.name)) = lower(v_category_name)
    order by c.created_at nulls last, c.id limit 1;
  if v_category_id is null then
    insert into public.categories(id, store_id, name, name_i18n, sort_order)
    select gen_random_uuid(), p_store_id, v_category_name, jsonb_build_object('default', v_category_name),
      coalesce(max(c.sort_order), 0) + 1 from public.categories c where c.store_id = p_store_id
    on conflict (store_id, (lower(btrim(name)))) do nothing
    returning id into v_category_id;
    if v_category_id is null then
      select c.id into v_category_id from public.categories c
        where c.store_id = p_store_id and lower(btrim(c.name)) = lower(v_category_name);
      if v_category_id is null then
        raise exception 'Category changed. Retry save.' using errcode = '40001';
      end if;
    end if;
  end if;

  insert into public.dishes(
    id, store_id, name, name_i18n, description, description_i18n, category_id,
    price, discount_price, booking_duration_minutes, recommended, sold_out, hidden,
    image_url, image_variants, tags, click_count, updated_at
  ) values (
    v_id, p_store_id, v_name, coalesce(p_dish->'name_i18n', jsonb_build_object('default', v_name)),
    v_description, coalesce(p_dish->'description_i18n', jsonb_build_object('default', v_description)), v_category_id,
    v_price, v_discount, v_duration, coalesce((p_dish->>'recommended')::boolean, false),
    coalesce((p_dish->>'sold_out')::boolean, false), coalesce((p_dish->>'hidden')::boolean, false),
    btrim(p_image_urls[1]), p_dish->'image_variants', coalesce(p_dish->'tags', '[]'::jsonb),
    0, coalesce((p_dish->>'updated_at')::bigint, (extract(epoch from now()) * 1000)::bigint)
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
