-- Public catalog reads are filtered before pagination. RLS remains in force.
create or replace function public.ndjc_public_catalog_page(
  p_store_id text, p_category text, p_search text, p_tags text[],
  p_recommended boolean, p_on_sale boolean, p_min_price numeric, p_max_price numeric,
  p_sort text, p_limit integer, p_offset integer
) returns setof public.dishes
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not coalesce(public.can_read_public_store(p_store_id), false) then
    raise exception 'Store unavailable' using errcode = '42501';
  end if;
  if p_sort not in ('Default','PriceAsc','PriceDesc','NameAsc','NameDesc')
    or p_limit is null or p_limit not between 1 and 200 or p_offset is null or p_offset < 0
    or (p_min_price is not null and (p_min_price < 0 or p_min_price::text in ('NaN','Infinity','-Infinity')))
    or (p_max_price is not null and (p_max_price < 0 or p_max_price::text in ('NaN','Infinity','-Infinity')))
    or (p_min_price is not null and p_max_price is not null and p_min_price > p_max_price) then
    raise exception 'Invalid catalog query' using errcode = '22023';
  end if;
  return query
  select d.* from public.dishes d
  cross join lateral (
    select case when d.discount_price > 0 and d.discount_price < d.price
      then d.discount_price else d.price end as amount,
      (d.discount_price > 0 and d.discount_price < d.price) as discounted
  ) effective
  where d.store_id = p_store_id and not coalesce(d.hidden, false)
    and (nullif(btrim(p_category), '') is null or exists (
      select 1 from public.categories c where c.store_id = d.store_id and c.id = d.category_id
        and (lower(btrim(c.name)) = lower(btrim(p_category)) or exists (
          select 1 from jsonb_each_text(c.name_i18n) t where lower(btrim(t.value)) = lower(btrim(p_category))
        ))
    ))
    and (nullif(btrim(p_search), '') is null or strpos(lower(d.name), lower(btrim(p_search))) > 0)
    and (coalesce(cardinality(p_tags), 0) = 0 or coalesce(d.tags, '[]'::jsonb) @> to_jsonb(p_tags))
    and (not coalesce(p_recommended, false) or coalesce(d.recommended, false))
    and (not coalesce(p_on_sale, false) or coalesce(effective.discounted, false))
    and (p_min_price is null or effective.amount >= p_min_price)
    and (p_max_price is null or effective.amount <= p_max_price)
  order by
    case when p_sort = 'PriceAsc' then effective.amount end asc nulls last,
    case when p_sort = 'PriceDesc' then effective.amount end desc nulls last,
    case when p_sort = 'NameAsc' then d.name end asc nulls last,
    case when p_sort = 'NameDesc' then d.name end desc nulls last,
    d.created_at asc nulls last, d.id asc
  limit p_limit offset p_offset;
end $$;
revoke all on function public.ndjc_public_catalog_page(text,text,text,text[],boolean,boolean,numeric,numeric,text,integer,integer) from public;
grant execute on function public.ndjc_public_catalog_page(text,text,text,text[],boolean,boolean,numeric,numeric,text,integer,integer) to anon, authenticated;

-- Aggregate filter metadata without transferring every product to the browser.
create or replace function public.ndjc_public_catalog_filters(p_store_id text)
returns table(category_id uuid, tags text[])
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not coalesce(public.can_read_public_store(p_store_id), false) then
    raise exception 'Store unavailable' using errcode = '42501';
  end if;
  return query
  select d.category_id, coalesce(array_agg(distinct tag.value) filter (where tag.value is not null), '{}'::text[])
  from public.dishes d
  left join lateral jsonb_array_elements_text(
    case when jsonb_typeof(d.tags) = 'array' then d.tags else '[]'::jsonb end
  ) tag(value) on true
  where d.store_id = p_store_id and not coalesce(d.hidden, false)
  group by d.category_id;
end $$;
revoke all on function public.ndjc_public_catalog_filters(text) from public;
grant execute on function public.ndjc_public_catalog_filters(text) to anon, authenticated;
