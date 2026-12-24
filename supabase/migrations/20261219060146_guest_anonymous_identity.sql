-- Guest IDs are Supabase Auth user IDs. Request headers select a store, never an identity.
create or replace function public.can_chat_public_store(p_store_id text, p_client_id text)
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(public.can_read_public_store(p_store_id), false)
    and p_client_id is not null
    and p_client_id = public.ndjc_current_client_id()
    and (
      (auth.uid()::text = p_client_id and coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true')
      -- Trusted Edge Functions verify the guest JWT before using the service role.
      or auth.role() = 'service_role'
    )
$$;

-- Push subscriptions are written through the authenticated Edge Function.
drop policy if exists push_devices_insert_public_announcement on public.push_devices;
drop policy if exists push_devices_insert_public_appointment_client on public.push_devices;
drop policy if exists push_devices_insert_public_chat_client on public.push_devices;
drop policy if exists push_devices_update_public_announcement on public.push_devices;
drop policy if exists push_devices_update_public_appointment_client on public.push_devices;
drop policy if exists push_devices_update_public_chat_client on public.push_devices;

-- A guest may only create messages in its own canonical conversation.
create policy guest_conversation_identity on public.chat_conversations as restrictive
  for all to authenticated
  using (coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
    or conversation_id = 'cloud:' || store_id || ':' || client_id)
  with check (coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
    or conversation_id = 'cloud:' || store_id || ':' || client_id);

create policy guest_message_identity on public.chat_messages as restrictive
  for all to authenticated
  using (coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
    or conversation_id = 'cloud:' || store_id || ':' || client_id)
  with check (coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
    or (conversation_id = 'cloud:' || store_id || ':' || client_id
      and lower(coalesce(sender_role, role, '')) in ('client','user','guest','visitor','merchant','admin')
      and (role is null or lower(role) in ('client','user','guest','visitor','merchant','admin'))));

-- Enforce the sender on inserts separately, while allowing guests to read merchant replies.
create policy guest_message_sender on public.chat_messages as restrictive
  for insert to authenticated
  with check (coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
    or (lower(coalesce(sender_role, role, '')) in ('client','user','guest','visitor')
      and (role is null or lower(role) in ('client','user','guest','visitor'))
      and (sender_id is null or sender_id = client_id)));

create policy guest_relay_identity on public.chat_relay as restrictive
  for all to authenticated
  using (coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
    or conversation_id = 'cloud:' || store_id || ':' || client_id)
  with check (coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
    or (conversation_id = 'cloud:' || store_id || ':' || client_id
      and from_role in ('client','user','guest','visitor')));

-- RLS filters rows. Limit the columns a guest can change on those rows as well.
create or replace function public.ndjc_guard_guest_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' or coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true' then
    return new;
  end if;
  if tg_table_name = 'appointment_requests' then
    if (to_jsonb(new) - array['status','cancelled_by','cancelled_at','updated_at'])
       is distinct from (to_jsonb(old) - array['status','cancelled_by','cancelled_at','updated_at'])
       or new.status <> 'cancelled' or new.cancelled_by is distinct from 'customer' then
      raise exception 'Guest booking update denied' using errcode = '42501';
    end if;
  elsif tg_table_name = 'chat_messages' then
    if (to_jsonb(new) - array['read_at']) is distinct from (to_jsonb(old) - array['read_at']) then
      raise exception 'Guest message update denied' using errcode = '42501';
    end if;
  elsif tg_table_name = 'chat_conversations' then
    if (to_jsonb(new) - array['updated_at','customer_name','customer_contact'])
       is distinct from (to_jsonb(old) - array['updated_at','customer_name','customer_contact']) then
      raise exception 'Guest conversation update denied' using errcode = '42501';
    end if;
  end if;
  return new;
end
$$;
create trigger zz_ndjc_guest_update before update on public.appointment_requests
  for each row execute function public.ndjc_guard_guest_update();
create trigger zz_ndjc_guest_update before update on public.chat_messages
  for each row execute function public.ndjc_guard_guest_update();
create trigger zz_ndjc_guest_update before update on public.chat_conversations
  for each row execute function public.ndjc_guard_guest_update();

-- This maintenance function deletes stale subscriptions across all stores.
revoke execute on function public.cleanup_push_devices(integer) from public, anon, authenticated;
grant execute on function public.cleanup_push_devices(integer) to service_role;

-- Global statistics maintenance is not a client operation.
revoke execute on function public.refresh_store_usage_stats() from public, anon, authenticated;
grant execute on function public.refresh_store_usage_stats() to service_role;
