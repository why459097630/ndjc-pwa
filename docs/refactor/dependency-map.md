# NDJC-PWA R0 依赖与数据链路基线

## 1. 运行时主入口链路

### 1.1 根页面入口

```text
src/app/page.tsx
  └─ loadAssemblyFromPublic('/assembly/assembly.json')
      └─ src/core/runtime/AppRoot.tsx
          ├─ PWA 安装 / 更新控制
          ├─ 推送设备注册
          ├─ 持久化存储请求
          └─ NDJCAppHost
              └─ CoreNavHost
                  └─ ResolveCoreScreen
                      └─ rendererMap
                          └─ ShowcaseGreenpinkRuntime
                              ├─ useShowcaseViewModel
                              └─ CleanNeutralShowcaseUiRenderer
```

### 1.2 商家 PWA 入口

```text
src/app/pwa/[storeId]/page.tsx
  ├─ loadAssemblyFromPublic('/assembly/assembly.json')
  ├─ mergeAssemblyRuntimeValues(storeId, privacyUrl)
  ├─ PwaHeadLinks
  └─ AppRoot
      └─ 与根页面共用 NDJCAppHost / CoreNavHost / ResolveCoreScreen 链路
```

### 1.3 相关核心职责

| 文件 | 当前职责 |
|---|---|
| `src/core/assembly/loader.ts` | 读取、归一化和合并 assembly 运行时值 |
| `src/core/assembly/types.ts` | Assembly、ActiveAssembly、slot 和 route 类型 |
| `src/core/runtime/AppRoot.tsx` | PWA 安装/更新、推送注册、在线状态、持久化请求和根运行装配 |
| `src/core/runtime/host.tsx` | 生命周期 hooks、导航宿主和屏幕解析入口 |
| `src/core/runtime/hooks.ts` | onAppStart、onForeground、onBackground、route 生命周期 hooks |
| `src/core/runtime/moduleScreenRegistry.tsx` | renderer 注册、按 moduleId/uiPackId 解析 Renderer、Showcase 运行组件 |
| `src/core/routing/navigator.tsx` | 导航状态、返回和边缘滑动返回处理 |
| `src/core/routing/routes.tsx` | CoreNavHost 和当前路由屏幕渲染 |

## 2. 当前实际装配与边界观察

### 2.1 Core 对业务和 UI 的直接引用

`src/core/runtime/AppRoot.tsx` 当前直接引用：

- `@/features/feature-showcase-web/showcasePushRegistrationService`
- `@/ui-packs/ui-pack-clean-neutral-web/CleanNeutralShowcaseUiRenderer`
- `@/ui-packs/ui-pack-clean-neutral-web/ShowcaseUiRenderer`

它同时处理 PWA 安装状态、更新状态、推送注册状态和具体 UI 面板渲染。

`src/core/runtime/moduleScreenRegistry.tsx` 当前直接引用：

- `@/features/feature-showcase-web/useShowcaseViewModel`
- `@/ui-packs/ui-pack-clean-neutral-web`

该文件中的 `ensureCoreRenderersRegistered()` 将 `feature-showcase-web` 与 `ui-pack-showcase-greenpink-web` 绑定到 `ShowcaseGreenpinkRuntime`；该 Runtime 内直接调用 `useShowcaseViewModel()` 并调用 `CleanNeutralShowcaseUiRenderer`。

这说明当前 Core 并非只依赖抽象运行接口，仍直接依赖具体业务实现和具体 UI 实现。R0 只记录，不修改。

### 2.2 存在另一条候选 Host / Assembly 路径

仓库还存在：

- `src/features/feature-showcase-web/showcaseHost.ts`
- `src/features/feature-showcase-web/showcaseFeatureAssembly.ts`

`showcaseFeatureAssembly.ts` 通过 `ShowcaseHost` 组合业务 ViewModel 和 UI Renderer。当前 `AppRoot -> NDJCAppHost -> ResolveCoreScreen` 主入口链路并未直接经过 `showcaseFeatureAssembly.ts`，而 `moduleScreenRegistry.tsx` 自己包含 `ShowcaseGreenpinkRuntime` 和页面渲染分支。

这属于需要进一步核查的双路径/重复装配候选。尚未完成全仓库引用扫描前，不得将 `showcaseHost.ts` 或 `showcaseFeatureAssembly.ts` 判定为死代码，也不得删除。

### 2.3 UI 对业务的直接引用

已确认：

- `ShowcaseUiRenderer.ts` 引用 `feature-showcase-web/showcaseUiContract` 和 `showcasePushRegistrationService` 的类型。
- `showcaseCommonComponents.tsx` 引用 `showcaseModels` 及其商品展示函数。
- `showcaseChatScreens.tsx`、`showcaseBookingScreens.tsx`、`showcaseAdminScreens.tsx`、`showcaseAnnouncementScreens.tsx` 均直接引用业务模型或业务契约。

因此 UI Pack 目前仍有对业务内部类型/模型的直接依赖，后续 R1/R5 需要按真实调用关系处理。

## 3. ID、目录和文档映射

### 3.1 当前 Assembly

`public/assembly/assembly.json`：

| 字段 | 当前值 |
|---|---|
| template | `pwa-core-skeleton` |
| uiPack | `ui-pack-showcase-greenpink-web` |
| modules | `feature-showcase-web` |
| routingEntry | `home` |
| startRoute | `home` |
| storeId | `store_showcase_paid_000023` |

### 3.2 Module Registry

`src/core/runtime/moduleRegistry.ts` 当前登记：

- `feature-restaurant-menu`
- `feature-home-basic`
- `feature-showcase-web`

当前 assembly 使用 `feature-showcase-web`。

### 3.3 UI Pack Registry

`src/core/runtime/uiPackRegistry.ts` 当前登记：

- `ui-pack-neumorph`
- `ui-greenpowder-web`
- `ui-pack-showcase-greenpink-web`

当前 assembly 使用 `ui-pack-showcase-greenpink-web`。

### 3.4 UI 目录映射差异

当前实际目录是：

`src/ui-packs/ui-pack-clean-neutral-web/`

其中 Renderer 文件为：

`CleanNeutralShowcaseUiRenderer.tsx`

但 assembly 和 registry 使用的 UI ID 是：

`ui-pack-showcase-greenpink-web`

README 的示例又使用了 `src/ui-packs/showcase-greenpink-web/GreenpinkShowcaseUiRenderer` 等路径，与当前仓库实际路径不一致。

该映射可能是历史兼容命名，不可仅凭目录名称不同就改 ID、改目录或删除兼容注册。后续必须核对 assembly、注册表、生成器输出和线上 URL/配置中的 ID 使用情况。

## 4. 当前主要大文件与真实路径

| 领域 | 当前真实文件 | 行数 |
|---|---|---:|
| ViewModel | `src/features/feature-showcase-web/useShowcaseViewModel.ts` | 17,242 |
| Repository 门面 | `src/features/feature-showcase-web/showcaseCloudRepository.ts` | 5 |
| Repository 核心实现 | `src/features/feature-showcase-web/repositories/showcaseCloudRepositoryCore.ts` | 3,980 |
| Repository 公共类型/工具 | `src/features/feature-showcase-web/repositories/showcaseRepositoryCommon.ts` | 833 |
| Repository 领域类型 | `src/features/feature-showcase-web/repositories/showcaseRepositoryDomains.ts` | 121 |
| Chat Repository | `src/features/feature-showcase-web/chat/showcaseChatRepository.ts` | 2,052 |
| Chat Cloud Repository | `src/features/feature-showcase-web/chat/showcaseChatCloudRepository.ts` | 1,932 |
| Chat Domain | `src/features/feature-showcase-web/chat/showcaseChatDomain.ts` | 1,975 |
| Chat Local DB | `src/features/feature-showcase-web/chat/showcaseChatLocalDb.ts` | 1,740 |
| 公共 UI 组件 | `src/ui-packs/ui-pack-clean-neutral-web/showcaseCommonComponents.tsx` | 7,258 |
| Chat UI | `src/ui-packs/ui-pack-clean-neutral-web/showcaseChatScreens.tsx` | 5,365 |
| Booking UI | `src/ui-packs/ui-pack-clean-neutral-web/showcaseBookingScreens.tsx` | 3,858 |
| Admin UI | `src/ui-packs/ui-pack-clean-neutral-web/showcaseAdminScreens.tsx` | 3,426 |
| Announcement UI | `src/ui-packs/ui-pack-clean-neutral-web/showcaseAnnouncementScreens.tsx` | 1,754 |

注意：旧计划书中部分 Chat Repository 路径写在 `feature-showcase-web/` 根目录；当前实际位于 `feature-showcase-web/chat/`。Repository 核心实现和公共文件当前位于 `feature-showcase-web/repositories/`。后续 PATCH 必须以当前 main 的真实路径为准。

## 5. 当前 PWA 与 Service Worker 链路

### 5.1 Service Worker

- 文件：`public/sw.js`
- 当前行数：1,011
- 当前版本：`ndjc-pwa-1.0.0-20260614082722`
- 离线页：`/offline.html`
- 静态缓存与导航缓存分离。
- App shell 预缓存包含离线页、PWA 图标和推送图标。
- 当前处理事件：`install`、`activate`、`fetch`、`message`、`push`、`notificationclick`。

### 5.2 注册与更新

`src/pwa/registerServiceWorker.ts`：

- 注册 `/sw.js`。
- 使用 `updateViaCache: 'none'`。
- 监听 `updatefound` 和 installing worker 的 `statechange`。
- 支持检查更新、等待中的 Service Worker 激活。

`AppRoot.tsx` 负责将更新状态传给当前 UI Renderer，并处理用户点击更新后的刷新。

### 5.3 Service Worker 消息协议

已确认的消息类型/协议字符串：

- `NDJC_SKIP_WAITING`
- `NDJC_PUSH_ROUTE`
- `NDJC_CHAT_PUSH_RECEIVED`
- `NDJC_CHAT_VISIBILITY`

Service Worker 通过 `message`、`push` 和 `notificationclick` 事件处理消息、推送和通知点击。`src/pwa/pushRouter.ts` 监听 Service Worker `message`，识别 `NDJC_PUSH_ROUTE` 后向业务层分发路由数据。

`PushRoutePayload` 当前包含或兼容以下字段：

- `route`
- `type`
- `push_type` / `pushType`
- `store_id` / `storeId`
- `conversation_id` / `conversationId`
- `announcement_id` / `announcementId`
- `appointment_id` / `appointmentId`
- `open_as` / `openAs`
- `target_client_id` / `targetClientId`
- `sender_client_id` / `senderClientId`
- `target_audience` / `targetAudience`
- `audience`

这些字段属于跨 Service Worker、推送服务和业务路由的协议基线，不得在重构中擅自改名或删减。

### 5.4 浏览器事件与自定义事件

已确认使用的浏览器事件：

- `beforeinstallprompt`
- `appinstalled`
- `focus`
- `visibilitychange`
- `controllerchange`
- `online`
- `offline`
- `popstate`
- `storage`
- `message`

Service Worker 事件：

- `install`
- `activate`
- `fetch`
- `message`
- `push`
- `notificationclick`

已确认的自定义事件：

- `ndjc:showcase-screen-change`
- `ndjc:showcase-app-lifecycle`

当前页面还通过 `window.__ndjc_showcase_current_screen__` 暴露当前 Showcase screen 名称，供 AppRoot 读取通知面板显示条件。该 window 属性也是运行时协作约定，不能按普通未引用变量处理。

## 6. IndexedDB 基线

| 数据库 | 版本 | Object Store | 当前用途 |
|---|---:|---|---|
| `ndjc_showcase_business_cache` | 2 | `business_cache` | 商品、预约、公告、商家资料等业务缓存 |
| `ndjc_showcase_pending_sync` | 1 | `pending_sync_queue` | 待同步操作队列 |
| `showcase_chat_db` | 10 | `chat_messages`、`chat_thread_meta` | 聊天消息和会话元数据 |

聊天 Local DB 同时保留 localStorage 兼容键：

- `showcase_chat_db_chat_messages`
- `showcase_chat_db_chat_thread_meta`

数据库版本、Store 名称、索引、键路径和迁移逻辑属于持久化契约。后续重构不得擅自修改。

## 7. localStorage / sessionStorage 基线

以下是本轮已检查模块中确认的键名和键前缀，不宣称是未经全仓库扫描的最终全集。R0 本地执行时还需使用全仓库搜索补齐。

### 7.1 PWA 运行状态

- `ndjc:pwa-last-standalone-seen-at`
- `ndjc:pwa-last-prompt-seen-at`
- `ndjc:pwa-update-activated-at`（sessionStorage）
- `__ndjc_showcase_current_screen__`（window 属性，不是 Storage 键）
- `__ndjc_showcase_history_guard__`（history state 属性，不是 Storage 键）

### 7.2 生命周期与持久化存储

- `ndjc:showcase-lifecycle-last-phase`
- `ndjc:showcase-lifecycle-last-at`
- `ndjc:showcase-lifecycle-last-background-at`
- `ndjc:showcase-lifecycle-last-foreground-at`
- `ndjc:showcase-lifecycle-last-app-start-at`
- `ndjc:showcase-lifecycle-last-online-at`
- `ndjc:showcase-lifecycle-last-offline-at`
- `ndjc:persistent-storage-status`
- `ndjc:persistent-storage-checked-at`
- `ndjc:persistent-storage-error`

### 7.3 商家身份与认证

- `ndjc_showcase_merchant_session`
- `ndjc_showcase_login_remember`
- `ndjc_showcase_last_login_name`
- `ndjc_showcase_supabase_auth`

### 7.4 推送注册与设备身份

- `ndjc_pwa_device_install_id`
- `ndjc_showcase_client_id`
- `ndjc_notification_opt_in_enabled`
- `ndjc_notification_opt_in_dismissed`
- `ndjc_pwa_push_token_fingerprint`
- `ndjc_pwa_push_token_last_refresh_at`
- `ndjc_showcase_push_token`

### 7.5 业务缓存、聊天与预约状态

- `ndjc_showcase_cache_maintenance_last_run`
- `ndjc_showcase_local_temp_images`
- `ndjc_showcase_pending_chat_camera`
- `ndjc_showcase_chat_draft`
- `ndjc_showcase_chat_repository_v1` 相关键
- `ndjc_showcase_chat_repository_...`
- `ndjc_showcase_appointments_...`
- `ndjc_showcase_booking_status_alerts_seen_...`
- `ndjc_showcase_bookings_entry_dot_{storeId}_{clientId}`
- `ndjc_showcase_admin_unread_message_count_{storeId}`
- `ndjc_showcase_admin_pending_appointment_count_{storeId}`
- `ndjc_showcase_models_dishes`
- `ndjc_showcase_models_store_profile`
- `ndjc_showcase_models_manual_categories`
- `ndjc_showcase_models_published_announcements`
- `ndjc_showcase_models_viewed_announcement_ids`
- `ndjc_showcase_models_counted_announcement_click_ids`
- `ndjc_showcase_models_appointments`

以上键名涉及用户本地缓存、登录记忆、聊天恢复、推送设备标识和同步状态。不得在重构时随意改名或清除用户数据。

## 8. Supabase / SQL 基线

### 8.1 当前 SQL 文件

- 文件：`app内云端-----SQL_v1.6.sql`
- 行数：3,784
- 版本注释：`NDJC Showcase 云端收口 SQL v1.6-i18n`
- 包含：建表、字段迁移、数据更新、字段删除、RLS policy、数据库函数、触发器和 Storage bucket 配置。
- 本轮只做静态记录，不执行 SQL，不连接或修改 Supabase 项目。

### 8.2 SQL 文件中创建的表

- `stores`
- `store_id_counters`
- `store_memberships`
- `categories`
- `dishes`
- `dish_images`
- `store_profiles`
- `store_pwa_profiles`
- `announcements`
- `leads`
- `appointment_settings`
- `appointment_requests`
- `push_devices`
- `chat_conversations`
- `chat_thread_meta`
- `chat_messages`
- `chat_relay`
- `store_usage_stats`

视图：

- `chat_thread_summaries`

### 8.3 客户端配置中的表标识

`src/features/feature-showcase-web/showcaseCloudConfig.ts` 的 `SHOWCASE_TABLES` 还包含：

- `assets_manifest`
- `app_projects`
- `app_builds`

这三个标识未出现在当前 `app内云端-----SQL_v1.6.sql` 的 `CREATE TABLE` 列表中。不能据此断言线上数据库不存在这些表；它们可能由其他 SQL、迁移或服务管理。R0 应将其列为待核实的 schema 对照项。

### 8.4 Storage Buckets

客户端配置和 SQL 文件均确认以下 bucket：

- `dish-images`
- `store-images`
- `announcement-images`
- `chat-images`

SQL 注释约定对象路径第一段为 `store_id`，用于商家数据隔离。

### 8.5 Edge Function

客户端配置中确认：

- `send_push`

本地代码通过 Supabase Edge Function 名称调用推送发送能力。函数实现不在本仓库 SQL 文件中，不能把 SQL 文件当成 Edge Function 源码。

### 8.6 SQL 函数与触发器

SQL 中可见 21 个函数定义，包括：

- `ndjc_request_headers`
- `ndjc_current_store_id`
- `ndjc_current_client_id`
- `can_read_public_store`
- `can_chat_public_store`
- `can_write_store`
- `can_manage_store`
- `sync_store_lifecycle`
- `cleanup_push_devices`
- `allocate_store_id`
- `ndjc_mark_merchant_messages_read`
- `ndjc_mark_merchant_messages_read_by_client`
- `ndjc_inc_dish_click_count`
- `ndjc_inc_dish_view_count`
- `ndjc_inc_announcement_view_count`
- `ndjc_fill_announcement_updated_at`
- `ndjc_fill_appointment_settings_updated_at`
- `ndjc_fill_appointment_requests_updated_at`
- `ndjc_assign_chat_customer_seq`
- `refresh_store_usage_stats`
- `ndjc_migration_store_id`

当前 SQL 文件可见 22 条 policy 定义和 4 个 trigger 定义。完整权限行为必须以 SQL 全文和线上 Supabase 实际配置共同核对，不能只凭表名判断权限。

## 9. R0 后续核查要求

本文件记录的是当前可从 GitHub main 直接核实的基线。以下事项必须在本地继续核对：

1. 使用 `git ls-files` 生成完整文件清单，记录文件总数、TS/TSX 数量、测试文件数量和 `.github/workflows` 文件。
2. 全仓库扫描静态 import/export、动态 import、路由注册、字符串路径、manifest、CSS 资源和 Service Worker 资源引用。
3. 全仓库扫描 localStorage、sessionStorage、IndexedDB、CustomEvent、window message 和 postMessage 协议。
4. 核对线上 Supabase 实际表、RLS、Storage Bucket 和 Edge Function 是否与仓库配置一致。
5. 核对 `showcaseHost` / `showcaseFeatureAssembly` 是否被其他入口、脚本或运行时配置引用。
6. 对照实际运行页面，记录路由 ID、按钮操作、页面切换和推送跳转。

在上述核查完成前，不做死代码判断、不删除文件、不改数据契约。

## 10. R0 实际远程核查结果（2026-12-15）

### 10.1 GitHub 文件清单

代码审计基准：GitHub main 在 R0 文档提交前的 HEAD 为 17cf85dcebc21409274933c54ac61280e6c04958。R0 文档提交 f0d5e5dae62a05f5529a9dcf5b7692a73445fbac 仅修改 docs/refactor 三份文档；文档提交后 main HEAD 为 f0d5e5dae62a05f5529a9dcf5b7692a73445fbac。

| 项目 | 结果 |
|---|---:|
| Git Tree 条目 | 164 |
| TypeScript .ts | 70 |
| TSX .tsx | 33 |
| JavaScript / MJS | 4 |
| 常见 test/spec/tests/e2e 文件名匹配数 | 0 |
| .github/workflows 文件 | 0 |

package.json 只定义 dev、build、start、typecheck、validate；没有 test 和 lint。当前仓库没有可直接运行的项目级自动化测试套件，也没有 GitHub Actions 工作流。

该清单来自 GitHub main 的递归 Tree，不等同于用户本地 git ls-files 的执行结果。

### 10.2 已复核的实际入口与关键依赖

本轮重新读取了以下当前 main 文件：

- src/app/page.tsx
- src/app/pwa/[storeId]/page.tsx
- src/core/runtime/AppRoot.tsx
- src/core/runtime/host.tsx
- src/core/runtime/moduleScreenRegistry.tsx
- src/core/runtime/moduleRegistry.ts
- src/core/runtime/uiPackRegistry.ts
- src/core/routing/routes.tsx
- src/core/runtime/hooks.ts
- src/features/feature-showcase-web/showcaseHost.ts
- src/features/feature-showcase-web/showcaseFeatureAssembly.ts
- src/ui-packs/ui-pack-clean-neutral-web/ShowcaseUiRenderer.ts
- src/pwa/pushRouter.ts
- src/pwa/registerServiceWorker.ts
- src/pwa/persistentStorage.ts
- src/pwa/storePwaManifest.ts
- src/app/pwa/[storeId]/manifest.webmanifest/route.ts

确认结果：

1. 根页面 src/app/page.tsx 从 public/assembly/assembly.json 读取 Assembly 后进入 AppRoot。
2. 商家页面 src/app/pwa/[storeId]/page.tsx 读取 Assembly，并将 URL 中的 storeId、privacyUrl 合并后进入同一个 AppRoot。
3. 当前 Assembly 的模块 ID 为 feature-showcase-web，UI Pack ID 为 ui-pack-showcase-greenpink-web；这两个 ID 分别存在于 moduleRegistry.ts 和 uiPackRegistry.ts。
4. moduleScreenRegistry.tsx 中的 renderer 注册将 feature-showcase-web 与 ui-pack-showcase-greenpink-web 绑定，并在 Showcase Runtime 中直接调用 useShowcaseViewModel 与 CleanNeutralShowcaseUiRenderer。
5. showcaseHost.ts 和 showcaseFeatureAssembly.ts 仍然存在；在本轮读取的两个 App 页面入口中没有看到它们被直接调用。由于没有完成全仓库 AST/字符串引用扫描，当前只能将它们标记为候选的另一条装配路径，不能判定为死代码。
6. ShowcaseUiRenderer.ts 仍直接导入 feature-showcase-web 的 UI 契约类型及推送注册服务类型。多个 UI 页面也直接引用 showcaseUiContract。当前 Core / Feature / UI 的依赖边界仍存在计划书中指出的耦合。
7. src/pwa/registerServiceWorker.ts 注册 /sw.js；src/pwa/pushRouter.ts 监听 Service Worker message，并处理 NDJC_PUSH_ROUTE；商家专属 manifest 路由调用 buildStorePwaManifest(storeId)。

以上是对关键入口文件的静态复核，不代表全仓库动态 import、字符串引用、CSS/静态资源、路由 ID、事件监听和外部调用入口扫描已经完成。

### 10.3 Supabase 项目核对

通过当前已连接的 Supabase 项目清单，发现：

| 项目名称 | 当前状态 | 本轮结果 |
|---|---|---|
| ndjc-web | ACTIVE_HEALTHY | 可读取数据库元数据，但其 schema 与本 PWA 业务表不匹配 |
| app cloud | INACTIVE | 项目停用，未读取数据库 schema |
| app-cloud-us | INACTIVE | 项目停用，未读取数据库 schema |

ndjc-web 的 public schema 返回 13 张表，均启用了 RLS：

- profiles
- builds
- user_operation_logs
- user_acquisition_logs
- admin_action_logs
- page_view_logs
- support_conversations
- support_messages
- web_stripe_orders
- support_auto_reply_settings
- firebase_project_pool
- firebase_app_allocations
- privacy_pages

ndjc-web 的 Edge Function 列表为空，迁移记录列表为空。它没有本 PWA 当前代码所需的 stores、store_profiles、dishes、appointment_requests、chat_messages、push_devices 等核心业务表，因此不能将 ndjc-web 当作本 PWA 的线上业务数据库验收结果。

当前代码通过 NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL、APP_CLOUD_SUPABASE_URL、NEXT_PUBLIC_SUPABASE_URL、SUPABASE_URL 等环境变量解析 Supabase URL。本次没有读取用户本地 .env.local，也没有读取 Vercel 环境变量，因此无法确认线上 PWA 实际绑定的是 app cloud 还是 app-cloud-us。

由于两个 app-cloud 候选项目均处于 INACTIVE，本轮没有对它们执行数据库查询，也没有尝试恢复项目，避免未经授权改变项目状态或产生费用。

### 10.4 本轮未完成的核查

| 核查项 | 当前状态 | 原因 |
|---|---|---|
| 本地 git ls-files 完整清单 | 未执行 | 无法访问用户 Windows 工作区 |
| 全仓库静态 import/export AST 扫描 | 未完成 | 远程 Tree 只提供路径，未取得本地工作区 |
| 动态 import / 字符串资源引用全扫描 | 未完成 | 需要完整本地搜索或 AST 扫描 |
| Storage Bucket 与 PWA 数据库核对 | 未完成 | PWA 运行时 Supabase 项目尚未确认，候选项目停用 |
| PWA 线上实际 Edge Function 核对 | 未完成 | 同上 |
| IndexedDB / localStorage 全量键扫描 | 未完成 | 当前仅复核了关键模块，未执行全仓库搜索 |
| Service Worker 消息和浏览器事件全量扫描 | 未完成 | 已复核关键推送路由，不代表全量 |
| showcaseHost / showcaseFeatureAssembly 全仓库引用核对 | 未完成 | 不能仅凭两个入口文件未直接调用就判定死代码 |
| 实际页面与业务流程核对 | 未执行 | 没有可用的用户测试浏览器、测试账号和测试商家数据 |

### 10.5 R0 对 R1 的约束

当前已经确认的结构耦合可以作为 R1 的待处理基线，但 R0 仍未通过验收。尤其不能把 showcaseHost、showcaseFeatureAssembly、空文件 tokens.ts 或其他未完成引用扫描的目标提前删除。

R0 完成前，不对上述结构做迁移、删除或职责重构。
