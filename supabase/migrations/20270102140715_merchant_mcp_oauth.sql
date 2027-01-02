-- OAuth credentials are accessible only to the MCP server using the service role.
create table public.ndjc_mcp_clients (
  id text primary key,
  name text not null,
  redirect_uris text[] not null,
  secret_hash text,
  created_at timestamptz not null default now()
);
create table public.ndjc_mcp_grants (
  id uuid primary key default gen_random_uuid(),
  client_id text not null references public.ndjc_mcp_clients(id),
  user_id uuid not null,
  redirect_uri text not null,
  challenge text not null,
  code_hash text unique,
  code_expires_at timestamptz,
  access_hash text unique,
  access_expires_at timestamptz,
  refresh_hash text unique,
  refresh_expires_at timestamptz,
  session_cipher text not null,
  session_expires_at timestamptz not null,
  lease_id text,
  lease_until timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.ndjc_mcp_grants(user_id);
alter table public.ndjc_mcp_clients enable row level security;
alter table public.ndjc_mcp_grants enable row level security;
revoke all on public.ndjc_mcp_clients, public.ndjc_mcp_grants from public, anon, authenticated;
grant all on public.ndjc_mcp_clients, public.ndjc_mcp_grants to service_role;

-- A single refresh worker may rotate the underlying Supabase session at a time.
create function public.ndjc_mcp_claim_refresh(p_hash text, p_client text, p_lease text)
returns setof public.ndjc_mcp_grants language sql security definer set search_path = '' as $$
  update public.ndjc_mcp_grants
     set lease_id = p_lease, lease_until = now() + interval '45 seconds'
   where refresh_hash = p_hash and client_id = p_client and revoked_at is null
     and refresh_expires_at > now() and (lease_until is null or lease_until < now())
  returning *;
$$;
revoke all on function public.ndjc_mcp_claim_refresh(text,text,text) from public, anon, authenticated;
grant execute on function public.ndjc_mcp_claim_refresh(text,text,text) to service_role;
