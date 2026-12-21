create or replace function public.ndjc_save_deposit_amount(p_store_id text,p_dish_id uuid,p_amount integer,
  p_expected_version timestamptz) returns void language plpgsql set search_path = '' as $$
declare s public.booking_deposit_settings;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('deposit-settings:' || p_store_id,0));
  select * into s from public.booking_deposit_settings where store_id=p_store_id for update;
  if s.updated_at is distinct from p_expected_version or s.store_id is null then
    raise exception 'Deposit settings changed on another device' using errcode='40001';
  end if;
  if (p_amount is not null and p_amount not between 1 and 99999999) or not exists
    (select 1 from public.dishes where store_id=p_store_id and id=p_dish_id and (p_amount is null or booking_deposit_required)) then
    raise exception 'Invalid deposit amount or item' using errcode='22023';
  end if;
  if p_amount is null then
    delete from public.booking_deposit_services where store_id=p_store_id and dish_id=p_dish_id;
  else
    insert into public.booking_deposit_services(store_id,dish_id,amount_minor) values(p_store_id,p_dish_id,p_amount)
      on conflict(store_id,dish_id) do update set amount_minor=excluded.amount_minor;
  end if;
  update public.booking_deposit_settings set updated_at=now() where store_id=p_store_id;
end $$;
revoke all on function public.ndjc_save_deposit_amount(text,uuid,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.ndjc_save_deposit_amount(text,uuid,integer,timestamptz) to service_role;


drop function public.ndjc_deposit_items(text,text,integer,integer);
create function public.ndjc_deposit_items(p_store_id text,p_search text,p_offset integer,p_limit integer)
returns table(id uuid,name text,amount_minor integer,required boolean) language sql stable set search_path = '' as $$
  select d.id,d.name,s.amount_minor,d.booking_deposit_required from public.dishes d
  left join public.booking_deposit_services s on s.store_id=d.store_id and s.dish_id=d.id
  where d.store_id=p_store_id and (d.booking_deposit_required or s.amount_minor is not null)
    and (coalesce(p_search,'')='' or strpos(lower(d.name),lower(p_search))>0)
  order by d.name,d.id offset greatest(p_offset,0) limit least(greatest(p_limit,1),101)
$$;
revoke all on function public.ndjc_deposit_items(text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.ndjc_deposit_items(text,text,integer,integer) to service_role;
