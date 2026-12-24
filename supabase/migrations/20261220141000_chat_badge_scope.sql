-- Count unread conversations across the store, independently of the visible thread page.
create or replace function public.ndjc_merchant_chat_badge(p_store_id text)
returns bigint language plpgsql stable security invoker set search_path = '' as $$
declare total bigint;
begin
  if not coalesce(public.can_manage_store(p_store_id), false) then
    raise exception 'Chat access denied' using errcode = '42501';
  end if;
  select count(distinct m.conversation_id) into total from public.chat_messages m
  where m.store_id = p_store_id and m.role = 'client' and m.is_read = false;
  return total;
end $$;
revoke all on function public.ndjc_merchant_chat_badge(text) from public, anon;
grant execute on function public.ndjc_merchant_chat_badge(text) to authenticated;
