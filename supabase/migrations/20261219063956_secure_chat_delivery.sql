-- Claims are made only by the push Edge Function using the service role.
create table public.chat_push_deliveries (
  message_id text primary key references public.chat_messages(id) on delete cascade,
  claimed_at timestamptz not null default now()
);
alter table public.chat_push_deliveries enable row level security;
revoke all on public.chat_push_deliveries from public, anon, authenticated;
grant select, insert, delete on public.chat_push_deliveries to service_role;
