-- Existing announcement images are immutable while referenced by a draft or publication.
create policy announcement_images_keep_references_on_update on storage.objects
as restrictive for update
using (
  bucket_id <> 'announcement-images' or not exists (
    select 1 from public.announcements a
    where a.store_id = (storage.foldername(name))[1] and (
      right(a.cover_url, length('/' || name)) = '/' || name
      or exists (
        select 1 from jsonb_each_text(coalesce(a.cover_image_variants, '{}'::jsonb)) v
        where right(v.value, length('/' || name)) = '/' || name
      )
    )
  )
)
with check (
  bucket_id <> 'announcement-images' or not exists (
    select 1 from public.announcements a
    where a.store_id = (storage.foldername(name))[1] and (
      right(a.cover_url, length('/' || name)) = '/' || name
      or exists (
        select 1 from jsonb_each_text(coalesce(a.cover_image_variants, '{}'::jsonb)) v
        where right(v.value, length('/' || name)) = '/' || name
      )
    )
  )
);
