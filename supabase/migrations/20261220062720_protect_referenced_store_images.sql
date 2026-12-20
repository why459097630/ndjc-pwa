-- Storage deletes must not remove objects still used by the current store profile.
-- Existing permissive policies continue to enforce merchant ownership and write status.
create policy ndjc_keep_referenced_store_profile_images
on storage.objects
as restrictive
for delete
to authenticated
using (
  bucket_id <> 'store-images'
  or not exists (
    select 1
    from public.store_profiles p
    where p.store_id = (storage.foldername(storage.objects.name))[1]
      and strpos(
        concat_ws(' ', p.logo_url, p.cover_url, p.logo_image_variants::text, p.cover_image_variants::text),
        storage.objects.name
      ) > 0
  )
);
