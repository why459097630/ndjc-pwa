-- NDJC Showcase 云端收口 SQL v1.6-i18n
-- 依据《NDJC 云端契约 v1.6（PWA 商家账号正式版 + 多语言字段收口）》生成
-- 用途：把 Supabase 数据库 schema + RLS 收到以下真实业务边界，并将展示文案字段统一为“默认字段 + i18n jsonb”结构
--
-- =========================
-- NDJC 核心云端隔离原则
-- =========================
-- 一个 App / 一个商户入口 / 一个 store_id。
-- store_id 是商户数据边界。
-- client_id 是同一个 store_id 下的游客 / 客户边界。
-- auth.uid() + store_memberships 是商家管理权限边界。
--
-- 所有业务数据必须按 store_id 隔离。
-- 不同 store_id 之间不能互相读取、写入、更新、删除。
--
-- 游客浏览：
-- 只能读取当前 App 绑定 store_id 的公开数据。
--
-- 游客聊天：
-- 只能读写当前 store_id + 当前 client_id 的聊天数据。
--
-- 游客预约：
-- 只能读写当前 store_id + 当前 client_id 的预约请求。
--
-- 商家后台：
-- 商家登录后，必须在 store_memberships 里绑定当前 store_id，
-- 才能管理这个 store_id 的商品、公告、店铺资料、预约、聊天。
--
-- 平台后台：
-- 使用 service_role / 平台管理后台，不走普通 anon 规则。
--
-- PWA / APK 每个云端请求必须携带：
-- X-NDJC-Store-Id: 当前 App 绑定的 store_id
--
-- 游客相关请求还必须携带：
-- X-NDJC-Client-Id: 当前游客 client_id
--
-- SQL 基线不写死任何具体商户 store_id。
-- 每个 App 的 store_id 由生成器写入 assembly.storeId。
-- RLS 只通过 request.headers 里的 x-ndjc-store-id / x-ndjc-client-id 与数据行 store_id / client_id 做隔离判断。
--
-- =========================
-- 多语言字段收口原则
-- =========================
-- 展示给用户看的商家配置内容统一使用“默认字段 + i18n jsonb”：
-- categories：name + name_i18n
-- dishes：name + name_i18n，description + description_i18n
-- store_profiles：title/subtitle/description/address/hours/business_status + 对应 *_i18n
-- announcements：title/title_i18n，body/body_i18n
--
-- 用户原始输入内容不做 i18n 拆分：
-- chat_messages、appointment_requests、push_devices、merchant_sessions、store_memberships、leads 等继续使用原业务字段。
--
-- 本脚本会对旧字段执行迁移与清理：
-- name_zh / name_en 会迁移到 name / name_i18n 后删除。
-- description_zh / description_en 会迁移到 description / description_i18n 后删除。
--
-- 执行前说明
-- A. 本脚本实现并依赖 public.can_manage_store(store_id)
-- B. 本脚本新增 public.ndjc_request_headers() / public.ndjc_current_store_id() / public.ndjc_current_client_id()
--    以及 public.can_read_public_store(store_id) / public.can_chat_public_store(store_id, client_id)
-- C. 运行时正式方案：App 请求头必须携带 X-NDJC-Store-Id / X-NDJC-Client-Id
--    数据库侧通过 request.headers 读取，并按小写 header key 解析
-- D. ndjc.store_id / ndjc.client_id 仅保留为 SQL Editor 手工校验、旧数据回填与非 HTTP 执行上下文兜底
-- E. 商家密码、登录 token、刷新 token 由 Supabase Auth 管理，不进入业务表
-- F. 本脚本同时包含 create table、alter table、update、drop column，用于新库建表与旧库结构升级
-- G. 当前阶段优先适配 PWA；APK 端如果仍读取 name_zh / name_en / description_zh / description_en，需要后续单独同步
-- H. 建议先在测试库执行，再上正式库

begin;

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- pg_cron 属于可选运维扩展，不在主基线里强制创建。
-- 如果当前 Supabase 项目支持 pg_cron，可由平台管理员单独执行：
-- create extension if not exists pg_cron;
-- 如果不支持 pg_cron，脚本后面的 cron.schedule 段会降级为 notice，
-- 由外部调度器定时执行 sync_store_lifecycle() / cleanup_push_devices(30)。

-- =========================
-- 0. 运行时参数 / 旧数据回填参数
-- =========================
-- 当前脚本不写死任何具体商户 store_id。
-- 正式运行时，App / PWA / APK 通过请求头传入：
-- X-NDJC-Store-Id:  当前 App 绑定的 store_id
-- X-NDJC-Client-Id: 当前游客 client_id
--
-- ndjc.store_id 只用于 SQL Editor 手工排查或旧数据回填。
-- 如果需要手工回填旧数据，可以在执行本脚本前临时设置：
-- select set_config('ndjc.store_id', 'store_showcase_paid_000023', false);
-- 如果未设置 ndjc.store_id，本脚本会跳过旧数据 store_id 回填，不会报错。
do $$
begin
  if nullif(btrim(current_setting('ndjc.store_id', true)), '') is null then
    raise notice 'ndjc.store_id is not set. Store-id backfill for legacy rows will be skipped.';
  end if;
end $$;

-- 游客 chat 的第二锚点：client_id（仅作 SQL Editor 手工校验兜底）
do $$
begin
  if current_setting('ndjc.client_id', true) is null then
    perform set_config('ndjc.client_id', '', false);
  end if;
end $$;

-- =========================
-- 0.1 RLS helper functions
-- =========================
create or replace function public.ndjc_migration_store_id()
returns text
language sql
stable
as $$
  select nullif(btrim(current_setting('ndjc.store_id', true)), '')
$$;

comment on function public.ndjc_migration_store_id() is
'仅用于 SQL Editor 手工排查与旧数据回填；正式运行时不使用，不得写死具体商户 ID。';
create or replace function public.ndjc_request_headers()
returns json
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json
$$;

create or replace function public.ndjc_current_store_id()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(btrim(public.ndjc_request_headers()->>'x-ndjc-store-id'), ''),
    nullif(btrim(current_setting('ndjc.store_id', true)), '')
  )
$$;

create or replace function public.ndjc_current_client_id()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(btrim(public.ndjc_request_headers()->>'x-ndjc-client-id'), ''),
    nullif(btrim(current_setting('ndjc.client_id', true)), '')
  )
$$;

create or replace function public.can_read_public_store(p_store_id text)
returns boolean
language sql
stable
as $$
  select
    p_store_id is not null
    and public.ndjc_current_store_id() is not null
    and p_store_id = public.ndjc_current_store_id()
$$;

create or replace function public.can_chat_public_store(p_store_id text, p_client_id text)
returns boolean
language sql
stable
as $$
  select
    public.can_read_public_store(p_store_id)
    and p_client_id is not null
    and public.ndjc_current_client_id() is not null
    and p_client_id = public.ndjc_current_client_id()
$$;

comment on function public.ndjc_request_headers() is
'返回当前 HTTP 请求头 JSON；正式运行时从这里解析 x-ndjc-store-id 与 x-ndjc-client-id。';

comment on function public.ndjc_current_store_id() is
'优先从 request.headers 的 x-ndjc-store-id 读取当前 store_id；若非 HTTP 上下文则回退到 ndjc.store_id。';

comment on function public.ndjc_current_client_id() is
'优先从 request.headers 的 x-ndjc-client-id 读取当前 client_id；若非 HTTP 上下文则回退到 ndjc.client_id。';

comment on function public.can_read_public_store(text) is
'游客公开展示表 RLS：只允许读取当前请求或当前项目绑定的 store_id。';

comment on function public.can_chat_public_store(text, text) is
'游客 chat 表 RLS：必须同时命中当前 store_id 与当前 client_id。';

create or replace function public.ndjc_mark_merchant_messages_read(
  p_store_id text,
  p_conversation_id text,
  p_client_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer := 0;
begin
  if p_store_id is null or btrim(p_store_id) = '' then
    return 0;
  end if;

  if p_conversation_id is null or btrim(p_conversation_id) = '' then
    return 0;
  end if;

  if p_client_id is null or btrim(p_client_id) = '' then
    return 0;
  end if;

  if not public.can_chat_public_store(p_store_id, p_client_id) then
    return 0;
  end if;

  update public.chat_messages
  set is_read = true
  where store_id = p_store_id
    and conversation_id = p_conversation_id
    and client_id = p_client_id
    and lower(coalesce(role, '')) = 'merchant'
    and coalesce(is_read, false) = false;

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

grant execute on function public.ndjc_mark_merchant_messages_read(text, text, text) to anon, authenticated;

comment on function public.ndjc_mark_merchant_messages_read(text, text, text) is
'游客侧已读回执专用 RPC：仅允许当前请求头命中的 store_id + client_id 把本会话内 merchant 消息标记为已读。';

create or replace function public.ndjc_mark_merchant_messages_read_by_client(
  p_store_id text,
  p_client_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer := 0;
begin
  if p_store_id is null or btrim(p_store_id) = '' then
    return 0;
  end if;

  if p_client_id is null or btrim(p_client_id) = '' then
    return 0;
  end if;

  if not public.can_chat_public_store(p_store_id, p_client_id) then
    return 0;
  end if;

  update public.chat_messages
  set is_read = true
  where store_id = p_store_id
    and client_id = p_client_id
    and lower(coalesce(role, '')) = 'merchant'
    and coalesce(is_read, false) = false;

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

grant execute on function public.ndjc_mark_merchant_messages_read_by_client(text, text) to anon, authenticated;

comment on function public.ndjc_mark_merchant_messages_read_by_client(text, text) is
'游客侧已读回执专用 RPC：仅允许当前请求头命中的 store_id + client_id 把该游客所有 merchant 未读消息标记为已读。';

-- =========================
-- 0.2 Store lifecycle
-- =========================
create table if not exists public.stores (
  store_id text primary key,
  module_type text not null default 'showcase',
  plan_type text not null check (plan_type in ('trial', 'paid')),
  service_status text not null default 'active' check (service_status in ('active', 'read_only', 'deleted')),
  is_write_allowed boolean not null default true,
  service_start_at timestamptz not null default now(),
  service_end_at timestamptz,
  delete_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.stores is
'商户云端主表；一个 store_id 对应一个独立云端实例。trial 与 paid 为两个独立实例。';

comment on column public.stores.store_id is
'商户唯一根标识；例如 store_showcase_trial_000001 或 store_showcase_paid_000001。';

comment on column public.stores.module_type is
'逻辑模块类型；当前固定 showcase。';

comment on column public.stores.plan_type is
'套餐类型；trial / paid。';

comment on column public.stores.service_status is
'服务状态；active / read_only / deleted。';

comment on column public.stores.is_write_allowed is
'是否允许写入；只读期必须为 false。';

comment on column public.stores.service_start_at is
'服务开始时间。';

comment on column public.stores.service_end_at is
'服务到期时间；trial 7 天，paid 30 天。';

comment on column public.stores.delete_at is
'删库时间；trial 第 10 天，paid 第 60 天。';

create or replace function public.can_write_store(target_store_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.stores s
    where s.store_id = can_write_store.target_store_id
      and coalesce(s.is_write_allowed, false) = true
      and lower(coalesce(s.service_status, '')) = 'active'
      and (
        s.service_end_at is null
        or s.service_end_at > now()
      )
      and (
        s.delete_at is null
        or s.delete_at > now()
      )
  )
$$;

comment on function public.can_write_store(text) is
'当前 store_id 是否允许写入；trial 到第 7 天、paid 到第 30 天后必须返回 false；delete_at 到期后也必须返回 false。';

create or replace function public.sync_store_lifecycle()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
begin
  update public.stores
  set
    service_status = 'read_only',
    is_write_allowed = false
  where service_status <> 'deleted'
    and service_end_at is not null
    and service_end_at <= v_now
    and (
      lower(coalesce(service_status, '')) <> 'read_only'
      or coalesce(is_write_allowed, false) = true
    );

  delete from public.dish_images
  where dish_id in (
    select d.id
    from public.dishes d
    join public.stores s
      on s.store_id = d.store_id
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.chat_relay
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.chat_messages
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.chat_thread_meta
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.chat_conversations
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.push_devices
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.leads
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.appointment_requests
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.appointment_settings
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.announcements
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.store_profiles
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.categories
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.dishes
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  delete from public.store_usage_stats
  where store_id in (
    select s.store_id
    from public.stores s
    where s.delete_at is not null
      and s.delete_at <= v_now
      and s.service_status <> 'deleted'
  );

  update public.stores
  set
    service_status = 'deleted',
    is_write_allowed = false
  where delete_at is not null
    and delete_at <= v_now
    and service_status <> 'deleted';
end;
$$;

comment on function public.sync_store_lifecycle() is
'严格执行商户生命周期：trial 第 7 天只读、第 10 天删库；paid 第 30 天只读、第 60 天删库。删库时清空业务数据，但保留 stores 行用于状态展示。';

create or replace function public.cleanup_push_devices(
  p_stale_days integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cutoff_at timestamptz := now() - make_interval(days => p_stale_days);
  v_deleted_blank integer := 0;
  v_deleted_store_deleted integer := 0;
  v_deleted_stale integer := 0;
  v_deleted_same_device_duplicate integer := 0;
  v_deleted_same_token_duplicate integer := 0;
begin
  if p_stale_days <= 0 then
    raise exception 'p_stale_days must be > 0';
  end if;

  delete from public.push_devices
  where token is null
     or btrim(token) = '';

  get diagnostics v_deleted_blank = row_count;

  delete from public.push_devices d
  using public.stores s
  where d.store_id = s.store_id
    and s.service_status = 'deleted';

  get diagnostics v_deleted_store_deleted = row_count;

  delete from public.push_devices d
  using (
    select ctid
    from (
      select
        ctid,
        row_number() over (
          partition by store_id, device_install_id, audience, conversation_scope
          order by coalesce(last_seen_at, updated_at, created_at, now()) desc, created_at desc, id desc
        ) as rn
      from public.push_devices
      where device_install_id is not null
        and btrim(device_install_id) <> ''
    ) ranked
    where ranked.rn > 1
  ) duplicate_rows
  where d.ctid = duplicate_rows.ctid;

  get diagnostics v_deleted_same_device_duplicate = row_count;

  delete from public.push_devices d
  using (
    select ctid
    from (
      select
        ctid,
        row_number() over (
          partition by store_id, token, audience, conversation_scope
          order by coalesce(last_seen_at, updated_at, created_at, now()) desc, created_at desc, id desc
        ) as rn
      from public.push_devices
      where token is not null
        and btrim(token) <> ''
    ) ranked
    where ranked.rn > 1
  ) duplicate_rows
  where d.ctid = duplicate_rows.ctid;

  get diagnostics v_deleted_same_token_duplicate = row_count;

  delete from public.push_devices
  where token is not null
    and btrim(token) <> ''
    and coalesce(last_seen_at, updated_at, created_at, now()) <= v_cutoff_at;

  get diagnostics v_deleted_stale = row_count;

  return jsonb_build_object(
    'ok', true,
    'stale_days', p_stale_days,
    'cutoff_at', v_cutoff_at,
    'deleted_blank', v_deleted_blank,
    'deleted_store_deleted', v_deleted_store_deleted,
    'deleted_same_device_duplicate', v_deleted_same_device_duplicate,
    'deleted_same_token_duplicate', v_deleted_same_token_duplicate,
    'deleted_stale', v_deleted_stale,
    'deleted_total',
      v_deleted_blank
      + v_deleted_store_deleted
      + v_deleted_same_device_duplicate
      + v_deleted_same_token_duplicate
      + v_deleted_stale
  );
end;
$$;

comment on function public.cleanup_push_devices(integer) is
'每日清理 push_devices：空 token、已删库商户 token、同设备重复 token、同 token 重复记录、超过指定天数未活跃 last_seen_at / updated_at 的 token。';

grant execute on function public.cleanup_push_devices(integer) to service_role;

-- =========================
-- 0.2.1 Store id allocation
-- =========================
create table if not exists public.store_id_counters (
  module_type text not null,
  plan_type text not null check (plan_type in ('trial', 'paid')),
  last_value integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (module_type, plan_type)
);

comment on table public.store_id_counters is
'商户编号计数表；trial 与 paid 各自独立编号。';

comment on column public.store_id_counters.module_type is
'逻辑模块类型；例如 showcase。';

comment on column public.store_id_counters.plan_type is
'套餐类型；trial / paid。';

comment on column public.store_id_counters.last_value is
'当前类型下最后一次已分配的自增序号。';

create or replace function public.allocate_store_id(
  p_module_type text,
  p_plan_type text
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_module_type text;
  v_plan_type text;
  v_next_value integer;
  v_store_id text;
begin
  v_module_type := lower(trim(coalesce(p_module_type, '')));
  v_plan_type := lower(trim(coalesce(p_plan_type, '')));

  if v_module_type = '' then
    raise exception 'p_module_type is required';
  end if;

  if v_plan_type not in ('trial', 'paid') then
    raise exception 'p_plan_type must be trial or paid';
  end if;

  insert into public.store_id_counters (
    module_type,
    plan_type,
    last_value
  )
  values (
    v_module_type,
    v_plan_type,
    0
  )
  on conflict (module_type, plan_type) do nothing;

  update public.store_id_counters
  set
    last_value = last_value + 1,
    updated_at = now()
  where module_type = v_module_type
    and plan_type = v_plan_type
  returning last_value into v_next_value;

  if v_next_value is null then
    raise exception 'failed to allocate next store sequence';
  end if;

  v_store_id := 'store_' || v_module_type || '_' || v_plan_type || '_' || lpad(v_next_value::text, 6, '0');

  return json_build_object(
    'store_id', v_store_id,
    'module_type', v_module_type,
    'plan_type', v_plan_type,
    'seq', v_next_value
  );
end;
$$;

comment on function public.allocate_store_id(text, text) is
'按 module_type + plan_type 分配新的 store_id；trial 与 paid 各自独立编号，格式如 store_showcase_trial_000001。';

revoke execute on function public.allocate_store_id(text, text) from anon;
revoke execute on function public.allocate_store_id(text, text) from authenticated;
grant execute on function public.allocate_store_id(text, text) to service_role;

-- =========================
-- 0.3 Merchant account binding
-- =========================
-- 一个 store_id 对应一个商家账号
-- 密码与登录认证由 Supabase Auth 管理
-- 业务数据库通过 store_memberships 把 auth.uid() 绑定到 store_id

create table if not exists public.store_memberships (
  id uuid primary key default gen_random_uuid(),
  store_id text not null,
  auth_user_id uuid not null,
  login_name text,
  is_active boolean default true,
  created_at timestamptz default now()
);

create unique index if not exists uq_store_memberships_store_id
on public.store_memberships(store_id);

drop index if exists uq_store_memberships_auth_user_id;

comment on table public.store_memberships is
'商家账号与 store_id 的绑定表；一个 store_id 绑定一个商家账号，同一个商家账号可绑定多个 store_id。';

comment on column public.store_memberships.store_id is
'店铺唯一根标识。';

comment on column public.store_memberships.auth_user_id is
'Supabase Auth 用户 id。';

comment on column public.store_memberships.login_name is
'商家登录使用的账号名。';

comment on column public.store_memberships.is_active is
'账号是否启用。';

create or replace function public.can_manage_store(target_store_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.store_memberships m
    where m.store_id = can_manage_store.target_store_id
      and m.auth_user_id = auth.uid()
      and m.is_active = true
  )
$$;

comment on function public.can_manage_store(text) is
'商家后台管理权限判断：当前登录用户 auth.uid() 是否绑定该 store_id。';

alter table public.store_memberships enable row level security;

drop policy if exists store_memberships_select_self on public.store_memberships;
drop policy if exists store_memberships_update_self on public.store_memberships;

create policy store_memberships_select_self on public.store_memberships
for select to authenticated
using (auth.uid() = auth_user_id);

create policy store_memberships_update_self on public.store_memberships
for update to authenticated
using (auth.uid() = auth_user_id)
with check (auth.uid() = auth_user_id);


-- =========================
-- 1. categories
-- =========================
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  store_id text not null,
  name text not null,
  name_i18n jsonb not null default '{}'::jsonb,
  sort_order integer default 0,
  created_at timestamptz default now()
);

alter table public.categories add column if not exists store_id text;
alter table public.categories add column if not exists name text;
alter table public.categories add column if not exists name_i18n jsonb not null default '{}'::jsonb;
alter table public.categories add column if not exists sort_order integer default 0;
alter table public.categories add column if not exists created_at timestamptz default now();

update public.categories
set sort_order = 0
where sort_order is null;

update public.categories
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'categories'
      and column_name = 'name_zh'
  )
  and exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'categories'
      and column_name = 'name_en'
  ) then
    execute $sql$
      update public.categories
      set name = coalesce(
            nullif(btrim(name), ''),
            nullif(btrim(name_zh), ''),
            nullif(btrim(name_en), ''),
            'Untitled'
          ),
          name_i18n = coalesce(name_i18n, '{}'::jsonb)
            || jsonb_strip_nulls(jsonb_build_object(
              'zh', nullif(btrim(name_zh), ''),
              'en', nullif(btrim(name_en), '')
            ))
    $sql$;
  else
    execute $sql$
      update public.categories
      set name = coalesce(nullif(btrim(name), ''), 'Untitled'),
          name_i18n = coalesce(name_i18n, '{}'::jsonb)
    $sql$;
  end if;
end $$;

delete from public.categories
where store_id is null
   or btrim(store_id) = '';

update public.categories
set name = 'Untitled'
where name is null
   or btrim(name) = '';

update public.categories
set name_i18n = '{}'::jsonb
where name_i18n is null;

alter table public.categories alter column store_id set not null;
alter table public.categories alter column name set not null;
alter table public.categories alter column name_i18n set default '{}'::jsonb;
alter table public.categories alter column name_i18n set not null;

alter table public.categories drop column if exists name_zh;
alter table public.categories drop column if exists name_en;

create index if not exists idx_categories_store_id on public.categories(store_id);
create index if not exists idx_categories_store_sort on public.categories(store_id, sort_order);
create index if not exists idx_categories_name_i18n on public.categories using gin (name_i18n);

-- =========================
-- 2. dishes
-- =========================
create table if not exists public.dishes (
  id uuid primary key default gen_random_uuid(),
  store_id text not null,
  name text not null,
  name_i18n jsonb not null default '{}'::jsonb,
  description text,
  description_i18n jsonb not null default '{}'::jsonb,
  category_id uuid,
  price numeric,
  discount_price numeric,
  recommended boolean default false,
  sold_out boolean default false,
  hidden boolean default false,
  image_url text,
  image_variants jsonb,
  tags jsonb default '[]'::jsonb,
  external_link text,
  click_count integer default 0,
  view_count integer default 0,
  created_at timestamptz default now(),
  updated_at bigint
);

alter table public.dishes add column if not exists store_id text;
alter table public.dishes add column if not exists name text;
alter table public.dishes add column if not exists name_i18n jsonb not null default '{}'::jsonb;
alter table public.dishes add column if not exists description text;
alter table public.dishes add column if not exists description_i18n jsonb not null default '{}'::jsonb;
alter table public.dishes add column if not exists category_id uuid;
alter table public.dishes add column if not exists price numeric;
alter table public.dishes add column if not exists discount_price numeric;
alter table public.dishes add column if not exists recommended boolean default false;
alter table public.dishes add column if not exists sold_out boolean default false;
alter table public.dishes add column if not exists hidden boolean default false;
alter table public.dishes add column if not exists image_url text;
alter table public.dishes add column if not exists image_variants jsonb;
alter table public.dishes add column if not exists tags jsonb default '[]'::jsonb;
alter table public.dishes add column if not exists external_link text;
alter table public.dishes add column if not exists click_count integer default 0;
alter table public.dishes add column if not exists view_count integer default 0;
alter table public.dishes add column if not exists created_at timestamptz default now();
alter table public.dishes add column if not exists updated_at bigint;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'dishes'
      and column_name = 'name_zh'
  )
  and exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'dishes'
      and column_name = 'name_en'
  ) then
    execute $sql$
      update public.dishes
      set name = coalesce(
            nullif(btrim(name), ''),
            nullif(btrim(name_zh), ''),
            nullif(btrim(name_en), ''),
            'Untitled'
          ),
          name_i18n = coalesce(name_i18n, '{}'::jsonb)
            || jsonb_strip_nulls(jsonb_build_object(
              'zh', nullif(btrim(name_zh), ''),
              'en', nullif(btrim(name_en), '')
            ))
    $sql$;
  else
    execute $sql$
      update public.dishes
      set name = coalesce(nullif(btrim(name), ''), 'Untitled'),
          name_i18n = coalesce(name_i18n, '{}'::jsonb)
    $sql$;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'dishes'
      and column_name = 'description_zh'
  )
  and exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'dishes'
      and column_name = 'description_en'
  ) then
    execute $sql$
      update public.dishes
      set description = coalesce(
            nullif(btrim(description), ''),
            nullif(btrim(description_zh), ''),
            nullif(btrim(description_en), '')
          ),
          description_i18n = coalesce(description_i18n, '{}'::jsonb)
            || jsonb_strip_nulls(jsonb_build_object(
              'zh', nullif(btrim(description_zh), ''),
              'en', nullif(btrim(description_en), '')
            ))
    $sql$;
  else
    execute $sql$
      update public.dishes
      set description_i18n = coalesce(description_i18n, '{}'::jsonb)
    $sql$;
  end if;
end $$;

delete from public.dishes
where store_id is null
   or btrim(store_id) = '';

update public.dishes
set name = 'Untitled'
where name is null
   or btrim(name) = '';

update public.dishes set click_count = 0 where click_count is null;
update public.dishes set view_count = 0 where view_count is null;
update public.dishes set name_i18n = '{}'::jsonb where name_i18n is null;
update public.dishes set description_i18n = '{}'::jsonb where description_i18n is null;

alter table public.dishes alter column store_id set not null;
alter table public.dishes alter column name set not null;
alter table public.dishes alter column name_i18n set default '{}'::jsonb;
alter table public.dishes alter column name_i18n set not null;
alter table public.dishes alter column description_i18n set default '{}'::jsonb;
alter table public.dishes alter column description_i18n set not null;

alter table public.dishes drop column if exists name_zh;
alter table public.dishes drop column if exists name_en;
alter table public.dishes drop column if exists description_zh;
alter table public.dishes drop column if exists description_en;

create index if not exists idx_dishes_store_click_count
  on public.dishes (store_id, click_count desc);

create index if not exists idx_dishes_store_view_count
  on public.dishes (store_id, view_count desc);

create index if not exists idx_dishes_name_i18n
  on public.dishes using gin (name_i18n);

create index if not exists idx_dishes_description_i18n
  on public.dishes using gin (description_i18n);


create or replace function public.ndjc_inc_dish_click_count(
  p_store_id text,
  p_dish_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.can_read_public_store(p_store_id) then
    update public.dishes
    set click_count = coalesce(click_count, 0) + 1
    where id = p_dish_id
      and store_id = p_store_id;
  end if;
end;
$$;

grant execute on function public.ndjc_inc_dish_click_count(text, uuid) to anon, authenticated;

drop function if exists public.ndjc_inc_dish_view_count(text, uuid);

create or replace function public.ndjc_inc_dish_view_count(
  p_store_id text,
  p_dish_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.can_read_public_store(p_store_id) then
    update public.dishes
    set view_count = coalesce(view_count, 0) + 1
    where id = p_dish_id
      and store_id = p_store_id;
  end if;
end;
$$;

grant execute on function public.ndjc_inc_dish_view_count(text, uuid) to anon, authenticated;

drop function if exists public.ndjc_inc_announcement_view_count(text, uuid);
drop function if exists public.ndjc_inc_announcement_view_count(text, text);

create or replace function public.ndjc_inc_announcement_view_count(
  p_store_id text,
  p_announcement_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.can_read_public_store(p_store_id) then
    update public.announcements
    set view_count = coalesce(view_count, 0) + 1
    where id::text = p_announcement_id
      and store_id = p_store_id
      and status = 'published';
  end if;
end;
$$;

grant execute on function public.ndjc_inc_announcement_view_count(text, text) to anon, authenticated;


update public.dishes set recommended = false where recommended is null;
update public.dishes set sold_out = false where sold_out is null;
update public.dishes set hidden = false where hidden is null;
update public.dishes set tags = '[]'::jsonb where tags is null;

do $$
declare
    v_type text;
begin
    select data_type
    into v_type
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'dishes'
      and column_name = 'updated_at';

    if v_type = 'bigint' then
        execute $sql$
            update public.dishes
            set updated_at = floor(extract(epoch from now()) * 1000)::bigint
            where updated_at is null
        $sql$;
    elsif v_type = 'timestamp with time zone' then
        execute $sql$
            update public.dishes
            set updated_at = now()
            where updated_at is null
        $sql$;
    end if;
end
$$;

update public.dishes
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

create index if not exists idx_dishes_store_id on public.dishes(store_id);
create index if not exists idx_dishes_store_category on public.dishes(store_id, category_id);
create index if not exists idx_dishes_store_name on public.dishes(store_id, name);
create index if not exists idx_dishes_store_hidden on public.dishes(store_id, hidden);

do $$
begin
  begin
    alter table public.dishes
      add constraint uq_dishes_store_id_id unique (store_id, id);
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

do $$
begin
  begin
    alter table public.dishes
      add constraint dishes_category_id_fkey
      foreign key (category_id) references public.categories(id) on delete set null;
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

-- =========================
-- 3. dish_images
-- =========================
create table if not exists public.dish_images (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid,
  store_id text,
  image_url text,
  sort_order integer default 0,
  created_at timestamptz default now()
);

alter table public.dish_images add column if not exists dish_id uuid;
alter table public.dish_images add column if not exists store_id text;
alter table public.dish_images add column if not exists image_url text;
alter table public.dish_images add column if not exists sort_order integer default 0;
alter table public.dish_images add column if not exists created_at timestamptz default now();

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'dish_images'
      and column_name = 'url'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'dish_images'
      and column_name = 'image_url'
  ) then
    execute 'alter table public.dish_images rename column url to image_url';
  end if;
end $$;

update public.dish_images set sort_order = 0 where sort_order is null;

update public.dish_images di
set store_id = d.store_id
from public.dishes d
where di.dish_id = d.id
  and (di.store_id is null or btrim(di.store_id) = '');

update public.dish_images
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

create index if not exists idx_dish_images_store_id on public.dish_images(store_id);
create index if not exists idx_dish_images_dish_id on public.dish_images(dish_id);
create index if not exists idx_dish_images_store_dish_sort on public.dish_images(store_id, dish_id, sort_order);

do $$
begin
  begin
    alter table public.dish_images
      add constraint dish_images_dish_id_fkey
      foreign key (dish_id) references public.dishes(id) on delete cascade;
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

do $$
begin
  begin
    alter table public.dish_images
      add constraint uq_dish_images_store_dish_image_url unique (store_id, dish_id, image_url);
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

-- =========================
-- 4. store_profiles
-- =========================
create table if not exists public.store_profiles (
  store_id text primary key,
  title text,
  title_i18n jsonb not null default '{}'::jsonb,
  subtitle text,
  subtitle_i18n jsonb not null default '{}'::jsonb,
  description text,
  description_i18n jsonb not null default '{}'::jsonb,
  address text,
  address_i18n jsonb not null default '{}'::jsonb,
  hours text,
  hours_i18n jsonb not null default '{}'::jsonb,
  map_url text,
  cover_url text,
  logo_url text not null default 'https://ndjc-pwa.vercel.app/icon-512.png',
  cover_image_variants jsonb,
  logo_image_variants jsonb,
  business_status text,
  business_status_i18n jsonb not null default '{}'::jsonb,
  extra_contacts_json jsonb default '[]'::jsonb,
  services_json jsonb default '[]'::jsonb,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

alter table public.store_profiles add column if not exists title text;
alter table public.store_profiles add column if not exists title_i18n jsonb not null default '{}'::jsonb;
alter table public.store_profiles add column if not exists subtitle text;
alter table public.store_profiles add column if not exists subtitle_i18n jsonb not null default '{}'::jsonb;
alter table public.store_profiles add column if not exists description text;
alter table public.store_profiles add column if not exists description_i18n jsonb not null default '{}'::jsonb;
alter table public.store_profiles add column if not exists address text;
alter table public.store_profiles add column if not exists address_i18n jsonb not null default '{}'::jsonb;
alter table public.store_profiles add column if not exists hours text;
alter table public.store_profiles add column if not exists hours_i18n jsonb not null default '{}'::jsonb;
alter table public.store_profiles add column if not exists map_url text;
alter table public.store_profiles add column if not exists cover_url text;
alter table public.store_profiles add column if not exists logo_url text;
alter table public.store_profiles add column if not exists cover_image_variants jsonb;
alter table public.store_profiles add column if not exists logo_image_variants jsonb;

update public.store_profiles
set logo_url = 'https://ndjc-pwa.vercel.app/icon-512.png'
where logo_url is null or btrim(logo_url) = '';

alter table public.store_profiles alter column logo_url set default 'https://ndjc-pwa.vercel.app/icon-512.png';
alter table public.store_profiles alter column logo_url set not null;
alter table public.store_profiles add column if not exists business_status text;
alter table public.store_profiles add column if not exists business_status_i18n jsonb not null default '{}'::jsonb;
alter table public.store_profiles add column if not exists extra_contacts_json jsonb default '[]'::jsonb;
alter table public.store_profiles add column if not exists services_json jsonb default '[]'::jsonb;
alter table public.store_profiles add column if not exists updated_at timestamptz default now();
alter table public.store_profiles add column if not exists created_at timestamptz default now();

update public.store_profiles
set title_i18n = '{}'::jsonb
where title_i18n is null;

update public.store_profiles
set subtitle_i18n = '{}'::jsonb
where subtitle_i18n is null;

update public.store_profiles
set description_i18n = '{}'::jsonb
where description_i18n is null;

update public.store_profiles
set address_i18n = '{}'::jsonb
where address_i18n is null;

update public.store_profiles
set hours_i18n = '{}'::jsonb
where hours_i18n is null;

update public.store_profiles
set business_status_i18n = '{}'::jsonb
where business_status_i18n is null;

update public.store_profiles
set extra_contacts_json = '[]'::jsonb
where extra_contacts_json is null;

update public.store_profiles
set services_json = '[]'::jsonb
where services_json is null;

alter table public.store_profiles alter column title_i18n set default '{}'::jsonb;
alter table public.store_profiles alter column title_i18n set not null;
alter table public.store_profiles alter column subtitle_i18n set default '{}'::jsonb;
alter table public.store_profiles alter column subtitle_i18n set not null;
alter table public.store_profiles alter column description_i18n set default '{}'::jsonb;
alter table public.store_profiles alter column description_i18n set not null;
alter table public.store_profiles alter column address_i18n set default '{}'::jsonb;
alter table public.store_profiles alter column address_i18n set not null;
alter table public.store_profiles alter column hours_i18n set default '{}'::jsonb;
alter table public.store_profiles alter column hours_i18n set not null;
alter table public.store_profiles alter column business_status_i18n set default '{}'::jsonb;
alter table public.store_profiles alter column business_status_i18n set not null;

create unique index if not exists uq_store_profiles_store_id
on public.store_profiles(store_id);

create index if not exists idx_store_profiles_title_i18n
on public.store_profiles using gin (title_i18n);

create index if not exists idx_store_profiles_description_i18n
on public.store_profiles using gin (description_i18n);

-- =========================
-- 4.1 store_pwa_profiles
-- 固定 PWA 安装壳身份：由 Web 生成端写入，不接 PWA 内商家详情编辑页
-- =========================
create table if not exists public.store_pwa_profiles (
  store_id text primary key,
  app_name text not null,
  merchant_email text,
  short_name text not null,
  description text not null,
  icon_192_url text not null,
  icon_512_url text not null,
  maskable_192_url text not null,
  maskable_512_url text not null,
  apple_touch_icon_url text not null,
  notification_icon_url text not null,
  source_icon_url text,
  display_logo_url text,
  theme_color text not null default '#ffffff',
  background_color text not null default '#ffffff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.store_pwa_profiles add column if not exists app_name text;
alter table public.store_pwa_profiles add column if not exists merchant_email text;
alter table public.store_pwa_profiles add column if not exists short_name text;
alter table public.store_pwa_profiles add column if not exists description text;
alter table public.store_pwa_profiles add column if not exists icon_192_url text;
alter table public.store_pwa_profiles add column if not exists icon_512_url text;
alter table public.store_pwa_profiles add column if not exists maskable_192_url text;
alter table public.store_pwa_profiles add column if not exists maskable_512_url text;
alter table public.store_pwa_profiles add column if not exists apple_touch_icon_url text;
alter table public.store_pwa_profiles add column if not exists notification_icon_url text;
alter table public.store_pwa_profiles add column if not exists source_icon_url text;
alter table public.store_pwa_profiles add column if not exists display_logo_url text;
alter table public.store_pwa_profiles add column if not exists theme_color text not null default '#ffffff';
alter table public.store_pwa_profiles add column if not exists background_color text not null default '#ffffff';
alter table public.store_pwa_profiles add column if not exists created_at timestamptz not null default now();
alter table public.store_pwa_profiles add column if not exists updated_at timestamptz not null default now();

update public.store_pwa_profiles
set app_name = 'NDJC'
where app_name is null or btrim(app_name) = '';

update public.store_pwa_profiles
set short_name = left(app_name, 24)
where short_name is null or btrim(short_name) = '';

update public.store_pwa_profiles
set description = app_name || ' official PWA app.'
where description is null or btrim(description) = '';

update public.store_pwa_profiles
set icon_192_url = 'https://ndjc-pwa.vercel.app/icons/icon-192.png'
where icon_192_url is null or btrim(icon_192_url) = '';

update public.store_pwa_profiles
set icon_512_url = 'https://ndjc-pwa.vercel.app/icons/icon-512.png'
where icon_512_url is null or btrim(icon_512_url) = '';

update public.store_pwa_profiles
set maskable_192_url = 'https://ndjc-pwa.vercel.app/icons/maskable-192.png'
where maskable_192_url is null or btrim(maskable_192_url) = '';

update public.store_pwa_profiles
set maskable_512_url = 'https://ndjc-pwa.vercel.app/icons/maskable-512.png'
where maskable_512_url is null or btrim(maskable_512_url) = '';

update public.store_pwa_profiles
set apple_touch_icon_url = 'https://ndjc-pwa.vercel.app/icons/apple-touch-icon.png'
where apple_touch_icon_url is null or btrim(apple_touch_icon_url) = '';

update public.store_pwa_profiles
set notification_icon_url = icon_192_url
where notification_icon_url is null or btrim(notification_icon_url) = '';

update public.store_pwa_profiles
set theme_color = '#ffffff'
where theme_color is null or btrim(theme_color) = '';

update public.store_pwa_profiles
set background_color = '#ffffff'
where background_color is null or btrim(background_color) = '';

update public.store_pwa_profiles
set created_at = now()
where created_at is null;

update public.store_pwa_profiles
set updated_at = now()
where updated_at is null;

alter table public.store_pwa_profiles alter column app_name set not null;
alter table public.store_pwa_profiles alter column short_name set not null;
alter table public.store_pwa_profiles alter column description set not null;
alter table public.store_pwa_profiles alter column icon_192_url set not null;
alter table public.store_pwa_profiles alter column icon_512_url set not null;
alter table public.store_pwa_profiles alter column maskable_192_url set not null;
alter table public.store_pwa_profiles alter column maskable_512_url set not null;
alter table public.store_pwa_profiles alter column apple_touch_icon_url set not null;
alter table public.store_pwa_profiles alter column notification_icon_url set not null;
alter table public.store_pwa_profiles alter column theme_color set default '#ffffff';
alter table public.store_pwa_profiles alter column theme_color set not null;
alter table public.store_pwa_profiles alter column background_color set default '#ffffff';
alter table public.store_pwa_profiles alter column background_color set not null;
alter table public.store_pwa_profiles alter column created_at set default now();
alter table public.store_pwa_profiles alter column created_at set not null;
alter table public.store_pwa_profiles alter column updated_at set default now();
alter table public.store_pwa_profiles alter column updated_at set not null;

create unique index if not exists uq_store_pwa_profiles_store_id
on public.store_pwa_profiles(store_id);

create index if not exists idx_store_pwa_profiles_updated_at
on public.store_pwa_profiles(updated_at desc);

-- =========================
-- 5. announcements
-- =========================
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  store_id text not null,
  cover_url text,
  cover_image_variants jsonb,
  title text,
  title_i18n jsonb not null default '{}'::jsonb,
  body text,
  body_i18n jsonb not null default '{}'::jsonb,
  status text,
  updated_at timestamptz,
  created_at timestamptz default now(),
  view_count integer default 0
);

alter table public.announcements add column if not exists store_id text;
alter table public.announcements add column if not exists cover_url text;
alter table public.announcements add column if not exists cover_image_variants jsonb;
alter table public.announcements add column if not exists title text;
alter table public.announcements add column if not exists title_i18n jsonb not null default '{}'::jsonb;
alter table public.announcements add column if not exists body text;
alter table public.announcements add column if not exists body_i18n jsonb not null default '{}'::jsonb;
alter table public.announcements add column if not exists status text;
alter table public.announcements add column if not exists updated_at timestamptz;
alter table public.announcements add column if not exists created_at timestamptz default now();
alter table public.announcements add column if not exists view_count integer default 0;

update public.announcements set view_count = 0 where view_count is null;
update public.announcements set title_i18n = '{}'::jsonb where title_i18n is null;
update public.announcements set body_i18n = '{}'::jsonb where body_i18n is null;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'announcements'
      and column_name = 'updated_at'
      and data_type = 'bigint'
  ) then
    execute $sql$
      alter table public.announcements
      alter column updated_at type timestamptz
      using to_timestamp(updated_at / 1000.0)
    $sql$;
  end if;
end
$$;

update public.announcements
set updated_at = now()
where updated_at is null;

update public.announcements
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

delete from public.announcements
where store_id is null
   or btrim(store_id) = '';

alter table public.announcements alter column store_id set not null;
alter table public.announcements alter column title_i18n set default '{}'::jsonb;
alter table public.announcements alter column title_i18n set not null;
alter table public.announcements alter column body_i18n set default '{}'::jsonb;
alter table public.announcements alter column body_i18n set not null;

create index if not exists idx_announcements_store_status on public.announcements(store_id, status, created_at desc);
create index if not exists idx_announcements_title_i18n on public.announcements using gin (title_i18n);
create index if not exists idx_announcements_body_i18n on public.announcements using gin (body_i18n);

do $$
begin
  begin
    alter table public.announcements
      add constraint uq_announcements_store_id_id unique (store_id, id);
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

alter table public.announcements
alter column updated_at set default now();

create or replace function public.ndjc_fill_announcement_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at is null then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_announcements_fill_updated_at on public.announcements;

create trigger trg_announcements_fill_updated_at
before insert or update of cover_url, title, title_i18n, body, body_i18n, status
on public.announcements
for each row
execute function public.ndjc_fill_announcement_updated_at();

-- 兼容旧库：历史 announcements.id 可能是 text / varchar，新库可能是 uuid。
-- 公告点击 RPC 统一按 text 入参，并在函数内部使用 id::text 比较，
-- 避免旧库升级过程中出现 uuid / text 类型不匹配。

-- =========================
-- 6. leads
-- =========================
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  store_id text,
  name text,
  phone text,
  message text,
  source_dish_id uuid,
  created_at timestamptz default now()
);

alter table public.leads add column if not exists store_id text;
alter table public.leads add column if not exists name text;
alter table public.leads add column if not exists phone text;
alter table public.leads add column if not exists message text;
alter table public.leads add column if not exists source_dish_id uuid;
alter table public.leads add column if not exists created_at timestamptz default now();

update public.leads
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

create index if not exists idx_leads_store_created on public.leads(store_id, created_at desc);

-- =========================
-- 6.1 appointment_settings
-- =========================
create table if not exists public.appointment_settings (
  store_id text primary key,
  enabled boolean not null default false,
  booking_window_days integer not null default 7,
  available_start_time text not null default '09:00',
  available_end_time text not null default '18:00',
  slot_interval_minutes integer not null default 30,
  closed_days jsonb not null default '[]'::jsonb,
  minimum_notice text not null default 'No notice',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.appointment_settings add column if not exists store_id text;
alter table public.appointment_settings add column if not exists enabled boolean not null default false;
alter table public.appointment_settings add column if not exists booking_window_days integer not null default 7;
alter table public.appointment_settings add column if not exists available_start_time text not null default '09:00';
alter table public.appointment_settings add column if not exists available_end_time text not null default '18:00';
alter table public.appointment_settings add column if not exists slot_interval_minutes integer not null default 30;
alter table public.appointment_settings add column if not exists closed_days jsonb not null default '[]'::jsonb;
alter table public.appointment_settings add column if not exists minimum_notice text not null default 'No notice';
alter table public.appointment_settings add column if not exists updated_at timestamptz not null default now();
alter table public.appointment_settings add column if not exists created_at timestamptz not null default now();

update public.appointment_settings
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

alter table public.appointment_settings
drop constraint if exists appointment_settings_booking_window_days_check;

alter table public.appointment_settings
add constraint appointment_settings_booking_window_days_check
check (booking_window_days between 1 and 7);

alter table public.appointment_settings
drop constraint if exists appointment_settings_slot_interval_minutes_check;

alter table public.appointment_settings
add constraint appointment_settings_slot_interval_minutes_check
check (slot_interval_minutes in (30, 60));

alter table public.appointment_settings
drop constraint if exists appointment_settings_minimum_notice_check;

alter table public.appointment_settings
add constraint appointment_settings_minimum_notice_check
check (
  minimum_notice in (
    'No notice',
    '1 hour',
    '2 hours',
    '6 hours',
    '12 hours',
    '1 day',
    '2 days',
    '3 days'
  )
);

alter table public.appointment_settings
drop constraint if exists appointment_settings_available_start_time_check;

alter table public.appointment_settings
add constraint appointment_settings_available_start_time_check
check (available_start_time ~ '^[0-2][0-9]:[0-5][0-9]$');

alter table public.appointment_settings
drop constraint if exists appointment_settings_available_end_time_check;

alter table public.appointment_settings
add constraint appointment_settings_available_end_time_check
check (available_end_time ~ '^[0-2][0-9]:[0-5][0-9]$');

create index if not exists idx_appointment_settings_store_updated
on public.appointment_settings(store_id, updated_at desc);

create or replace function public.ndjc_fill_appointment_settings_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if new.created_at is null then
    new.created_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_appointment_settings_fill_updated_at on public.appointment_settings;

create trigger trg_appointment_settings_fill_updated_at
before insert or update of enabled, booking_window_days, available_start_time, available_end_time, slot_interval_minutes, closed_days, minimum_notice
on public.appointment_settings
for each row
execute function public.ndjc_fill_appointment_settings_updated_at();

-- =========================
-- 6.2 appointment_requests
-- =========================
create table if not exists public.appointment_requests (
  id uuid primary key default gen_random_uuid(),
  store_id text not null references public.stores(store_id) on delete cascade,
  client_id text not null,
  customer_name text not null default '',
  customer_contact text not null default '',
  service_title text not null default '',
  preferred_date text not null default '',
  preferred_time text not null default '',
  note text not null default '',
  source_dish_id uuid null references public.dishes(id) on delete set null,
  source_price_snapshot text null,
  source_image_url_snapshot text null,
  source_category_snapshot text null,
  source_recommended_snapshot boolean not null default false,
  status text not null default 'pending',
  cancelled_by text null,
  cancelled_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.appointment_requests add column if not exists store_id text;
alter table public.appointment_requests add column if not exists client_id text;
alter table public.appointment_requests add column if not exists customer_name text not null default '';
alter table public.appointment_requests add column if not exists customer_contact text not null default '';
alter table public.appointment_requests add column if not exists service_title text not null default '';
alter table public.appointment_requests add column if not exists preferred_date text not null default '';
alter table public.appointment_requests add column if not exists preferred_time text not null default '';
alter table public.appointment_requests add column if not exists note text not null default '';
alter table public.appointment_requests add column if not exists source_dish_id uuid null;
alter table public.appointment_requests add column if not exists source_price_snapshot text null;
alter table public.appointment_requests add column if not exists source_image_url_snapshot text null;
alter table public.appointment_requests add column if not exists source_category_snapshot text null;
alter table public.appointment_requests add column if not exists source_recommended_snapshot boolean not null default false;
alter table public.appointment_requests add column if not exists status text not null default 'pending';
alter table public.appointment_requests add column if not exists cancelled_by text null;
alter table public.appointment_requests add column if not exists cancelled_at timestamptz null;
alter table public.appointment_requests add column if not exists created_at timestamptz not null default now();
alter table public.appointment_requests add column if not exists updated_at timestamptz not null default now();

alter table public.appointment_requests alter column store_id set not null;
alter table public.appointment_requests alter column client_id set not null;

alter table public.appointment_requests
drop constraint if exists appointment_requests_status_check;

alter table public.appointment_requests
add constraint appointment_requests_status_check
check (status in ('pending', 'confirmed', 'cancelled', 'completed', 'no_show'));

alter table public.appointment_requests
drop constraint if exists appointment_requests_cancelled_by_check;

alter table public.appointment_requests
add constraint appointment_requests_cancelled_by_check
check (cancelled_by is null or cancelled_by in ('customer', 'merchant', 'system'));

create index if not exists idx_appointment_requests_store_status_time
on public.appointment_requests(store_id, status, preferred_date, preferred_time);

create index if not exists idx_appointment_requests_store_cancelled_by_time
on public.appointment_requests(store_id, cancelled_by, created_at desc)
where status = 'cancelled';

create index if not exists idx_appointment_requests_store_client_time
on public.appointment_requests(store_id, client_id, created_at desc);

create or replace function public.ndjc_fill_appointment_requests_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if new.created_at is null then
    new.created_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_appointment_requests_fill_updated_at on public.appointment_requests;

create trigger trg_appointment_requests_fill_updated_at
before insert or update
on public.appointment_requests
for each row
execute function public.ndjc_fill_appointment_requests_updated_at();

-- =========================
-- 7. push_devices
-- =========================
create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  store_id text,
  audience text,
  token text,
  device_install_id text,
  conversation_id text,
  client_id text,
  merchant_id text,
  platform text,
  app_version text,
  updated_at timestamptz default now(),
  last_seen_at timestamptz default now(),
  created_at timestamptz default now()
);

alter table public.push_devices add column if not exists store_id text;
alter table public.push_devices add column if not exists audience text;
alter table public.push_devices add column if not exists token text;
alter table public.push_devices add column if not exists device_install_id text;
alter table public.push_devices add column if not exists conversation_id text;
alter table public.push_devices add column if not exists client_id text;
alter table public.push_devices add column if not exists merchant_id text;
alter table public.push_devices add column if not exists platform text;
alter table public.push_devices add column if not exists app_version text;
alter table public.push_devices add column if not exists app_origin text;
alter table public.push_devices add column if not exists app_environment text;
alter table public.push_devices add column if not exists updated_at timestamptz default now();
alter table public.push_devices add column if not exists last_seen_at timestamptz default now();
alter table public.push_devices add column if not exists created_at timestamptz default now();

do $$
declare
  v_updated_at_type text;
  v_created_at_type text;
  v_last_seen_at_type text;
begin
  select data_type
  into v_updated_at_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'push_devices'
    and column_name = 'updated_at';

  if v_updated_at_type = 'bigint' then
    alter table public.push_devices alter column updated_at drop default;
    alter table public.push_devices
      alter column updated_at type timestamptz
      using (
        case
          when updated_at is null then now()
          when updated_at > 100000000000 then to_timestamp(updated_at::double precision / 1000.0)
          else to_timestamp(updated_at::double precision)
        end
      );
    alter table public.push_devices alter column updated_at set default now();
  elsif v_updated_at_type = 'text' then
    alter table public.push_devices alter column updated_at drop default;
    alter table public.push_devices
      alter column updated_at type timestamptz
      using (
        case
          when btrim(updated_at) = '' then now()
          else updated_at::timestamptz
        end
      );
    alter table public.push_devices alter column updated_at set default now();
  elsif v_updated_at_type = 'timestamp without time zone' then
    alter table public.push_devices alter column updated_at drop default;
    alter table public.push_devices
      alter column updated_at type timestamptz
      using updated_at at time zone 'UTC';
    alter table public.push_devices alter column updated_at set default now();
  elsif v_updated_at_type = 'timestamp with time zone' then
    alter table public.push_devices alter column updated_at set default now();
  end if;

  select data_type
  into v_created_at_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'push_devices'
    and column_name = 'created_at';

  if v_created_at_type = 'timestamp with time zone' then
    alter table public.push_devices alter column created_at set default now();
  end if;

  select data_type
  into v_last_seen_at_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'push_devices'
    and column_name = 'last_seen_at';

  if v_last_seen_at_type = 'timestamp with time zone' then
    alter table public.push_devices alter column last_seen_at set default now();
  end if;
end
$$;

update public.push_devices
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

update public.push_devices
set updated_at = now()
where updated_at is null;

update public.push_devices
set created_at = coalesce(updated_at, now())
where created_at is null;

update public.push_devices
set last_seen_at = coalesce(updated_at, created_at, now())
where last_seen_at is null;

update public.push_devices
set app_environment = coalesce(nullif(btrim(app_environment), ''), 'legacy')
where app_environment is null
   or btrim(app_environment) = '';

alter table public.push_devices
  add column if not exists conversation_scope text generated always as (coalesce(conversation_id, '__GLOBAL__')) stored;

alter table public.push_devices drop constraint if exists uq_push_devices_token;
drop index if exists uq_push_devices_token;

drop index if exists uq_push_devices_store_token_audience_scope;
create unique index if not exists uq_push_devices_store_token_audience_scope
on public.push_devices(store_id, token, audience, conversation_scope);

delete from public.push_devices d
using (
  select ctid
  from (
    select
      ctid,
      row_number() over (
        partition by store_id, device_install_id, audience, conversation_scope
        order by coalesce(last_seen_at, updated_at, created_at, now()) desc, created_at desc, id desc
      ) as rn
    from public.push_devices
    where device_install_id is not null
      and btrim(device_install_id) <> ''
  ) ranked
  where ranked.rn > 1
) duplicate_rows
where d.ctid = duplicate_rows.ctid;

drop index if exists uq_push_devices_store_device_audience_scope;
create unique index if not exists uq_push_devices_store_device_audience_scope
on public.push_devices(store_id, device_install_id, audience, conversation_scope);

alter table public.push_devices drop constraint if exists chk_push_devices_audience;
alter table public.push_devices
  add constraint chk_push_devices_audience
  check (
    audience is null
    or audience in (
      'announcement_subscriber',
      'chat_client',
      'chat_merchant',
      'appointment_client',
      'appointment_merchant'
    )
  )
  not valid;

create index if not exists idx_push_devices_store_audience on public.push_devices(store_id, audience);
create index if not exists idx_push_devices_store_audience_conversation on public.push_devices(store_id, audience, conversation_id);
create index if not exists idx_push_devices_store_audience_client on public.push_devices(store_id, audience, client_id);
create index if not exists idx_push_devices_store_audience_merchant on public.push_devices(store_id, audience, merchant_id);
create index if not exists idx_push_devices_store_device_install_id on public.push_devices(store_id, device_install_id);
create index if not exists idx_push_devices_store_device_audience_scope on public.push_devices(store_id, device_install_id, audience, conversation_scope);
create index if not exists idx_push_devices_store_origin_environment on public.push_devices(store_id, app_origin, app_environment);
create index if not exists idx_push_devices_store_audience_origin_environment on public.push_devices(store_id, audience, app_origin, app_environment);
create index if not exists idx_push_devices_store_token on public.push_devices(store_id, token);
create index if not exists idx_push_devices_updated_at on public.push_devices(updated_at);
create index if not exists idx_push_devices_last_seen_at on public.push_devices(last_seen_at);
create index if not exists idx_push_devices_created_at on public.push_devices(created_at desc);

-- =========================
-- 8. chat_conversations
-- =========================
create table if not exists public.chat_conversations (
  conversation_id text primary key,
  store_id text,
  client_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.chat_conversations add column if not exists store_id text;
alter table public.chat_conversations add column if not exists client_id text;
alter table public.chat_conversations add column if not exists created_at timestamptz default now();
alter table public.chat_conversations add column if not exists updated_at timestamptz default now();
alter table public.chat_conversations add column if not exists customer_seq integer;
alter table public.chat_conversations add column if not exists customer_name text;
alter table public.chat_conversations add column if not exists customer_contact text;
alter table public.chat_conversations add column if not exists pinned boolean default false;
alter table public.chat_conversations add column if not exists merchant_auth_user_id uuid;

update public.chat_conversations
set pinned = false
where pinned is null;

update public.chat_conversations
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

with ranked as (
  select
    conversation_id,
    row_number() over (
      partition by store_id
      order by created_at asc, conversation_id asc
    ) as seq
  from public.chat_conversations
  where store_id is not null
    and btrim(store_id) <> ''
)
update public.chat_conversations c
set customer_seq = ranked.seq
from ranked
where c.conversation_id = ranked.conversation_id
  and (c.customer_seq is null or c.customer_seq <= 0);

create index if not exists idx_chat_conversations_store_client on public.chat_conversations(store_id, client_id);

do $$
begin
  begin
    alter table public.chat_conversations
      add constraint uq_chat_conversations_store_conversation unique (store_id, conversation_id);
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

create unique index if not exists idx_chat_conversations_store_customer_seq
on public.chat_conversations(store_id, customer_seq)
where customer_seq is not null;

create or replace function public.ndjc_assign_chat_customer_seq()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_seq integer;
begin
  if new.store_id is null or btrim(new.store_id) = '' then
    return new;
  end if;

  if new.customer_seq is not null and new.customer_seq > 0 then
    return new;
  end if;

  select coalesce(max(c.customer_seq), 0) + 1
  into v_next_seq
  from public.chat_conversations c
  where c.store_id = new.store_id;

  new.customer_seq := v_next_seq;
  return new;
end;
$$;

drop trigger if exists trg_chat_conversations_assign_customer_seq on public.chat_conversations;

create trigger trg_chat_conversations_assign_customer_seq
before insert on public.chat_conversations
for each row
execute function public.ndjc_assign_chat_customer_seq();
create unique index if not exists idx_chat_conversations_store_customer_seq
on public.chat_conversations(store_id, customer_seq)
where customer_seq is not null;

-- =========================
-- 9. chat_thread_meta
-- =========================
create table if not exists public.chat_thread_meta (
  store_id text not null,
  conversation_id text not null,
  merchant_alias text,
  merchant_archived boolean not null default false,
  merchant_archived_at_ms bigint not null default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  primary key (store_id, conversation_id)
);

alter table public.chat_thread_meta add column if not exists store_id text;
alter table public.chat_thread_meta add column if not exists conversation_id text;
alter table public.chat_thread_meta add column if not exists merchant_alias text;
alter table public.chat_thread_meta add column if not exists merchant_archived boolean not null default false;
alter table public.chat_thread_meta add column if not exists merchant_archived_at_ms bigint not null default 0;
alter table public.chat_thread_meta add column if not exists created_at timestamptz default now();
alter table public.chat_thread_meta add column if not exists updated_at timestamptz default now();

update public.chat_thread_meta
set merchant_archived = false
where merchant_archived is null;

update public.chat_thread_meta
set merchant_archived_at_ms = 0
where merchant_archived_at_ms is null;

create index if not exists idx_chat_thread_meta_store_archived
on public.chat_thread_meta(store_id, merchant_archived, updated_at desc);

create index if not exists idx_chat_thread_meta_store_conv
on public.chat_thread_meta(store_id, conversation_id);

create extension if not exists pg_trgm;

create index if not exists idx_chat_thread_meta_store_alias_trgm
on public.chat_thread_meta
using gin (merchant_alias gin_trgm_ops)
where merchant_alias is not null and btrim(merchant_alias) <> '';

create index if not exists idx_chat_conversations_store_customer_seq_lookup
on public.chat_conversations(store_id, customer_seq)
where customer_seq is not null;

-- =========================
-- 10. chat_messages
-- =========================
create table if not exists public.chat_messages (
  id text primary key default ('msg_' || gen_random_uuid()::text),
  conversation_id text,
  store_id text,
  client_id text,
  sender_role text,
  sender_id text,
  body text,
  image_urls jsonb default '[]'::jsonb,
  product_dish_id text,
  quoted_message_id text,
  read_at timestamptz,
  role text,
  direction text,
  text text,
  plain_text text,
  content jsonb,
  has_images boolean default false,
  time_ms bigint,
  is_read boolean default false,
  created_at timestamptz default now()
);

alter table public.chat_messages add column if not exists conversation_id text;
alter table public.chat_messages add column if not exists store_id text;
alter table public.chat_messages add column if not exists client_id text;
alter table public.chat_messages add column if not exists sender_role text;
alter table public.chat_messages add column if not exists sender_id text;
alter table public.chat_messages add column if not exists body text;
alter table public.chat_messages add column if not exists image_urls jsonb default '[]'::jsonb;
alter table public.chat_messages add column if not exists product_dish_id text;
alter table public.chat_messages add column if not exists quoted_message_id text;
alter table public.chat_messages add column if not exists read_at timestamptz;
alter table public.chat_messages add column if not exists role text;
alter table public.chat_messages add column if not exists direction text;
alter table public.chat_messages add column if not exists text text;
alter table public.chat_messages add column if not exists plain_text text;
alter table public.chat_messages add column if not exists content jsonb;
alter table public.chat_messages add column if not exists has_images boolean default false;
alter table public.chat_messages add column if not exists time_ms bigint;
alter table public.chat_messages add column if not exists is_read boolean default false;
alter table public.chat_messages add column if not exists created_at timestamptz default now();

update public.chat_messages set is_read = false where is_read is null;
update public.chat_messages set has_images = false where has_images is null;
update public.chat_messages set image_urls = '[]'::jsonb where image_urls is null;

update public.chat_messages
set sender_role = coalesce(nullif(sender_role, ''), nullif(role, ''))
where sender_role is null or btrim(sender_role) = '';

update public.chat_messages
set body = coalesce(nullif(body, ''), nullif(plain_text, ''), nullif(text, ''), '')
where body is null;

update public.chat_messages
set read_at = created_at
where read_at is null
  and is_read = true;

update public.chat_messages
set plain_text = btrim(regexp_replace(coalesce(text, content::text, ''), '⟪[A-Z]⟫[\s\S]*?⟪/[A-Z]⟫', ' ', 'g'))
where plain_text is null or btrim(plain_text) = '';

update public.chat_messages
set has_images = position('⟪I⟫' in coalesce(text, '')) > 0
where has_images = false and position('⟪I⟫' in coalesce(text, '')) > 0;

update public.chat_messages
set time_ms = floor(extract(epoch from created_at) * 1000)::bigint
where time_ms is null and created_at is not null;

update public.chat_messages m
set store_id = c.store_id,
    client_id = coalesce(m.client_id, c.client_id)
from public.chat_conversations c
where m.conversation_id = c.conversation_id
  and (m.store_id is null or btrim(m.store_id) = '');

update public.chat_messages
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

create index if not exists idx_chat_messages_store_conv_time on public.chat_messages(store_id, conversation_id, time_ms desc);
create index if not exists idx_chat_messages_conv_time on public.chat_messages(conversation_id, time_ms desc);
create index if not exists idx_chat_messages_store_conv_images_time on public.chat_messages(store_id, conversation_id, has_images, time_ms desc);
create index if not exists idx_chat_messages_store_images_time on public.chat_messages(store_id, has_images, time_ms desc);
create index if not exists idx_chat_messages_store_plain_text_trgm on public.chat_messages using gin (plain_text gin_trgm_ops);
create index if not exists idx_chat_messages_store_conv_created on public.chat_messages(store_id, conversation_id, created_at desc);
create index if not exists idx_chat_messages_store_conv_read_sender on public.chat_messages(store_id, conversation_id, sender_role, read_at);
create index if not exists idx_chat_conversations_store_pinned_updated on public.chat_conversations(store_id, pinned, updated_at desc);

do $$
begin
  begin
    alter table public.chat_messages
      add constraint uq_chat_messages_store_id_id unique (store_id, id);
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

do $$
begin
  begin
    alter table public.chat_messages
      add constraint chat_messages_conversation_id_fkey
      foreign key (conversation_id) references public.chat_conversations(conversation_id) on delete cascade;
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

-- =========================
-- 10. chat_relay
-- =========================
create table if not exists public.chat_relay (
  id text primary key default ('relay_' || gen_random_uuid()::text),
  conversation_id text,
  store_id text,
  client_id text,
  from_role text,
  payload jsonb,
  created_at timestamptz default now()
);

alter table public.chat_relay add column if not exists conversation_id text;
alter table public.chat_relay add column if not exists store_id text;
alter table public.chat_relay add column if not exists client_id text;
alter table public.chat_relay add column if not exists from_role text;
alter table public.chat_relay add column if not exists payload jsonb;
alter table public.chat_relay add column if not exists created_at timestamptz default now();

update public.chat_relay r
set store_id = c.store_id,
    client_id = coalesce(r.client_id, c.client_id)
from public.chat_conversations c
where r.conversation_id = c.conversation_id
  and (r.store_id is null or btrim(r.store_id) = '');

update public.chat_relay
set store_id = public.ndjc_migration_store_id()
where public.ndjc_migration_store_id() is not null
  and (store_id is null or btrim(store_id) = '');

create index if not exists idx_chat_relay_store_conv_created on public.chat_relay(store_id, conversation_id, created_at desc);
create index if not exists idx_chat_relay_store_id_id on public.chat_relay(store_id, id);

do $$
begin
  begin
    alter table public.chat_relay
      add constraint uq_chat_relay_store_id_id unique (store_id, id);
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

do $$
begin
  begin
    alter table public.chat_relay
      add constraint chat_relay_conversation_id_fkey
      foreign key (conversation_id) references public.chat_conversations(conversation_id) on delete cascade;
  exception
    when duplicate_object then null;
    when others then null;
  end;
end $$;

-- =========================
-- 11. chat_thread_summaries view
-- =========================
drop view if exists public.chat_thread_summaries;

create view public.chat_thread_summaries
with (security_invoker = true)
as
select
  c.conversation_id,
  c.store_id,
  c.client_id,
  c.customer_seq,
  c.customer_name,
  c.customer_contact,
  c.pinned,
  c.merchant_auth_user_id,
  tm.merchant_alias,
  coalesce(
    nullif(btrim(tm.merchant_alias), ''),
    nullif(btrim(c.customer_name), ''),
    case
      when c.customer_seq is not null and c.customer_seq > 0
      then 'Customer #' || c.customer_seq::text
      else nullif(btrim(c.client_id), '')
    end,
    'Customer'
  ) as display_name,
  coalesce(raw_message.raw_text, '') as last_preview,
  case
    when latest_message.effective_time_ms is not null
    then to_timestamp(latest_message.effective_time_ms / 1000.0)
    else null
  end as last_message_at,
  case
    when latest_message.effective_time_ms is not null
    then greatest(to_timestamp(latest_message.effective_time_ms / 1000.0), c.updated_at)
    else c.updated_at
  end as updated_at,
  coalesce(
    nullif(btrim(tm.merchant_alias), ''),
    nullif(btrim(c.customer_name), ''),
    case
      when c.customer_seq is not null and c.customer_seq > 0
      then 'Customer #' || c.customer_seq::text
      else nullif(btrim(c.client_id), '')
    end,
    'Customer'
  ) as title,
  coalesce(raw_message.raw_text, '') as last_message,
  coalesce(unread.unread_count, 0)::integer as unread_count
from public.chat_conversations c
left join public.chat_thread_meta tm
  on tm.store_id = c.store_id
 and tm.conversation_id = c.conversation_id
 and tm.merchant_archived = false
left join lateral (
  select
    m.id,
    m.role,
    m.sender_role,
    m.text,
    m.plain_text,
    m.body,
    m.content,
    m.has_images,
    m.image_urls,
    m.time_ms,
    m.created_at,
    coalesce(
      m.time_ms,
      floor(extract(epoch from m.created_at) * 1000)::bigint
    ) as effective_time_ms
  from public.chat_messages m
  where m.conversation_id = c.conversation_id
    and m.store_id = c.store_id
  order by coalesce(
    m.time_ms,
    floor(extract(epoch from m.created_at) * 1000)::bigint
  ) desc nulls last,
  m.created_at desc
  limit 1
) latest_message on true
left join lateral (
  select
    coalesce(
      nullif(latest_message.text, ''),
      nullif(latest_message.body, ''),
      nullif(latest_message.content::text, ''),
      nullif(latest_message.plain_text, ''),
      ''
    ) as raw_source
) raw_source_message on true
left join lateral (
  select
    case
      when raw_source_message.raw_source like '%⟪B⟫%' and raw_source_message.raw_source like '%⟪/B⟫%' then
        raw_source_message.raw_source
      when raw_source_message.raw_source like '%⟪P⟫%' and raw_source_message.raw_source like '%⟪/P⟫%' then
        raw_source_message.raw_source
      when raw_source_message.raw_source like '%⟪I⟫%' and raw_source_message.raw_source like '%⟪/I⟫%' then
        raw_source_message.raw_source
      when coalesce(latest_message.has_images, false) = true then
        '[Photo]'
      when jsonb_typeof(coalesce(latest_message.image_urls, '[]'::jsonb)) = 'array'
        and jsonb_array_length(coalesce(latest_message.image_urls, '[]'::jsonb)) > 0 then
        '[Photo]'
      when raw_source_message.raw_source like '%((I))%' then
        '[Photo]'
      else
        raw_source_message.raw_source
    end as raw_text
) raw_message on true
left join lateral (
  select
    count(*) filter (
      where lower(coalesce(m.role, m.sender_role, '')) in ('guest', 'client', 'visitor', 'user')
        and coalesce(m.is_read, false) = false
    )::integer as unread_count
  from public.chat_messages m
  where m.conversation_id = c.conversation_id
    and m.store_id = c.store_id
) unread on true;

-- =========================
-- 12. not null 收口
-- =========================
alter table public.store_memberships alter column store_id set not null;
alter table public.store_memberships alter column auth_user_id set not null;
alter table public.categories alter column store_id set not null;
alter table public.dishes alter column store_id set not null;
alter table public.dish_images alter column store_id set not null;
alter table public.store_profiles alter column store_id set not null;
alter table public.store_pwa_profiles alter column store_id set not null;
alter table public.announcements alter column store_id set not null;
alter table public.leads alter column store_id set not null;
alter table public.appointment_settings alter column store_id set not null;
alter table public.push_devices alter column store_id set not null;
alter table public.chat_conversations alter column store_id set not null;
alter table public.chat_thread_meta alter column store_id set not null;
alter table public.chat_thread_meta alter column conversation_id set not null;
alter table public.chat_messages alter column store_id set not null;
alter table public.chat_relay alter column store_id set not null;

-- =========================
-- 13. RLS 开启
-- =========================
alter table public.stores enable row level security;
alter table public.store_memberships enable row level security;
alter table public.categories enable row level security;
alter table public.dishes enable row level security;
alter table public.dish_images enable row level security;
alter table public.store_profiles enable row level security;
alter table public.store_pwa_profiles enable row level security;
alter table public.announcements enable row level security;
alter table public.leads enable row level security;
alter table public.appointment_settings enable row level security;
alter table public.appointment_requests enable row level security;
alter table public.push_devices enable row level security;
alter table public.chat_conversations enable row level security;
alter table public.chat_thread_meta enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_relay enable row level security;

-- =========================
-- 14. RLS policies
-- =========================

-- stores
drop policy if exists stores_select_merchant_member on public.stores;

create policy stores_select_merchant_member on public.stores
for select to authenticated
using (
  public.can_manage_store(store_id)
);

-- categories
drop policy if exists categories_select_public_or_merchant on public.categories;
drop policy if exists "pwa scoped read categories" on public.categories;
drop policy if exists categories_insert_merchant on public.categories;
drop policy if exists categories_update_merchant on public.categories;
drop policy if exists categories_delete_merchant on public.categories;
drop policy if exists categories_select_same_store on public.categories;
drop policy if exists "Allow read for all users" on public.categories;
drop policy if exists "Enable read access for all users" on public.categories;
drop policy if exists "dev_allow_all_anon" on public.categories;

create policy "pwa scoped read categories"
on public.categories
for select to anon, authenticated
using (
  public.can_read_public_store(store_id)
  or public.can_manage_store(store_id)
);

create policy categories_insert_merchant on public.categories
for insert to authenticated
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy categories_update_merchant on public.categories
for update to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy categories_delete_merchant on public.categories
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- dishes
drop policy if exists dishes_select_public_or_merchant on public.dishes;
drop policy if exists "pwa scoped read dishes" on public.dishes;
drop policy if exists dishes_insert_merchant on public.dishes;
drop policy if exists dishes_update_merchant on public.dishes;
drop policy if exists dishes_delete_merchant on public.dishes;
drop policy if exists dishes_select_same_store on public.dishes;
drop policy if exists "Allow read for all users" on public.dishes;
drop policy if exists "dev_allow_all_anon" on public.dishes;

create policy "pwa scoped read dishes"
on public.dishes
for select to anon, authenticated
using (
  (
    public.can_read_public_store(store_id)
    and coalesce(hidden, false) = false
  )
  or public.can_manage_store(store_id)
);

create policy dishes_insert_merchant on public.dishes
for insert to authenticated
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy dishes_update_merchant on public.dishes
for update to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy dishes_delete_merchant on public.dishes
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- dish_images
drop policy if exists dish_images_select_public_or_merchant on public.dish_images;
drop policy if exists dish_images_insert_merchant on public.dish_images;
drop policy if exists dish_images_update_merchant on public.dish_images;
drop policy if exists dish_images_delete_merchant on public.dish_images;
drop policy if exists dish_images_select_same_store on public.dish_images;
drop policy if exists "allow_read_public" on public.dish_images;
drop policy if exists "dev_allow_all_anon" on public.dish_images;

drop policy if exists "pwa scoped read dish_images" on public.dish_images;

create policy "pwa scoped read dish_images"
on public.dish_images
for select to anon, authenticated
using (
  public.can_read_public_store(store_id)
  or public.can_manage_store(store_id)
);

create policy dish_images_insert_merchant on public.dish_images
for insert to authenticated
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy dish_images_update_merchant on public.dish_images
for update to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy dish_images_delete_merchant on public.dish_images
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- store_profiles
drop policy if exists store_profiles_select_public_or_merchant on public.store_profiles;
drop policy if exists "pwa scoped read store_profiles" on public.store_profiles;
drop policy if exists store_profiles_insert_merchant on public.store_profiles;
drop policy if exists store_profiles_update_merchant on public.store_profiles;
drop policy if exists store_profiles_delete_merchant on public.store_profiles;
drop policy if exists store_profiles_select_same_store on public.store_profiles;

create policy "pwa scoped read store_profiles"
on public.store_profiles
for select to anon, authenticated
using (
  public.can_read_public_store(store_id)
  or public.can_manage_store(store_id)
);

create policy store_profiles_insert_merchant on public.store_profiles
for insert to authenticated
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy store_profiles_update_merchant on public.store_profiles
for update to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy store_profiles_delete_merchant on public.store_profiles
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- store_pwa_profiles
drop policy if exists store_pwa_profiles_select_public_or_merchant on public.store_pwa_profiles;
drop policy if exists "pwa scoped read store_pwa_profiles" on public.store_pwa_profiles;
drop policy if exists store_pwa_profiles_insert_merchant on public.store_pwa_profiles;
drop policy if exists store_pwa_profiles_update_merchant on public.store_pwa_profiles;
drop policy if exists store_pwa_profiles_delete_merchant on public.store_pwa_profiles;
drop policy if exists store_pwa_profiles_select_same_store on public.store_pwa_profiles;
drop policy if exists "store_pwa_profiles_public_read" on public.store_pwa_profiles;

create policy "pwa scoped read store_pwa_profiles"
on public.store_pwa_profiles
for select to anon, authenticated
using (
  public.can_read_public_store(store_id)
  or public.can_manage_store(store_id)
);

create policy store_pwa_profiles_insert_merchant on public.store_pwa_profiles
for insert to authenticated
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy store_pwa_profiles_update_merchant on public.store_pwa_profiles
for update to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy store_pwa_profiles_delete_merchant on public.store_pwa_profiles
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- announcements
drop policy if exists announcements_select_all on public.announcements;
drop policy if exists announcements_insert_all on public.announcements;
drop policy if exists announcements_update_all on public.announcements;
drop policy if exists announcements_delete_all on public.announcements;
drop policy if exists announcements_select_public_or_merchant on public.announcements;
drop policy if exists "pwa scoped read published announcements" on public.announcements;
drop policy if exists announcements_insert_merchant on public.announcements;
drop policy if exists announcements_update_merchant on public.announcements;
drop policy if exists announcements_delete_merchant on public.announcements;
drop policy if exists announcements_select_same_store on public.announcements;

create policy "pwa scoped read published announcements"
on public.announcements
for select to anon, authenticated
using (
  (
    public.can_read_public_store(store_id)
    and status = 'published'
  )
  or public.can_manage_store(store_id)
);

create policy announcements_insert_merchant on public.announcements
for insert to authenticated
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy announcements_update_merchant on public.announcements
for update to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy announcements_delete_merchant on public.announcements
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- leads
drop policy if exists leads_select_merchant on public.leads;
drop policy if exists leads_insert_merchant on public.leads;
drop policy if exists leads_update_merchant on public.leads;
drop policy if exists leads_delete_merchant on public.leads;
drop policy if exists leads_select_same_store on public.leads;

create policy leads_select_merchant on public.leads
for select to authenticated
using (public.can_manage_store(store_id));

create policy leads_insert_merchant on public.leads
for insert to authenticated
with check (public.can_manage_store(store_id));

create policy leads_update_merchant on public.leads
for update to authenticated
using (public.can_manage_store(store_id))
with check (public.can_manage_store(store_id));

create policy leads_delete_merchant on public.leads
for delete to authenticated
using (public.can_manage_store(store_id));

-- appointment_settings
drop policy if exists appointment_settings_select_public_or_merchant on public.appointment_settings;
drop policy if exists appointment_settings_insert_merchant on public.appointment_settings;
drop policy if exists appointment_settings_update_merchant on public.appointment_settings;
drop policy if exists appointment_settings_delete_merchant on public.appointment_settings;

create policy appointment_settings_select_public_or_merchant
on public.appointment_settings
for select to anon, authenticated
using (
  public.can_read_public_store(store_id)
  or public.can_manage_store(store_id)
);

create policy appointment_settings_insert_merchant
on public.appointment_settings
for insert to authenticated
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy appointment_settings_update_merchant
on public.appointment_settings
for update to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy appointment_settings_delete_merchant
on public.appointment_settings
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

drop policy if exists appointment_requests_select_public_or_merchant on public.appointment_requests;
drop policy if exists appointment_requests_insert_public on public.appointment_requests;
drop policy if exists appointment_requests_update_public_or_merchant on public.appointment_requests;
drop policy if exists appointment_requests_delete_merchant on public.appointment_requests;

create policy appointment_requests_select_public_or_merchant
on public.appointment_requests
for select to anon, authenticated
using (
  public.can_manage_store(store_id)
  or public.can_chat_public_store(store_id, client_id)
);

create policy appointment_requests_insert_public
on public.appointment_requests
for insert to anon, authenticated
with check (
  public.can_chat_public_store(store_id, client_id)
  and public.can_write_store(store_id)
  and lower(coalesce(status, 'pending')) = 'pending'
);

create policy appointment_requests_update_public_or_merchant
on public.appointment_requests
for update to anon, authenticated
using (
  public.can_manage_store(store_id)
  or public.can_chat_public_store(store_id, client_id)
)
with check (
  (
    public.can_manage_store(store_id)
    and public.can_write_store(store_id)
  )
  or (
    public.can_chat_public_store(store_id, client_id)
    and public.can_write_store(store_id)
    and lower(coalesce(status, 'pending')) = 'cancelled'
  )
);

create policy appointment_requests_delete_merchant
on public.appointment_requests
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

grant select on public.appointment_settings to anon, authenticated;
grant select, insert, update, delete on public.appointment_settings to authenticated;

grant select, insert, update on public.appointment_requests to anon, authenticated;
grant select, insert, update, delete on public.appointment_requests to authenticated;

-- push_devices
drop policy if exists push_devices_select_public_or_merchant on public.push_devices;
drop policy if exists push_devices_insert_public_or_merchant on public.push_devices;
drop policy if exists push_devices_update_public_or_merchant on public.push_devices;
drop policy if exists push_devices_delete_merchant on public.push_devices;
drop policy if exists push_devices_select_same_store on public.push_devices;
drop policy if exists push_devices_insert_merchant on public.push_devices;
drop policy if exists push_devices_update_merchant on public.push_devices;
drop policy if exists push_devices_insert_public_announcement on public.push_devices;
drop policy if exists push_devices_insert_public_chat_client on public.push_devices;
drop policy if exists push_devices_insert_public_appointment_client on public.push_devices;
drop policy if exists push_devices_insert_merchant_only on public.push_devices;
drop policy if exists push_devices_update_public_announcement on public.push_devices;
drop policy if exists push_devices_update_public_chat_client on public.push_devices;
drop policy if exists push_devices_update_public_appointment_client on public.push_devices;
drop policy if exists push_devices_update_merchant_only on public.push_devices;
drop policy if exists push_devices_select_merchant_only on public.push_devices;
drop policy if exists push_devices_delete_merchant_only on public.push_devices;
drop policy if exists push_devices_public_insert on public.push_devices;
drop policy if exists push_devices_public_insert_simple on public.push_devices;
drop policy if exists push_devices_update_public_or_merchant on public.push_devices;
drop policy if exists push_devices_insert_public_or_merchant on public.push_devices;

create policy push_devices_select_merchant_only
on public.push_devices
for select
to authenticated
using (
  public.can_manage_store(store_id)
);

create policy push_devices_insert_public_announcement
on public.push_devices
for insert
to anon, authenticated
with check (
  audience = 'announcement_subscriber'
  and public.can_read_public_store(store_id)
  and token is not null
  and btrim(token) <> ''
);

create policy push_devices_insert_public_chat_client
on public.push_devices
for insert
to anon, authenticated
with check (
  audience = 'chat_client'
  and public.can_chat_public_store(store_id, client_id)
  and token is not null
  and btrim(token) <> ''
  and client_id is not null
  and btrim(client_id) <> ''
  and conversation_id is not null
  and btrim(conversation_id) <> ''
);

create policy push_devices_insert_public_appointment_client
on public.push_devices
for insert
to anon, authenticated
with check (
  audience = 'appointment_client'
  and public.can_read_public_store(store_id)
  and token is not null
  and btrim(token) <> ''
  and client_id is not null
  and btrim(client_id) <> ''
);

create policy push_devices_insert_merchant_only
on public.push_devices
for insert
to authenticated
with check (
  audience in ('chat_merchant', 'appointment_merchant')
  and public.can_manage_store(store_id)
  and public.can_write_store(store_id)
  and token is not null
  and btrim(token) <> ''
);

create policy push_devices_update_public_announcement
on public.push_devices
for update
to anon, authenticated
using (
  audience = 'announcement_subscriber'
  and public.can_read_public_store(store_id)
)
with check (
  audience = 'announcement_subscriber'
  and public.can_read_public_store(store_id)
  and token is not null
  and btrim(token) <> ''
);

create policy push_devices_update_public_chat_client
on public.push_devices
for update
to anon, authenticated
using (
  audience = 'chat_client'
  and public.can_chat_public_store(store_id, client_id)
)
with check (
  audience = 'chat_client'
  and public.can_chat_public_store(store_id, client_id)
  and token is not null
  and btrim(token) <> ''
  and client_id is not null
  and btrim(client_id) <> ''
  and conversation_id is not null
  and btrim(conversation_id) <> ''
);

create policy push_devices_update_public_appointment_client
on public.push_devices
for update
to anon, authenticated
using (
  audience = 'appointment_client'
  and public.can_read_public_store(store_id)
)
with check (
  audience = 'appointment_client'
  and public.can_read_public_store(store_id)
  and token is not null
  and btrim(token) <> ''
  and client_id is not null
  and btrim(client_id) <> ''
);

create policy push_devices_update_merchant_only
on public.push_devices
for update
to authenticated
using (
  audience in ('chat_merchant', 'appointment_merchant')
  and public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  audience in ('chat_merchant', 'appointment_merchant')
  and public.can_manage_store(store_id)
  and public.can_write_store(store_id)
  and token is not null
  and btrim(token) <> ''
);

create policy push_devices_delete_merchant_only
on public.push_devices
for delete
to authenticated
using (
  audience in ('chat_merchant', 'appointment_merchant')
  and public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- chat_conversations
drop policy if exists chat_conversations_select_public_chat_or_merchant on public.chat_conversations;
drop policy if exists chat_conversations_insert_public_chat_or_merchant on public.chat_conversations;
drop policy if exists chat_conversations_update_merchant on public.chat_conversations;
drop policy if exists chat_conversations_delete_merchant on public.chat_conversations;
drop policy if exists chat_conversations_select_same_store on public.chat_conversations;
drop policy if exists chat_conversations_insert_merchant on public.chat_conversations;
drop policy if exists chat_conversations_update_merchant on public.chat_conversations;
drop policy if exists chat_conversations_delete_merchant on public.chat_conversations;

drop policy if exists chat_conversations_select_public_chat_or_merchant on public.chat_conversations;
drop policy if exists chat_conversations_select_public_chat_or_merchant_debug on public.chat_conversations;
drop policy if exists chat_conversations_select_public_chat_or_merchant_open_debug on public.chat_conversations;

create policy chat_conversations_select_public_chat_or_merchant
on public.chat_conversations
for select
to anon, authenticated
using (
  public.can_manage_store(store_id)
  or public.can_chat_public_store(store_id, client_id)
);

create policy chat_conversations_insert_public_chat_or_merchant
on public.chat_conversations
for insert
to anon, authenticated
with check (
  (
    public.can_manage_store(store_id)
    and public.can_write_store(store_id)
  )
  or (
    public.can_chat_public_store(store_id, client_id)
    and public.can_write_store(store_id)
  )
);

drop policy if exists chat_conversations_update_merchant on public.chat_conversations;
drop policy if exists chat_conversations_update_public_chat_or_merchant on public.chat_conversations;

create policy chat_conversations_update_public_chat_or_merchant
on public.chat_conversations
for update
to anon, authenticated
using (
  (
    public.can_manage_store(store_id)
    and public.can_write_store(store_id)
  )
  or (
    public.can_chat_public_store(store_id, client_id)
    and public.can_write_store(store_id)
  )
)
with check (
  (
    public.can_manage_store(store_id)
    and public.can_write_store(store_id)
  )
  or (
    public.can_chat_public_store(store_id, client_id)
    and public.can_write_store(store_id)
  )
);

create policy chat_conversations_delete_merchant
on public.chat_conversations
for delete
to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- chat_thread_meta
drop policy if exists chat_thread_meta_select_merchant on public.chat_thread_meta;
drop policy if exists chat_thread_meta_insert_merchant on public.chat_thread_meta;
drop policy if exists chat_thread_meta_update_merchant on public.chat_thread_meta;
drop policy if exists chat_thread_meta_delete_merchant on public.chat_thread_meta;

create policy chat_thread_meta_select_merchant on public.chat_thread_meta
for select to authenticated
using (public.can_manage_store(store_id));

create policy chat_thread_meta_insert_merchant on public.chat_thread_meta
for insert to authenticated
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy chat_thread_meta_update_merchant on public.chat_thread_meta
for update to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy chat_thread_meta_delete_merchant on public.chat_thread_meta
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- chat_messages
drop policy if exists chat_messages_select_public_chat_or_merchant on public.chat_messages;
drop policy if exists chat_messages_insert_public_chat_or_merchant on public.chat_messages;
drop policy if exists chat_messages_update_merchant on public.chat_messages;
drop policy if exists chat_messages_delete_merchant on public.chat_messages;
drop policy if exists chat_messages_select_same_store on public.chat_messages;
drop policy if exists chat_messages_insert_merchant on public.chat_messages;
drop policy if exists chat_messages_update_merchant on public.chat_messages;
drop policy if exists chat_messages_delete_merchant on public.chat_messages;

drop policy if exists chat_messages_select_public_chat_or_merchant on public.chat_messages;
drop policy if exists chat_messages_select_public_chat_or_merchant_debug on public.chat_messages;
drop policy if exists chat_messages_select_public_chat_or_merchant_open_debug on public.chat_messages;

create policy chat_messages_select_public_chat_or_merchant
on public.chat_messages
for select
to anon, authenticated
using (
  public.can_manage_store(store_id)
  or public.can_chat_public_store(store_id, client_id)
);

create policy chat_messages_insert_public_chat_or_merchant
on public.chat_messages
for insert
to anon, authenticated
with check (
  (
    public.can_manage_store(store_id)
    and public.can_write_store(store_id)
    and lower(coalesce(sender_role, role, '')) in ('merchant', 'admin')
  )
  or (
    public.can_chat_public_store(store_id, client_id)
    and public.can_write_store(store_id)
    and lower(coalesce(sender_role, role, '')) in ('client', 'user', 'guest', 'visitor')
  )
);

create policy chat_messages_update_public_chat_or_merchant
on public.chat_messages
for update
to anon, authenticated
using (
  (
    public.can_manage_store(store_id)
    and public.can_write_store(store_id)
  )
  or (
    public.can_chat_public_store(store_id, client_id)
    and public.can_write_store(store_id)
  )
)
with check (
  (
    public.can_manage_store(store_id)
    and public.can_write_store(store_id)
  )
  or (
    public.can_chat_public_store(store_id, client_id)
    and public.can_write_store(store_id)
  )
);

create policy chat_messages_delete_merchant
on public.chat_messages
for delete
to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

-- chat_relay
drop policy if exists chat_relay_select_public_chat_or_merchant on public.chat_relay;
drop policy if exists chat_relay_insert_public_chat_or_merchant on public.chat_relay;
drop policy if exists chat_relay_update_merchant on public.chat_relay;
drop policy if exists chat_relay_delete_merchant on public.chat_relay;
drop policy if exists chat_relay_select_same_store on public.chat_relay;
drop policy if exists chat_relay_insert_merchant on public.chat_relay;
drop policy if exists chat_relay_update_merchant on public.chat_relay;
drop policy if exists chat_relay_delete_merchant on public.chat_relay;

drop policy if exists chat_relay_select_public_chat_or_merchant on public.chat_relay;
drop policy if exists chat_relay_select_public_chat_or_merchant_debug on public.chat_relay;
drop policy if exists chat_relay_select_public_chat_or_merchant_open_debug on public.chat_relay;

create policy chat_relay_select_public_chat_or_merchant
on public.chat_relay
for select
to anon, authenticated
using (
  public.can_manage_store(store_id)
  or public.can_chat_public_store(store_id, client_id)
);

create policy chat_relay_insert_public_chat_or_merchant
on public.chat_relay
for insert
to anon, authenticated
with check (
  (
    public.can_manage_store(store_id)
    and public.can_write_store(store_id)
  )
  or (
    public.can_chat_public_store(store_id, client_id)
    and public.can_write_store(store_id)
  )
);

create policy chat_relay_update_merchant on public.chat_relay
for update to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
)
with check (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

create policy chat_relay_delete_merchant on public.chat_relay
for delete to authenticated
using (
  public.can_manage_store(store_id)
  and public.can_write_store(store_id)
);

commit;

-- =========================
-- 15. 执行后检查
-- =========================
-- 1) 检查 store_id 字段是否齐全
-- select table_name, column_name, data_type
-- from information_schema.columns
-- where table_schema = 'public'
--   and table_name in (
--     'store_memberships','categories','dishes','dish_images','store_profiles','announcements',
--     'leads','push_devices','chat_conversations','chat_thread_meta','chat_messages','chat_relay'
--   )
-- order by table_name, ordinal_position;
--
-- 2) 检查 RLS policy 是否替换成功
-- select schemaname, tablename, policyname, roles, cmd
-- from pg_policies
-- where schemaname = 'public'
--   and tablename in (
--     'store_memberships','categories','dishes','dish_images','store_profiles','announcements',
--     'leads','push_devices','chat_conversations','chat_messages','chat_relay'
--   )
-- order by tablename, policyname;
--
-- 3) 检查游客可见公告是否只剩 published
-- select id, store_id, status, created_at
-- from public.announcements
-- where public.can_read_public_store(store_id)
--   and status = 'published'
-- order by created_at desc;
--
-- 4) 检查游客 chat 是否按 client_id 隔离
-- select conversation_id, store_id, client_id, updated_at
-- from public.chat_conversations
-- where public.can_chat_public_store(store_id, client_id)
-- order by updated_at desc;

-- =========================
-- 16. 推荐的项目固定参数
-- =========================
-- 1) 正式运行时：
--    App 请求头必须携带
--    X-NDJC-Store-Id:  YOUR_STORE_ID
--    X-NDJC-Client-Id: YOUR_CLIENT_ID
--
--    数据库函数 public.ndjc_current_store_id() / public.ndjc_current_client_id()
--    会从 request.headers 中按小写 key 读取：
--    x-ndjc-store-id / x-ndjc-client-id
--
-- 2) SQL Editor / 手工排查兜底：
--    set ndjc.store_id = 'YOUR_STORE_ID';
--    set ndjc.client_id = 'YOUR_CLIENT_ID';
--
-- 3) 若你需要角色级默认值（仅用于非 HTTP 手工排查，不替代正式请求头）：
--    alter role anon set ndjc.store_id = 'YOUR_STORE_ID';
--    alter role authenticated set ndjc.store_id = 'YOUR_STORE_ID';
--
-- 4) 商家账号正式模型：
--    密码与登录 token 由 Supabase Auth 管理；
--    业务数据库通过 public.store_memberships 把 auth_user_id 绑定到 store_id；
--    public.can_manage_store(store_id) 基于 auth.uid() 与绑定关系判断商家后台权限。



-- =========================
-- 17. STORAGE（图片上传权限）【v1.6 store_id 路径隔离版】
-- =========================

insert into storage.buckets (id, name, public)
values
  ('dish-images', 'dish-images', true),
  ('store-images', 'store-images', true),
  ('announcement-images', 'announcement-images', true),
  ('chat-images', 'chat-images', true)
on conflict (id) do nothing;

-- storage.objects 默认已开启 RLS
-- 约定对象路径第一段必须是 store_id。
-- PWA / APK 上传 Storage 时必须使用以下路径结构：
--
-- dish-images:
--   {store_id}/{file_name}
--   示例：store_showcase_paid_000023/dish_001.webp
--
-- store-images:
--   {store_id}/{file_name}
--   示例：store_showcase_paid_000023/store_cover.webp
--   PWA App 图标固定路径示例：store_showcase_paid_000023/pwa-icon.png
--
-- announcement-images:
--   {store_id}/{file_name}
--   示例：store_showcase_paid_000023/announcement_001.webp
--
-- chat-images:
--   {store_id}/{client_id}/{file_name}
--   示例：store_showcase_paid_000023/client_xxx/chat_001.webp
--
-- 注意：
-- 1. Storage bucket_id 本身不是隔离边界。
-- 2. 路径第一段 store_id 才是商户隔离边界。
-- 3. chat-images 第二段 client_id 是游客聊天隔离边界。
-- 4. 如果 PWA / APK 上传路径不符合此结构，Storage RLS 会拒绝上传。

-- dish-images
drop policy if exists "dish_images_public_read" on storage.objects;
drop policy if exists "dish_images_insert_merchant" on storage.objects;
drop policy if exists "dish_images_update_merchant" on storage.objects;
drop policy if exists "dish_images_delete_merchant" on storage.objects;

create policy "dish_images_public_read"
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'dish-images'
  and public.can_read_public_store((storage.foldername(name))[1])
);

create policy "dish_images_insert_merchant"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'dish-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);

create policy "dish_images_update_merchant"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'dish-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
)
with check (
  bucket_id = 'dish-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);

create policy "dish_images_delete_merchant"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'dish-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);

-- store-images
drop policy if exists "store_images_public_read" on storage.objects;
drop policy if exists "store_images_insert_merchant" on storage.objects;
drop policy if exists "store_images_update_merchant" on storage.objects;
drop policy if exists "store_images_delete_merchant" on storage.objects;

create policy "store_images_public_read"
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'store-images'
  and public.can_read_public_store((storage.foldername(name))[1])
);

create policy "store_images_insert_merchant"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'store-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);

create policy "store_images_update_merchant"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'store-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
)
with check (
  bucket_id = 'store-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);

create policy "store_images_delete_merchant"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'store-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);

-- announcement-images
drop policy if exists "announcement_images_public_read" on storage.objects;
drop policy if exists "announcement_images_insert_merchant" on storage.objects;
drop policy if exists "announcement_images_update_merchant" on storage.objects;
drop policy if exists "announcement_images_delete_merchant" on storage.objects;

create policy "announcement_images_public_read"
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'announcement-images'
  and public.can_read_public_store((storage.foldername(name))[1])
);

create policy "announcement_images_insert_merchant"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'announcement-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);

create policy "announcement_images_update_merchant"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'announcement-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
)
with check (
  bucket_id = 'announcement-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);

create policy "announcement_images_delete_merchant"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'announcement-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);

-- chat-images
drop policy if exists "chat_images_public_read" on storage.objects;
drop policy if exists "chat_images_insert_public_or_merchant" on storage.objects;
drop policy if exists "chat_images_update_public_or_merchant" on storage.objects;
drop policy if exists "chat_images_delete_merchant" on storage.objects;

create policy "chat_images_public_read"
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'chat-images'
  and (
    public.can_chat_public_store(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2]
    )
    or public.can_manage_store((storage.foldername(name))[1])
  )
);

create policy "chat_images_insert_public_or_merchant"
on storage.objects
for insert
to anon, authenticated
with check (
  bucket_id = 'chat-images'
  and (
    public.can_chat_public_store(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2]
    )
    or (
      public.can_manage_store((storage.foldername(name))[1])
      and public.can_write_store((storage.foldername(name))[1])
    )
  )
);

create policy "chat_images_update_public_or_merchant"
on storage.objects
for update
to anon, authenticated
using (
  bucket_id = 'chat-images'
  and (
    public.can_chat_public_store(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2]
    )
    or (
      public.can_manage_store((storage.foldername(name))[1])
      and public.can_write_store((storage.foldername(name))[1])
    )
  )
)
with check (
  bucket_id = 'chat-images'
  and (
    public.can_chat_public_store(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2]
    )
    or (
      public.can_manage_store((storage.foldername(name))[1])
      and public.can_write_store((storage.foldername(name))[1])
    )
  )
);

create policy "chat_images_delete_merchant"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'chat-images'
  and public.can_manage_store((storage.foldername(name))[1])
  and public.can_write_store((storage.foldername(name))[1])
);
-- =========================
-- 18. store_usage_stats
-- =========================
create table if not exists public.store_usage_stats (
  store_id text primary key,
  last_input_at timestamptz,
  writes_24h integer not null default 0,
  writes_7d integer not null default 0,
  items_count integer not null default 0,
  announcements_count integer not null default 0,
  messages_7d integer not null default 0,
  leads_7d integer not null default 0,
  updated_at timestamptz not null default now()
);

comment on table public.store_usage_stats is
'NDJC App 云端运营统计表，用于后台全局监控。';

comment on column public.store_usage_stats.last_input_at is
'最近一次业务输入时间。';

comment on column public.store_usage_stats.writes_24h is
'近 24 小时业务写入次数。';

comment on column public.store_usage_stats.writes_7d is
'近 7 天业务写入次数。';

comment on column public.store_usage_stats.items_count is
'当前商品数。';

comment on column public.store_usage_stats.announcements_count is
'当前公告数。';

comment on column public.store_usage_stats.messages_7d is
'近 7 天消息数。';

comment on column public.store_usage_stats.leads_7d is
'近 7 天线索数。';

create or replace function public.refresh_store_usage_stats()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.store_usage_stats (
    store_id,
    last_input_at,
    writes_24h,
    writes_7d,
    items_count,
    announcements_count,
    messages_7d,
    leads_7d,
    updated_at
  )
  select
    s.store_id,
    greatest(
      coalesce(sp.updated_at, to_timestamp(0)),
      coalesce(ann.last_announcement_at, to_timestamp(0)),
      coalesce(msg.last_message_at, to_timestamp(0)),
      coalesce(ld.last_lead_at, to_timestamp(0))
    ) as last_input_at,
    coalesce(ann.announcements_24h, 0)
      + coalesce(msg.messages_24h, 0)
      + coalesce(ld.leads_24h, 0) as writes_24h,
    coalesce(ann.announcements_7d, 0)
      + coalesce(msg.messages_7d, 0)
      + coalesce(ld.leads_7d, 0) as writes_7d,
    coalesce(ds.items_count, 0) as items_count,
    coalesce(ann.announcements_count, 0) as announcements_count,
    coalesce(msg.messages_7d, 0) as messages_7d,
    coalesce(ld.leads_7d, 0) as leads_7d,
    now() as updated_at
  from public.stores s
  left join (
    select
      store_id,
      max(updated_at) as updated_at
    from public.store_profiles
    group by store_id
  ) sp on sp.store_id = s.store_id
  left join (
    select
      store_id,
      count(*)::int as items_count
    from public.dishes
    where hidden = false
    group by store_id
  ) ds on ds.store_id = s.store_id
  left join (
    select
      store_id,
      count(*)::int as announcements_count,
      max(updated_at) as last_announcement_at,
      count(*) filter (where updated_at >= now() - interval '24 hours')::int as announcements_24h,
      count(*) filter (where updated_at >= now() - interval '7 days')::int as announcements_7d
    from public.announcements
    group by store_id
  ) ann on ann.store_id = s.store_id
  left join (
    select
      store_id,
      max(created_at) as last_message_at,
      count(*) filter (where created_at >= now() - interval '24 hours')::int as messages_24h,
      count(*) filter (where created_at >= now() - interval '7 days')::int as messages_7d
    from public.chat_messages
    group by store_id
  ) msg on msg.store_id = s.store_id
  left join (
    select
      store_id,
      max(created_at) as last_lead_at,
      count(*) filter (where created_at >= now() - interval '24 hours')::int as leads_24h,
      count(*) filter (where created_at >= now() - interval '7 days')::int as leads_7d
    from public.leads
    group by store_id
  ) ld on ld.store_id = s.store_id
  on conflict (store_id) do update
  set
    last_input_at = excluded.last_input_at,
    writes_24h = excluded.writes_24h,
    writes_7d = excluded.writes_7d,
    items_count = excluded.items_count,
    announcements_count = excluded.announcements_count,
    messages_7d = excluded.messages_7d,
    leads_7d = excluded.leads_7d,
    updated_at = excluded.updated_at;
end;
$$;

grant execute on function public.refresh_store_usage_stats() to service_role;

do $$
declare
  v_job_id bigint;
begin
  select jobid
  into v_job_id
  from cron.job
  where jobname = 'ndjc_sync_store_lifecycle'
  limit 1;

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'ndjc_sync_store_lifecycle',
    '*/10 * * * *',
    $cron$
    select public.sync_store_lifecycle();
    $cron$
  );
exception
  when undefined_table then
    raise notice 'pg_cron unavailable; run select public.sync_store_lifecycle(); from an external scheduler every 10 minutes.';
  when insufficient_privilege then
    raise notice 'pg_cron permission denied; run select public.sync_store_lifecycle(); from an external scheduler every 10 minutes.';
end $$;

do $$
begin
  perform cron.unschedule(jobid)
  from cron.job
  where jobname = 'ndjc_cleanup_push_devices_daily';

  perform cron.schedule(
    'ndjc_cleanup_push_devices_daily',
    '17 3 * * *',
    $cron$
    select public.cleanup_push_devices(30);
    $cron$
  );
exception
  when undefined_table then
    raise notice 'pg_cron unavailable; run select public.cleanup_push_devices(30); from an external scheduler every day.';
  when insufficient_privilege then
    raise notice 'pg_cron permission denied; run select public.cleanup_push_devices(30); from an external scheduler every day.';
end $$;

begin;

-- Booking conflict protection. Existing bookings have no duration; preserve them
-- using a 30-minute snapshot. Local times are stored in the merchant's wall clock.
lock table public.appointment_requests in access exclusive mode;

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

alter table public.appointment_settings
  add column if not exists default_duration_minutes integer not null default 30,
  add column if not exists store_time_zone text;
alter table public.appointment_settings
  add constraint appointment_settings_duration_check
  check (default_duration_minutes between 1 and 1440);

alter table public.dishes
  add column if not exists booking_duration_minutes integer;
alter table public.dishes
  add constraint dishes_booking_duration_check
  check (booking_duration_minutes is null or booking_duration_minutes between 1 and 1440);

alter table public.appointment_requests
  add column if not exists booking_start_local timestamp without time zone,
  add column if not exists booking_end_local timestamp without time zone,
  add column if not exists booking_duration_minutes integer,
  add column if not exists booking_time_zone text;

do $$
begin
  if exists (
    select 1 from public.appointment_requests
    where preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ) then
    raise exception 'Invalid legacy appointment dates; review before migration';
  end if;
end
$$;

update public.appointment_requests
set booking_start_local = (preferred_date || ' ' || preferred_time)::timestamp,
    booking_end_local = (preferred_date || ' ' || preferred_time)::timestamp + interval '30 minutes',
    booking_duration_minutes = 30
where booking_start_local is null;

alter table public.appointment_requests
  alter column booking_start_local set not null,
  alter column booking_end_local set not null,
  alter column booking_duration_minutes set not null,
  add constraint appointment_requests_duration_check
    check (booking_duration_minutes between 1 and 1440
      and booking_end_local = booking_start_local + make_interval(mins => booking_duration_minutes));

-- The exclusion constraint checks all rows regardless of the caller's RLS visibility.
-- Creating it fails atomically if existing active appointments already overlap.
alter table public.appointment_requests
  add constraint appointment_requests_no_overlap
  exclude using gist (
    store_id extensions.gist_text_ops with =,
    tsrange(booking_start_local, booking_end_local, '[)') with &&
  ) where (status in ('pending', 'confirmed'));

create or replace function public.ndjc_prepare_booking_interval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_duration integer;
  v_store_duration integer;
  v_zone text;
  v_enabled boolean;
begin
  if tg_op = 'UPDATE' then
    if row(new.id, new.store_id, new.client_id, new.customer_name,
           new.customer_contact, new.service_title, new.preferred_date,
           new.preferred_time, new.note, new.source_dish_id,
           new.source_price_snapshot, new.source_image_url_snapshot,
           new.source_category_snapshot, new.source_recommended_snapshot,
           new.booking_start_local, new.booking_end_local,
           new.booking_duration_minutes, new.booking_time_zone)
       is distinct from
       row(old.id, old.store_id, old.client_id, old.customer_name,
           old.customer_contact, old.service_title, old.preferred_date,
           old.preferred_time, old.note, old.source_dish_id,
           old.source_price_snapshot, old.source_image_url_snapshot,
           old.source_category_snapshot, old.source_recommended_snapshot,
           old.booking_start_local, old.booking_end_local,
           old.booking_duration_minutes, old.booking_time_zone) then
      -- The existing foreign key may set source_dish_id to null on dish deletion.
      if not (new.source_dish_id is null and old.source_dish_id is not null
        and row(new.id, new.store_id, new.client_id, new.customer_name,
                new.customer_contact, new.service_title, new.preferred_date,
                new.preferred_time, new.note, new.source_price_snapshot,
                new.source_image_url_snapshot, new.source_category_snapshot,
                new.source_recommended_snapshot, new.booking_start_local,
                new.booking_end_local, new.booking_duration_minutes, new.booking_time_zone)
          is not distinct from
            row(old.id, old.store_id, old.client_id, old.customer_name,
                old.customer_contact, old.service_title, old.preferred_date,
                old.preferred_time, old.note, old.source_price_snapshot,
                old.source_image_url_snapshot, old.source_category_snapshot,
                old.source_recommended_snapshot, old.booking_start_local,
                old.booking_end_local, old.booking_duration_minutes, old.booking_time_zone))
      then
        raise exception 'Booking details cannot be changed through status updates'
          using errcode = '22023';
      end if;
    end if;
    if row(new.status, new.cancelled_by, new.cancelled_at)
         is distinct from row(old.status, old.cancelled_by, old.cancelled_at)
       and not coalesce(public.can_manage_store(old.store_id), false)
       and (new.status <> 'cancelled' or new.cancelled_by is distinct from 'customer'
            or old.status not in ('pending', 'confirmed')) then
      raise exception 'Customer may only cancel an active booking' using errcode = '42501';
    end if;
    if old.status = 'cancelled' and old.cancelled_by = 'customer'
       and new.status <> old.status then
      raise exception 'Customer cancelled booking cannot be reopened' using errcode = '22023';
    end if;
    return new;
  end if;

  if new.preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or new.preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid booking date or time' using errcode = '22007';
  end if;

  select s.default_duration_minutes, s.store_time_zone, s.enabled
    into v_store_duration, v_zone, v_enabled
    from public.appointment_settings s where s.store_id = new.store_id;
  if v_enabled is false then
    raise exception 'Booking is disabled' using errcode = '22023';
  end if;
  if v_zone is not null and not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_zone
  ) then
    raise exception 'Invalid store time zone' using errcode = '22023';
  end if;
  if new.source_dish_id is not null then
    select d.booking_duration_minutes into v_duration
      from public.dishes d
      where d.id = new.source_dish_id and d.store_id = new.store_id;
    if not found then
      raise exception 'Booking item is unavailable' using errcode = '22023';
    end if;
  end if;
  new.booking_duration_minutes := coalesce(v_duration, v_store_duration, 30);
  new.booking_time_zone := v_zone;
  new.booking_start_local := (new.preferred_date || ' ' || new.preferred_time)::timestamp;
  new.booking_end_local := new.booking_start_local + make_interval(mins => new.booking_duration_minutes);
  return new;
end
$$;

revoke all on function public.ndjc_prepare_booking_interval() from public;

create trigger trg_ndjc_prepare_booking_interval
before insert or update on public.appointment_requests
for each row execute function public.ndjc_prepare_booking_interval();

create or replace function public.ndjc_submit_booking(p_request_id uuid, p_payload jsonb)
returns setof public.appointment_requests
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store text := p_payload ->> 'store_id';
  v_client text := p_payload ->> 'client_id';
  v_row public.appointment_requests;
begin
  if p_request_id is null or not coalesce(public.can_chat_public_store(v_store, v_client), false)
     or not coalesce(public.can_write_store(v_store), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if nullif(btrim(p_payload ->> 'customer_name'), '') is null
     or nullif(btrim(p_payload ->> 'customer_contact'), '') is null
     or nullif(btrim(p_payload ->> 'service_title'), '') is null then
    raise exception 'Missing booking details' using errcode = '22023';
  end if;

  insert into public.appointment_requests (
    id, store_id, client_id, customer_name, customer_contact, service_title,
    preferred_date, preferred_time, note, source_dish_id, source_price_snapshot,
    source_image_url_snapshot, source_category_snapshot, source_recommended_snapshot, status
  ) values (
    p_request_id, v_store, v_client, p_payload ->> 'customer_name',
    p_payload ->> 'customer_contact', p_payload ->> 'service_title',
    p_payload ->> 'preferred_date', p_payload ->> 'preferred_time',
    coalesce(p_payload ->> 'note', ''), nullif(p_payload ->> 'source_dish_id', '')::uuid,
    p_payload ->> 'source_price_snapshot', p_payload ->> 'source_image_url_snapshot',
    p_payload ->> 'source_category_snapshot',
    coalesce((p_payload ->> 'source_recommended_snapshot')::boolean, false), 'pending'
  ) on conflict (id) do nothing
  returning * into v_row;

  if not found then
    select * into v_row from public.appointment_requests
      where id = p_request_id and store_id = v_store and client_id = v_client;
    if not found or
      row(v_row.customer_name, v_row.customer_contact, v_row.service_title,
          v_row.preferred_date, v_row.preferred_time, v_row.note, v_row.source_dish_id)
      is distinct from
      row(p_payload ->> 'customer_name', p_payload ->> 'customer_contact',
          p_payload ->> 'service_title', p_payload ->> 'preferred_date',
          p_payload ->> 'preferred_time', coalesce(p_payload ->> 'note', ''),
          nullif(p_payload ->> 'source_dish_id', '')::uuid)
    then
      raise exception 'Booking request ID cannot be reused' using errcode = '22023';
    end if;
  end if;
  return next v_row;
end
$$;

revoke all on function public.ndjc_submit_booking(uuid, jsonb) from public;
grant execute on function public.ndjc_submit_booking(uuid, jsonb) to anon, authenticated;

commit;

begin;

-- Validate settings at the database boundary, including writes from older clients.
create or replace function public.ndjc_validate_booking_settings()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.store_time_zone := coalesce(nullif(btrim(new.store_time_zone), ''), 'UTC');
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.store_time_zone) then
    raise exception 'Invalid store time zone' using errcode = '22023';
  end if;
  if new.available_start_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or new.available_end_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or new.available_start_time >= new.available_end_time then
    raise exception 'Invalid booking hours' using errcode = '22023';
  end if;
  return new;
end
$$;
revoke all on function public.ndjc_validate_booking_settings() from public;
drop trigger if exists trg_ndjc_validate_booking_settings on public.appointment_settings;
create trigger trg_ndjc_validate_booking_settings
before insert or update of store_time_zone, available_start_time, available_end_time
on public.appointment_settings for each row execute function public.ndjc_validate_booking_settings();

-- Booking availability is computed in the store's local time. Only availability is public.
create or replace function public.ndjc_booking_slots(p_store_id text, p_dish_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.appointment_settings;
  v_duration integer;
  v_zone text;
  v_notice interval;
  v_today date;
  v_result jsonb;
begin
  if not coalesce(public.can_read_public_store(p_store_id), false)
     and not coalesce(public.can_manage_store(p_store_id), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if not exists (select 1 from public.stores where store_id = p_store_id) then
    raise exception 'Store is unavailable' using errcode = '22023';
  end if;
  select * into s from public.appointment_settings where store_id = p_store_id;
  if not found then
    -- Match the application's defaults until a merchant saves settings.
    s.store_id := p_store_id;
    s.enabled := true;
    s.booking_window_days := 7;
    s.available_start_time := '09:00';
    s.available_end_time := '17:00';
    s.slot_interval_minutes := 30;
    s.closed_days := '[]'::jsonb;
    s.minimum_notice := '2 hours';
    s.default_duration_minutes := 30;
    s.store_time_zone := 'UTC';
  end if;
  if not s.enabled then
    raise exception 'Booking is disabled' using errcode = '22023';
  end if;
  if p_dish_id is not null then
    select booking_duration_minutes into v_duration from public.dishes
      where id = p_dish_id and store_id = p_store_id
        and not coalesce(hidden, false) and not coalesce(sold_out, false);
    if not found then
      raise exception 'Booking item is unavailable' using errcode = '22023';
    end if;
  end if;
  v_duration := coalesce(v_duration, s.default_duration_minutes, 30);
  v_zone := coalesce(nullif(btrim(s.store_time_zone), ''), 'UTC');
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_zone)
     or v_duration not between 1 and 1440
     or s.slot_interval_minutes not in (30, 60)
     or s.available_start_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or s.available_end_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or s.available_start_time >= s.available_end_time then
    raise exception 'Invalid booking settings' using errcode = '22023';
  end if;
  v_notice := case s.minimum_notice
    when 'No notice' then interval '0'
    when '1 hour' then interval '1 hour'
    when '2 hours' then interval '2 hours'
    when '6 hours' then interval '6 hours'
    when '12 hours' then interval '12 hours'
    when '1 day' then interval '1 day'
    when '2 days' then interval '2 days'
    when '3 days' then interval '3 days'
    else null end;
  if v_notice is null then
    raise exception 'Invalid booking notice' using errcode = '22023';
  end if;
  v_today := (now() at time zone v_zone)::date;
  with days as (
    select v_today + n as day,
      coalesce(s.closed_days ? (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[extract(isodow from v_today + n)::integer], false) as closed
    from generate_series(0, s.booking_window_days - 1) n
  ), slots as (
    select d.day, t as starts,
      (t at time zone v_zone) >= now() + v_notice
      and ((t at time zone v_zone) at time zone v_zone) = t
      and not exists (
        select 1 from public.appointment_requests a
        where a.store_id = p_store_id and a.status in ('pending', 'confirmed')
          and tsrange(a.booking_start_local, a.booking_end_local, '[)') &&
              tsrange(t, t + make_interval(mins => v_duration), '[)')
      ) as available
    from days d cross join lateral generate_series(
      d.day + s.available_start_time::time,
      d.day + s.available_end_time::time - make_interval(mins => v_duration),
      make_interval(mins => s.slot_interval_minutes)
    ) t where not d.closed
  ), day_slots as (
    select d.day, d.closed, coalesce(bool_or(sl.available), false) as available,
      coalesce(jsonb_agg(jsonb_build_object('time', to_char(sl.starts, 'HH24:MI'), 'available', sl.available)
        order by sl.starts) filter (where sl.starts is not null), '[]'::jsonb) as times
    from days d left join slots sl on sl.day = d.day group by d.day, d.closed
  )
  select jsonb_build_object('time_zone', v_zone, 'duration_minutes', v_duration,
    'days', coalesce(jsonb_agg(jsonb_build_object('date', day, 'available', available,
      'reason', case when closed then 'Closed' when not available then 'No available times' else '' end,
      'times', times) order by day), '[]'::jsonb))
    into v_result from day_slots;
  return v_result;
end
$$;
revoke all on function public.ndjc_booking_slots(text, uuid) from public;
grant execute on function public.ndjc_booking_slots(text, uuid) to anon, authenticated;

create or replace function public.ndjc_prepare_booking_interval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_duration integer;
  v_store_duration integer;
  v_zone text;
  v_enabled boolean;
  v_slots jsonb;
begin
  if tg_op = 'UPDATE' then
    if row(new.id, new.store_id, new.client_id, new.customer_name,
           new.customer_contact, new.service_title, new.preferred_date,
           new.preferred_time, new.note, new.source_dish_id,
           new.source_price_snapshot, new.source_image_url_snapshot,
           new.source_category_snapshot, new.source_recommended_snapshot,
           new.booking_start_local, new.booking_end_local,
           new.booking_duration_minutes, new.booking_time_zone)
       is distinct from
       row(old.id, old.store_id, old.client_id, old.customer_name,
           old.customer_contact, old.service_title, old.preferred_date,
           old.preferred_time, old.note, old.source_dish_id,
           old.source_price_snapshot, old.source_image_url_snapshot,
           old.source_category_snapshot, old.source_recommended_snapshot,
           old.booking_start_local, old.booking_end_local,
           old.booking_duration_minutes, old.booking_time_zone) then
      -- The existing foreign key may set source_dish_id to null on dish deletion.
      if not (new.source_dish_id is null and old.source_dish_id is not null
        and row(new.id, new.store_id, new.client_id, new.customer_name,
                new.customer_contact, new.service_title, new.preferred_date,
                new.preferred_time, new.note, new.source_price_snapshot,
                new.source_image_url_snapshot, new.source_category_snapshot,
                new.source_recommended_snapshot, new.booking_start_local,
                new.booking_end_local, new.booking_duration_minutes, new.booking_time_zone)
          is not distinct from
            row(old.id, old.store_id, old.client_id, old.customer_name,
                old.customer_contact, old.service_title, old.preferred_date,
                old.preferred_time, old.note, old.source_price_snapshot,
                old.source_image_url_snapshot, old.source_category_snapshot,
                old.source_recommended_snapshot, old.booking_start_local,
                old.booking_end_local, old.booking_duration_minutes, old.booking_time_zone))
      then
        raise exception 'Booking details cannot be changed through status updates'
          using errcode = '22023';
      end if;
    end if;
    if row(new.status, new.cancelled_by, new.cancelled_at)
         is distinct from row(old.status, old.cancelled_by, old.cancelled_at)
       and not coalesce(public.can_manage_store(old.store_id), false)
       and (new.status <> 'cancelled' or new.cancelled_by is distinct from 'customer'
            or old.status not in ('pending', 'confirmed')) then
      raise exception 'Customer may only cancel an active booking' using errcode = '42501';
    end if;
    if old.status = 'cancelled' and old.cancelled_by = 'customer'
       and new.status <> old.status then
      raise exception 'Customer cancelled booking cannot be reopened' using errcode = '22023';
    end if;
    return new;
  end if;

  if new.preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or new.preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid booking date or time' using errcode = '22007';
  end if;

  v_slots := public.ndjc_booking_slots(new.store_id, new.source_dish_id);
  if not exists (
    select 1 from jsonb_array_elements(v_slots -> 'days') d
      cross join lateral jsonb_array_elements(d -> 'times') t
    where d ->> 'date' = new.preferred_date
      and t ->> 'time' = new.preferred_time
      and (t ->> 'available')::boolean
  ) then
    raise exception 'Booking time is no longer available' using errcode = '23P01';
  end if;

  select s.default_duration_minutes, s.store_time_zone, s.enabled
    into v_store_duration, v_zone, v_enabled
    from public.appointment_settings s where s.store_id = new.store_id;
  if v_enabled is false then
    raise exception 'Booking is disabled' using errcode = '22023';
  end if;
  v_zone := coalesce(nullif(btrim(v_zone), ''), 'UTC');
  if not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_zone
  ) then
    raise exception 'Invalid store time zone' using errcode = '22023';
  end if;
  if new.source_dish_id is not null then
    select d.booking_duration_minutes into v_duration
      from public.dishes d
      where d.id = new.source_dish_id and d.store_id = new.store_id;
    if not found then
      raise exception 'Booking item is unavailable' using errcode = '22023';
    end if;
  end if;
  new.booking_duration_minutes := coalesce(v_duration, v_store_duration, 30);
  new.booking_time_zone := v_zone;
  new.booking_start_local := (new.preferred_date || ' ' || new.preferred_time)::timestamp;
  new.booking_end_local := new.booking_start_local + make_interval(mins => new.booking_duration_minutes);
  return new;
end
$$;

revoke all on function public.ndjc_prepare_booking_interval() from public;

-- Reject stale or out-of-schedule selections on the server, preserving request-id retries.
create or replace function public.ndjc_submit_booking(p_request_id uuid, p_payload jsonb)
returns setof public.appointment_requests
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store text := p_payload ->> 'store_id';
  v_client text := p_payload ->> 'client_id';
  v_row public.appointment_requests;
  v_dish uuid := nullif(p_payload ->> 'source_dish_id', '')::uuid;
begin
  if p_request_id is null or not coalesce(public.can_chat_public_store(v_store, v_client), false)
     or not coalesce(public.can_write_store(v_store), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if nullif(btrim(p_payload ->> 'customer_name'), '') is null
     or nullif(btrim(p_payload ->> 'customer_contact'), '') is null
     or nullif(btrim(p_payload ->> 'service_title'), '') is null then
    raise exception 'Missing booking details' using errcode = '22023';
  end if;

  -- Serialize retries of the same request before checking availability.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text, 0));
  select * into v_row from public.appointment_requests
    where id = p_request_id and store_id = v_store and client_id = v_client;
  if found then
    if row(v_row.customer_name, v_row.customer_contact, v_row.service_title,
           v_row.preferred_date, v_row.preferred_time, v_row.note, v_row.source_dish_id)
       is distinct from
       row(p_payload ->> 'customer_name', p_payload ->> 'customer_contact',
           p_payload ->> 'service_title', p_payload ->> 'preferred_date',
           p_payload ->> 'preferred_time', coalesce(p_payload ->> 'note', ''), v_dish) then
      raise exception 'Booking request ID cannot be reused' using errcode = '22023';
    end if;
    return next v_row;
    return;
  end if;

  insert into public.appointment_requests (
    id, store_id, client_id, customer_name, customer_contact, service_title,
    preferred_date, preferred_time, note, source_dish_id, source_price_snapshot,
    source_image_url_snapshot, source_category_snapshot, source_recommended_snapshot, status
  ) values (
    p_request_id, v_store, v_client, p_payload ->> 'customer_name',
    p_payload ->> 'customer_contact', p_payload ->> 'service_title',
    p_payload ->> 'preferred_date', p_payload ->> 'preferred_time',
    coalesce(p_payload ->> 'note', ''), nullif(p_payload ->> 'source_dish_id', '')::uuid,
    p_payload ->> 'source_price_snapshot', p_payload ->> 'source_image_url_snapshot',
    p_payload ->> 'source_category_snapshot',
    coalesce((p_payload ->> 'source_recommended_snapshot')::boolean, false), 'pending'
  ) on conflict (id) do nothing
  returning * into v_row;

  if not found then
    select * into v_row from public.appointment_requests
      where id = p_request_id and store_id = v_store and client_id = v_client;
    if not found or
      row(v_row.customer_name, v_row.customer_contact, v_row.service_title,
          v_row.preferred_date, v_row.preferred_time, v_row.note, v_row.source_dish_id)
      is distinct from
      row(p_payload ->> 'customer_name', p_payload ->> 'customer_contact',
          p_payload ->> 'service_title', p_payload ->> 'preferred_date',
          p_payload ->> 'preferred_time', coalesce(p_payload ->> 'note', ''),
          nullif(p_payload ->> 'source_dish_id', '')::uuid)
    then
      raise exception 'Booking request ID cannot be reused' using errcode = '22023';
    end if;
  end if;
  return next v_row;
end
$$;

revoke all on function public.ndjc_submit_booking(uuid, jsonb) from public;
grant execute on function public.ndjc_submit_booking(uuid, jsonb) to anon, authenticated;

commit;

begin;

-- Keep the privileged availability reader outside the exposed API schema.
create schema ndjc_private;
revoke all on schema ndjc_private from public;
grant usage on schema ndjc_private to anon, authenticated;

alter function public.ndjc_booking_slots(text, uuid) set schema ndjc_private;
revoke all on function ndjc_private.ndjc_booking_slots(text, uuid) from public;
grant execute on function ndjc_private.ndjc_booking_slots(text, uuid) to anon, authenticated;

create function public.ndjc_booking_slots(p_store_id text, p_dish_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select ndjc_private.ndjc_booking_slots(p_store_id, p_dish_id)
$$;
revoke all on function public.ndjc_booking_slots(text, uuid) from public;
grant execute on function public.ndjc_booking_slots(text, uuid) to anon, authenticated;

commit;

-- Booking status changes use the database timestamp as a concurrency token.
begin;

create or replace function public.ndjc_fill_appointment_requests_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
    new.created_at := old.created_at;
  else
    new.updated_at := clock_timestamp();
    if new.created_at is null then
      new.created_at := new.updated_at;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.ndjc_guard_booking_cancellation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if row(new.status, new.cancelled_by, new.cancelled_at)
       is not distinct from row(old.status, old.cancelled_by, old.cancelled_at) then
    return new;
  end if;
  if new.status = old.status then
    raise exception 'Cancellation metadata cannot change independently of status'
      using errcode = '22023';
  end if;
  if new.status = 'cancelled' then
    if not (
      (new.cancelled_by = 'customer' and coalesce(public.can_chat_public_store(old.store_id, old.client_id), false)
        and old.status in ('pending', 'confirmed'))
      or (new.cancelled_by = 'merchant' and coalesce(public.can_manage_store(old.store_id), false))
      or (new.cancelled_by = 'system' and current_user in ('service_role', 'postgres'))
    ) or new.cancelled_by is null then
      raise exception 'Invalid booking cancellation actor' using errcode = '42501';
    end if;
    new.cancelled_at := clock_timestamp();
  else
    new.cancelled_by := null;
    new.cancelled_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.ndjc_guard_booking_cancellation() from public;
drop trigger if exists trg_ndjc_guard_booking_cancellation on public.appointment_requests;
create trigger trg_ndjc_guard_booking_cancellation
before update on public.appointment_requests
for each row execute function public.ndjc_guard_booking_cancellation();

commit;
