-- Keep existing access policies and public/private settings unchanged.
-- Restrict new objects to the formats supported by the PWA.
do $$
begin
  if (select count(*) from storage.buckets where id in
      ('dish-images','store-images','announcement-images','chat-images')) <> 4 then
    raise exception 'Expected all four NDJC image buckets';
  end if;
  if exists (
    select 1 from storage.buckets
    where id in ('dish-images','store-images','announcement-images','chat-images')
      and ((file_size_limit is not null and file_size_limit <> 12582912)
        or (allowed_mime_types is not null and allowed_mime_types <> array['image/jpeg','image/png','image/webp']::text[]))
  ) then
    raise exception 'Existing image bucket restrictions differ; review before changing';
  end if;
  update storage.buckets
     set file_size_limit = 12582912,
         allowed_mime_types = array['image/jpeg','image/png','image/webp']::text[]
   where id in ('dish-images','store-images','announcement-images','chat-images');
end $$;
