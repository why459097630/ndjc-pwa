-- Search text literally and exclude locally hidden messages before applying the page.
create or replace function public.ndjc_chat_message_search_page(
  p_store_id text, p_client_id text, p_conversation_id text, p_merchant boolean,
  p_keyword text, p_excluded_ids text[], p_limit integer, p_offset integer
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
  if nullif(btrim(p_keyword), '') is null then return; end if;
  return query select m.* from public.chat_messages m
  where m.store_id = p_store_id
    and (p_merchant or m.client_id = p_client_id)
    and (p_conversation_id is null or m.conversation_id = p_conversation_id)
    and not (m.id = any(coalesce(p_excluded_ids, '{}'::text[])))
    and strpos(lower(coalesce(m.plain_text, '')), lower(btrim(p_keyword))) > 0
  order by m.time_ms desc nulls last, m.id desc
  limit p_limit offset p_offset;
end $$;
revoke all on function public.ndjc_chat_message_search_page(text,text,text,boolean,text,text[],integer,integer) from public;
grant execute on function public.ndjc_chat_message_search_page(text,text,text,boolean,text,text[],integer,integer) to anon, authenticated;

-- Merchant conversation names are matched literally, including wildcard characters.
create or replace function public.ndjc_chat_thread_search_page(
  p_store_id text, p_keyword text, p_customer_seq text, p_limit integer, p_offset integer
) returns setof public.chat_thread_summaries
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not coalesce(public.can_manage_store(p_store_id), false) then
    raise exception 'Chat access denied' using errcode = '42501';
  end if;
  if p_limit is null or p_limit not between 1 and 200 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid chat page' using errcode = '22023';
  end if;
  if nullif(btrim(p_keyword), '') is null then return; end if;
  return query select t.* from public.chat_thread_summaries t
  where t.store_id = p_store_id and (
    strpos(lower(coalesce(t.merchant_alias, '')), lower(btrim(p_keyword))) > 0 or
    strpos(lower(coalesce(t.display_name, '')), lower(btrim(p_keyword))) > 0 or
    (p_customer_seq is not null and t.customer_seq::text = p_customer_seq)
  )
  order by t.last_message_at desc nulls last, t.conversation_id desc
  limit p_limit offset p_offset;
end $$;
revoke all on function public.ndjc_chat_thread_search_page(text,text,text,integer,integer) from public, anon;
grant execute on function public.ndjc_chat_thread_search_page(text,text,text,integer,integer) to authenticated;
