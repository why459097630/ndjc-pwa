-- These policies validate guest identity in addition to the existing scoped
-- access policies. As permissive policies they grant unrelated merchants
-- access to every chat row.
drop policy if exists guest_conversation_identity on public.chat_conversations;
create policy guest_conversation_identity on public.chat_conversations
as restrictive for all to authenticated
using (
  coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
  or conversation_id = 'cloud:' || store_id || ':' || client_id
)
with check (
  coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
  or conversation_id = 'cloud:' || store_id || ':' || client_id
);

drop policy if exists guest_message_identity on public.chat_messages;
create policy guest_message_identity on public.chat_messages
as restrictive for all to authenticated
using (
  coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
  or conversation_id = 'cloud:' || store_id || ':' || client_id
)
with check (
  coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
  or (
    conversation_id = 'cloud:' || store_id || ':' || client_id
    and lower(coalesce(sender_role, role, '')) in ('client','user','guest','visitor','merchant','admin')
    and (role is null or lower(role) in ('client','user','guest','visitor','merchant','admin'))
  )
);

drop policy if exists guest_message_sender on public.chat_messages;
create policy guest_message_sender on public.chat_messages
as restrictive for insert to authenticated
with check (
  coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
  or (
    lower(coalesce(sender_role, role, '')) in ('client','user','guest','visitor')
    and (role is null or lower(role) in ('client','user','guest','visitor'))
    and (sender_id is null or sender_id = client_id)
  )
);

drop policy if exists guest_relay_identity on public.chat_relay;
create policy guest_relay_identity on public.chat_relay
as restrictive for all to authenticated
using (
  coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
  or conversation_id = 'cloud:' || store_id || ':' || client_id
)
with check (
  coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
  or (
    conversation_id = 'cloud:' || store_id || ':' || client_id
    and from_role in ('client','user','guest','visitor')
  )
);
