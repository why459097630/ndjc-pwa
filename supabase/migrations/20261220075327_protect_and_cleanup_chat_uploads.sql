-- Allow an uploader to remove only their own recent, unreferenced chat uploads.
-- Existing merchant deletion remains subject to the reference protection below.
create policy ndjc_remove_recent_own_chat_upload
on storage.objects
for delete to authenticated
using (
  bucket_id = 'chat-images'
  and owner_id = (select auth.uid())::text
  and created_at > now() - interval '15 minutes'
  and public.can_write_store((storage.foldername(name))[1])
  and (
    public.can_chat_public_store((storage.foldername(name))[1], (storage.foldername(name))[2])
    or public.can_manage_store((storage.foldername(name))[1])
  )
);

create policy ndjc_keep_referenced_chat_images
on storage.objects
as restrictive
for delete to authenticated
using (
  bucket_id <> 'chat-images'
  or not exists (
    select 1 from public.chat_messages m
    where m.store_id = (storage.foldername(storage.objects.name))[1]
      and strpos(concat_ws(' ', m.image_urls::text, m.content::text, m.text, m.body), storage.objects.name) > 0
  )
);
