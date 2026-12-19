-- The current PWA resolves existing public references into short-lived signed URLs.
alter policy chat_images_public_read on storage.objects to authenticated;
update storage.buckets set public = false where id = 'chat-images' and public = true;

-- These functions are used by triggers, never as client RPCs.
revoke all on function public.ndjc_assign_chat_customer_seq() from public, anon, authenticated;
revoke all on function public.ndjc_preserve_chat_customer_seq() from public, anon, authenticated;
