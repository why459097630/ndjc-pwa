-- Localized catalog query overloads for new clients. Existing signatures remain available.
create or replace function public.ndjc_public_catalog_page(
  p_store_id text, p_category text, p_search text, p_tags text[],
  p_recommended boolean, p_on_sale boolean, p_min_price numeric, p_max_price numeric,
  p_sort text, p_limit integer, p_offset integer, p_language text
) returns setof public.dishes
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not coalesce(public.can_read_public_store(p_store_id), false) then
    raise exception 'Store unavailable' using errcode = '42501';
  end if;
  if p_sort is null or p_sort not in ('Default','PriceAsc','PriceDesc','NameAsc','NameDesc')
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
  cross join lateral (select coalesce(nullif(btrim(d.name_i18n->>p_language), ''),
      nullif(btrim(d.name_i18n->>'default'), ''), nullif(btrim(d.name_i18n->>'en'), ''),
      nullif(btrim(d.name_i18n->>'zh'), ''), d.name) as name) display
  where d.store_id = p_store_id and not coalesce(d.hidden, false)
    and (nullif(btrim(p_category), '') is null or exists (
      select 1 from public.categories c where c.store_id = d.store_id and c.id = d.category_id
        and (lower(btrim(c.name)) = lower(btrim(p_category)) or exists (
          select 1 from jsonb_each_text(c.name_i18n) t where lower(btrim(t.value)) = lower(btrim(p_category))
        ))
    ))
    and (nullif(btrim(p_search), '') is null or (strpos(lower(display.name), lower(btrim(p_search))) > 0 or strpos(lower(d.name), lower(btrim(p_search))) > 0))
    and (coalesce(cardinality(p_tags), 0) = 0 or coalesce(d.tags, '[]'::jsonb) @> to_jsonb(p_tags))
    and (not coalesce(p_recommended, false) or coalesce(d.recommended, false))
    and (not coalesce(p_on_sale, false) or coalesce(effective.discounted, false))
    and (p_min_price is null or effective.amount >= p_min_price)
    and (p_max_price is null or effective.amount <= p_max_price)
  order by
    case when p_sort = 'PriceAsc' then effective.amount end asc nulls last,
    case when p_sort = 'PriceDesc' then effective.amount end desc nulls last,
    case when p_sort = 'NameAsc' then display.name end asc nulls last,
    case when p_sort = 'NameDesc' then display.name end desc nulls last,
    d.created_at asc nulls last, d.id asc
  limit p_limit offset p_offset;
end $$;
revoke all on function public.ndjc_public_catalog_page(text,text,text,text[],boolean,boolean,numeric,numeric,text,integer,integer,text) from public;
grant execute on function public.ndjc_public_catalog_page(text,text,text,text[],boolean,boolean,numeric,numeric,text,integer,integer,text) to anon, authenticated;


-- Merchant-only catalog query. RLS continues to apply to every returned row.
create or replace function public.ndjc_admin_catalog_page(
  p_store_id text,
  p_category_name text,
  p_search text,
  p_recommended boolean,
  p_on_sale boolean,
  p_hidden boolean,
  p_min_price numeric,
  p_max_price numeric,
  p_sort text,
  p_limit integer,
  p_offset integer, p_language text
) returns setof public.dishes
language plpgsql stable security invoker set search_path = ''
as $$
begin
  if auth.uid() is null or not coalesce(public.can_manage_store(p_store_id), false) then
    raise exception 'Store access denied' using errcode = '42501';
  end if;
  if p_sort is null or p_sort not in ('Default', 'PriceAsc', 'PriceDesc', 'NameAsc', 'NameDesc')
    or p_limit is null or p_limit < 1 or p_limit > 200 or p_offset is null or p_offset < 0
    or (p_min_price is not null and p_min_price < 0)
    or (p_max_price is not null and p_max_price < 0)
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
  cross join lateral (select coalesce(nullif(btrim(d.name_i18n->>p_language), ''),
      nullif(btrim(d.name_i18n->>'default'), ''), nullif(btrim(d.name_i18n->>'en'), ''),
      nullif(btrim(d.name_i18n->>'zh'), ''), d.name) as name) display
  where d.store_id = p_store_id
    and (nullif(btrim(p_category_name), '') is null or exists (
      select 1 from public.categories c where c.id = d.category_id and c.store_id = d.store_id
        and lower(btrim(c.name)) = lower(btrim(p_category_name))
    ))
    and (nullif(btrim(p_search), '') is null or (strpos(lower(display.name), lower(btrim(p_search))) > 0 or strpos(lower(d.name), lower(btrim(p_search))) > 0))
    and (not coalesce(p_recommended, false) or coalesce(d.recommended, false))
    and (not coalesce(p_hidden, false) or coalesce(d.hidden, false))
    and (not coalesce(p_on_sale, false) or coalesce(effective.discounted, false))
    and (p_min_price is null or effective.amount >= p_min_price)
    and (p_max_price is null or effective.amount <= p_max_price)
  order by
    case when p_sort = 'PriceAsc' then effective.amount end asc nulls last,
    case when p_sort = 'PriceDesc' then effective.amount end desc nulls last,
    case when p_sort = 'NameAsc' then display.name end asc nulls last,
    case when p_sort = 'NameDesc' then display.name end desc nulls last,
    d.created_at asc nulls last, d.id asc
  limit p_limit offset p_offset;
end;
$$;
revoke all on function public.ndjc_admin_catalog_page(text,text,text,boolean,boolean,boolean,numeric,numeric,text,integer,integer,text) from public, anon;
grant execute on function public.ndjc_admin_catalog_page(text,text,text,boolean,boolean,boolean,numeric,numeric,text,integer,integer,text) to authenticated;
