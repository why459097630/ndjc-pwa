-- Keep chat storage policies confined to the chat bucket and the store lifecycle.
alter policy chat_images_public_read on storage.objects
to authenticated
using (
  bucket_id = 'chat-images'
  and (
    public.can_chat_public_store((storage.foldername(name))[1], (storage.foldername(name))[2])
    or public.can_manage_store((storage.foldername(name))[1])
  )
);

alter policy chat_images_insert_public_or_merchant on storage.objects
to authenticated
with check (
  bucket_id = 'chat-images'
  and public.can_write_store((storage.foldername(name))[1])
  and (
    public.can_chat_public_store((storage.foldername(name))[1], (storage.foldername(name))[2])
    or public.can_manage_store((storage.foldername(name))[1])
  )
);

alter policy chat_images_update_public_or_merchant on storage.objects
to authenticated
using (
  bucket_id = 'chat-images'
  and public.can_write_store((storage.foldername(name))[1])
  and (
    public.can_chat_public_store((storage.foldername(name))[1], (storage.foldername(name))[2])
    or public.can_manage_store((storage.foldername(name))[1])
  )
)
with check (
  bucket_id = 'chat-images'
  and public.can_write_store((storage.foldername(name))[1])
  and (
    public.can_chat_public_store((storage.foldername(name))[1], (storage.foldername(name))[2])
    or public.can_manage_store((storage.foldername(name))[1])
  )
);
