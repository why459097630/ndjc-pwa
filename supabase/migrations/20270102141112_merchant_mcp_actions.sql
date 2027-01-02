create table public.ndjc_mcp_actions (
  id uuid primary key default gen_random_uuid(),
  grant_id uuid not null references public.ndjc_mcp_grants(id),
  user_id uuid not null,
  store_id text not null,
  operation text not null,
  arguments_cipher text not null,
  state text not null default 'pending' check (state in ('pending','running','done','failed')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.ndjc_mcp_actions enable row level security;
revoke all on public.ndjc_mcp_actions from public, anon, authenticated;
grant all on public.ndjc_mcp_actions to service_role;
