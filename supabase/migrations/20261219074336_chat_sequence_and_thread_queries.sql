-- The existing unique index on (store_id, customer_seq) is retained.
create or replace function public.ndjc_assign_chat_customer_seq()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.store_id is null or btrim(new.store_id) = '' then
    raise exception 'Store is required' using errcode = '23502';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ndjc_chat_seq:' || new.store_id, 0));
  select coalesce(max(c.customer_seq), 0) + 1 into new.customer_seq
  from public.chat_conversations c where c.store_id = new.store_id;
  return new;
end
$$;

create or replace function public.ndjc_preserve_chat_customer_seq()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.customer_seq := old.customer_seq;
  return new;
end
$$;
create trigger ndjc_preserve_chat_customer_seq
before update of customer_seq on public.chat_conversations
for each row execute function public.ndjc_preserve_chat_customer_seq();

create index if not exists idx_chat_messages_store_conv_time_id
  on public.chat_messages(store_id, conversation_id, time_ms, id);
create index if not exists idx_chat_messages_unread_client
  on public.chat_messages(store_id, conversation_id)
  where role = 'client' and is_read = false;

create or replace function public.ndjc_chat_unread_counts(p_store_id text, p_conversation_ids text[])
returns table(conversation_id text, unread_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.can_manage_store(p_store_id), false)
     or coalesce(cardinality(p_conversation_ids), 0) > 300 then return; end if;
  return query
    select m.conversation_id, count(*)
    from public.chat_messages m
    where m.store_id = p_store_id and m.conversation_id = any(p_conversation_ids)
      and m.role = 'client' and m.is_read = false
    group by m.conversation_id;
end
$$;
revoke all on function public.ndjc_chat_unread_counts(text,text[]) from public, anon;
grant execute on function public.ndjc_chat_unread_counts(text,text[]) to authenticated, service_role;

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
        and m.role = 'client' and m.time_ms > t.merchant_archived_at_ms
    );
  get diagnostics v_count = row_count;
  return v_count;
end
$$;
revoke all on function public.ndjc_refresh_archived_chat_threads(text) from public, anon;
grant execute on function public.ndjc_refresh_archived_chat_threads(text) to authenticated, service_role;
