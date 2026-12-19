create or replace function public.ndjc_mark_visible_chat_messages_read(
  p_store_id text, p_conversation_id text, p_client_id text,
  p_as_merchant boolean, p_message_ids text[]
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if p_store_id is null or p_conversation_id is null or p_client_id is null
     or p_as_merchant is null or coalesce(cardinality(p_message_ids), 0) not between 1 and 100
     or not coalesce(public.can_write_store(p_store_id), false)
     or not exists (
       select 1 from public.chat_conversations c
       where c.store_id = p_store_id and c.conversation_id = p_conversation_id and c.client_id = p_client_id
     )
  then return -1; end if;
  if p_as_merchant then
    if not coalesce(public.can_manage_store(p_store_id), false) then return -1; end if;
  else
    if not coalesce(public.can_chat_public_store(p_store_id, p_client_id), false) then return -1; end if;
  end if;

  update public.chat_messages m
  set is_read = true, read_at = coalesce(m.read_at, now())
  where m.store_id = p_store_id and m.conversation_id = p_conversation_id
    and m.client_id = p_client_id and m.id = any(p_message_ids)
    and m.role = case when p_as_merchant then 'client' else 'merchant' end
    and (not coalesce(m.is_read, false) or m.read_at is null);
  get diagnostics v_count = row_count;
  return v_count;
end
$$;
revoke all on function public.ndjc_mark_visible_chat_messages_read(text,text,text,boolean,text[]) from public, anon;
grant execute on function public.ndjc_mark_visible_chat_messages_read(text,text,text,boolean,text[]) to authenticated, service_role;
