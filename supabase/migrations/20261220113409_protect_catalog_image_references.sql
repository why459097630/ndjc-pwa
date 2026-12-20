-- Storage cleanup must preserve images used by other records, including chat and bookings.
create or replace function public.ndjc_catalog_image_is_referenced(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_name is null or p_name = '' or auth.uid() is null
     or not coalesce(public.can_manage_store((storage.foldername(p_name))[1]), false)
     or not coalesce(public.can_write_store((storage.foldername(p_name))[1]), false) then
    return true;
  end if;

  return exists (
    select 1 from public.dishes d
    where strpos(concat_ws(' ', d.image_url, d.image_variants::text), p_name) > 0
  ) or exists (
    select 1 from public.dish_images i where strpos(i.image_url, p_name) > 0
  ) or exists (
    select 1 from public.chat_messages m
    where strpos(concat_ws(' ', m.image_urls::text, m.content::text, m.text, m.plain_text, m.body), p_name) > 0
  ) or exists (
    select 1 from public.appointment_requests a where strpos(a.source_image_url_snapshot, p_name) > 0
  ) or exists (
    select 1 from public.announcements a
    where strpos(concat_ws(' ', a.cover_url, a.cover_image_variants::text), p_name) > 0
  ) or exists (
    select 1 from public.store_profiles p
    where strpos(concat_ws(' ', p.logo_url, p.cover_url, p.logo_image_variants::text, p.cover_image_variants::text), p_name) > 0
  ) or exists (
    select 1 from public.store_pwa_profiles p where strpos(p.display_logo_url, p_name) > 0
  );
end;
$$;

revoke all on function public.ndjc_catalog_image_is_referenced(text) from public, anon;
grant execute on function public.ndjc_catalog_image_is_referenced(text) to authenticated;

-- Existing permissive policies still enforce ownership and write access.
create policy ndjc_keep_referenced_catalog_images
on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'dish-images' or not public.ndjc_catalog_image_is_referenced(name));

create policy ndjc_prevent_overwriting_referenced_catalog_images
on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'dish-images' or not public.ndjc_catalog_image_is_referenced(name))
with check (bucket_id <> 'dish-images' or not public.ndjc_catalog_image_is_referenced(name));
