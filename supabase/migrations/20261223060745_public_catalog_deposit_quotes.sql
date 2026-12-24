-- Return public deposit quotes with the same catalog page, without changing the
-- existing catalog RPC or exposing payment account identifiers.
create function public.ndjc_public_catalog_with_deposits(
  p_store_id text, p_category text, p_search text, p_tags text[], p_recommended boolean,
  p_on_sale boolean, p_min_price numeric, p_max_price numeric, p_sort text,
  p_limit integer, p_offset integer, p_language text
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not coalesce(public.can_read_public_store(p_store_id), false) then
    raise exception 'Store unavailable' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(
    (to_jsonb(d) - 'ordinality') || jsonb_build_object('deposit_quote',
      coalesce(case when d.booking_deposit_required then ndjc_private.current_deposit(p_store_id, d.id) end,
        jsonb_build_object('required', false))) order by d.ordinality
  ), '[]'::jsonb) into result
  from public.ndjc_public_catalog_page(p_store_id, p_category, p_search, p_tags,
    p_recommended, p_on_sale, p_min_price, p_max_price, p_sort, p_limit, p_offset, p_language)
    with ordinality as d
  where d.store_id = p_store_id and not coalesce(d.hidden, false);
  return result;
end $$;
revoke all on function public.ndjc_public_catalog_with_deposits(text,text,text,text[],boolean,boolean,numeric,numeric,text,integer,integer,text) from public;
grant execute on function public.ndjc_public_catalog_with_deposits(text,text,text,text[],boolean,boolean,numeric,numeric,text,integer,integer,text) to anon, authenticated;
