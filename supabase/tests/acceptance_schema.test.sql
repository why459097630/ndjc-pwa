-- Run with supabase test db against a fully provisioned local or isolated test database.
-- Structural checks do not establish that policies enforce cross-tenant isolation.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

-- BEGIN ACCEPTANCE CHECKS
with expected(table_name) as (
  values ('stores'), ('store_memberships'), ('dishes'), ('categories'),
    ('announcements'), ('appointment_requests'), ('chat_conversations'),
    ('chat_messages'), ('push_devices'), ('store_employees'), ('store_pwa_profiles')
), checks as (
  select 'RLS enabled: ' || e.table_name as description,
    coalesce(c.relrowsecurity, false) as passed
  from expected e
  left join pg_namespace n on n.nspname = 'public'
  left join pg_class c on c.relnamespace = n.oid and c.relname = e.table_name and c.relkind = 'r'
  union all
  select 'Column exists: ' || e.table_name || '.' || e.column_name,
    exists (select 1 from information_schema.columns c where c.table_schema = 'public'
      and c.table_name = e.table_name and c.column_name = e.column_name)
  from (values ('announcements','status'), ('announcements','store_id'),
    ('appointment_requests','employee_id'), ('appointment_requests','status'),
    ('appointment_requests','store_id'), ('chat_messages','conversation_id'),
    ('chat_messages','store_id'), ('push_devices','store_id')) e(table_name, column_name)
)
select ok(passed, description) from checks order by description;
-- END ACCEPTANCE CHECKS

select * from finish();
rollback;
