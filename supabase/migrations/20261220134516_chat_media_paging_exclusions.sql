create or replace function public.ndjc_chat_media_page(
  p_store_id text, p_client_id text, p_conversation_id text, p_merchant boolean,
  p_excluded_ids text[], p_limit integer, p_offset integer
) returns setof public.chat_messages
language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_merchant is null or
    (p_merchant and not coalesce(public.can_manage_store(p_store_id), false)) or
    (not p_merchant and (nullif(btrim(p_client_id), '') is null or
      not coalesce(public.can_chat_public_store(p_store_id, p_client_id), false))) then
    raise exception 'Chat access denied' using errcode = '42501';
  end if;
  if p_limit is null or p_limit not between 1 and 200 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid chat page' using errcode = '22023';
  end if;
  return query select m.* from public.chat_messages m
  where m.store_id = p_store_id and (p_merchant or m.client_id = p_client_id)
    and (p_conversation_id is null or m.conversation_id = p_conversation_id)
    and coalesce(m.has_images, false)
    and not (m.id = any(coalesce(p_excluded_ids, '{}'::text[])))
  order by m.time_ms desc nulls last, m.id desc
  limit p_limit offset p_offset;
end $$;
revoke all on function public.ndjc_chat_media_page(text,text,text,boolean,text[],integer,integer) from public;
grant execute on function public.ndjc_chat_media_page(text,text,text,boolean,text[],integer,integer) to anon, authenticated;
