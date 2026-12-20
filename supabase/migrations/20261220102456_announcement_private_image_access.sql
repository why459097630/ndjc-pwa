-- Public URLs remain stable identifiers. Storage downloads require signed URLs.
-- Existing bucket must be empty before changing its visibility.
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'announcement-images') then
    raise exception 'Announcement images exist; migrate legacy public URLs before making the bucket private';
  end if;
end $$;

update storage.buckets set public = false where id = 'announcement-images';

drop policy if exists announcement_images_public_read on storage.objects;
create policy announcement_images_read_linked on storage.objects for select
using (
  bucket_id = 'announcement-images' and (
    public.can_manage_store((storage.foldername(name))[1])
    or (
      public.can_read_public_store((storage.foldername(name))[1])
      and exists (
        select 1 from public.announcements a
        where a.store_id = (storage.foldername(name))[1] and a.status = 'published'
          and (
            right(a.cover_url, length('/' || name)) = '/' || name
            or exists (
              select 1 from jsonb_each_text(coalesce(a.cover_image_variants, '{}'::jsonb)) v
              where right(v.value, length('/' || name)) = '/' || name
            )
          )
      )
    )
  )
);

-- Published and draft references must survive accidental deletion.
create policy announcement_images_keep_references on storage.objects as restrictive for delete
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
);
