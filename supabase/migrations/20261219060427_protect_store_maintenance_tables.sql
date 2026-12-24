-- These tables are maintained by trusted server processes only.
alter table public.store_id_counters enable row level security;
alter table public.store_usage_stats enable row level security;
revoke all on table public.store_id_counters, public.store_usage_stats from public, anon, authenticated;
grant all on table public.store_id_counters, public.store_usage_stats to service_role;
