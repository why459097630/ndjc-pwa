-- Keep canonical image references in catalog and booking rows. Storage reads
-- require an authorized store membership, a published catalog reference, or
-- the guest's own server-captured booking snapshot.
do $$
begin
  if exists (
    select 1 from storage.objects o
    where o.bucket_id = 'dish-images'
      and (position('/' in o.name) = 0 or not exists (
        select 1 from public.stores s where s.store_id = split_part(o.name, '/', 1)
      ))
  ) then
    raise exception 'Unscoped dish image objects require review before making the bucket private';
  end if;
end $$;

create or replace function public.ndjc_can_read_catalog_object(p_name text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    p_name is not null and position('/' in p_name) > 1 and (
      public.can_manage_store(split_part(p_name, '/', 1))
      or (
        public.can_read_public_store(split_part(p_name, '/', 1))
        and (
          exists (
            select 1 from public.dishes d
            where d.store_id = split_part(p_name, '/', 1) and not coalesce(d.hidden, false)
              and (
                right(d.image_url, length('/' || p_name)) = '/' || p_name
                or exists (
                  select 1 from jsonb_path_query(coalesce(d.image_variants, '{}'::jsonb), '$.**') v
                  where jsonb_typeof(v) = 'string'
                    and right(v #>> '{}', length('/' || p_name)) = '/' || p_name
                )
                or exists (
                  select 1 from public.dish_images i
                  where i.store_id = d.store_id and i.dish_id = d.id
                    and right(i.image_url, length('/' || p_name)) = '/' || p_name
                )
              )
          )
          or exists (
            select 1 from public.appointment_requests b
            where b.store_id = split_part(p_name, '/', 1)
              and public.can_chat_public_store(b.store_id, b.client_id)
              and right(b.source_image_url_snapshot, length('/' || p_name)) = '/' || p_name
          )
        )
      )
    ), false
  )
$$;

revoke all on function public.ndjc_can_read_catalog_object(text) from public;
grant execute on function public.ndjc_can_read_catalog_object(text) to anon, authenticated, service_role;

drop policy if exists dish_images_public_read on storage.objects;
create policy dish_images_read_linked on storage.objects for select to anon, authenticated
using (bucket_id = 'dish-images' and public.ndjc_can_read_catalog_object(name));

update storage.buckets set public = false where id = 'dish-images';
