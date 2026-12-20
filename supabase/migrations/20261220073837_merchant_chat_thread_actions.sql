-- Change only the merchant fields involved in each action. RLS remains in force.
create or replace function public.ndjc_merchant_chat_thread_action(
  p_store_id text, p_conversation_id text, p_action text, p_alias text default null
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  v_result jsonb;
  v_now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if not coalesce(public.can_manage_store(p_store_id), false)
     or not coalesce(public.can_write_store(p_store_id), false) then
    raise insufficient_privilege using message = 'Merchant access required';
  end if;
  if not exists (
    select 1 from public.chat_conversations c
    where c.store_id = p_store_id and c.conversation_id = p_conversation_id
  ) then
    raise invalid_parameter_value using message = 'Conversation unavailable';
  end if;
  if p_action = 'rename' then
    if nullif(btrim(p_alias), '') is null then
      raise invalid_parameter_value using message = 'Name required';
    end if;
    insert into public.chat_thread_meta as t (store_id, conversation_id, merchant_alias)
    values (p_store_id, p_conversation_id, btrim(p_alias))
    on conflict (store_id, conversation_id) do update
      set merchant_alias = excluded.merchant_alias, updated_at = now()
    returning to_jsonb(t) into v_result;
  elsif p_action = 'archive' then
    insert into public.chat_thread_meta as t
      (store_id, conversation_id, merchant_archived, merchant_archived_at_ms)
    values (p_store_id, p_conversation_id, true, v_now_ms)
    on conflict (store_id, conversation_id) do update
      set merchant_archived = true, merchant_archived_at_ms = excluded.merchant_archived_at_ms,
          updated_at = now()
    returning to_jsonb(t) into v_result;
  else
    raise invalid_parameter_value using message = 'Unknown action';
  end if;
  return v_result;
end;
$$;
revoke all on function public.ndjc_merchant_chat_thread_action(text,text,text,text) from public, anon;
grant execute on function public.ndjc_merchant_chat_thread_action(text,text,text,text) to authenticated, service_role;

-- The server insertion time avoids dependence on the visitor device clock.
create or replace function public.ndjc_refresh_archived_chat_threads(p_store_id text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not coalesce(public.can_manage_store(p_store_id), false)
     or not coalesce(public.can_write_store(p_store_id), false) then return 0; end if;
  update public.chat_thread_meta t set merchant_archived = false, updated_at = now()
  where t.store_id = p_store_id and t.merchant_archived = true
    and t.merchant_archived_at_ms > 0
    and exists (
      select 1 from public.chat_messages m
      where m.store_id = t.store_id and m.conversation_id = t.conversation_id
        and m.role = 'client'
        and coalesce(floor(extract(epoch from m.created_at) * 1000)::bigint, m.time_ms) > t.merchant_archived_at_ms
    );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.ndjc_refresh_archived_chat_threads(text) from public, anon;
grant execute on function public.ndjc_refresh_archived_chat_threads(text) to authenticated, service_role;
