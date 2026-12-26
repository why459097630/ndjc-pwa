# Stripe 支付后端迁移 Vercel

## 目标与范围

保留商家自主收押金的直接扣款模式。将 booking_payments 的服务端逻辑迁至 PWA 的 Next.js API，Supabase 保留业务数据、事务 RPC 和调度。PWA 页面操作和 UI 保持现状。线上使用 Stripe Live，本地使用 Stripe Test，两者使用同一 Git 代码和现有 Supabase 项目。测试使用专用商户。

基线为 main db4b6bc。线上 app-cloud-us 已有测试账户和测试支付记录，不删除或改写这些记录。生产切换前核验实际配置和任务状态。

## 第 1 轮 服务端基础与账户

复用现有 Stripe Connect 请求、身份及商户权限校验、账户申请和激活流程。新增服务端模块和账户 API，密钥仅在服务端读取。保留现有 Edge 入口以便切换回退。验证未登录、跨商户、重复申请和模式不匹配均被拒绝。

## 第 2 轮 预约支付

迁移报价、预留、Checkout、取消、恢复与支付状态查询。复用数据库 RPC、金额快照、Stripe 幂等键和直接扣款账户。调整 PWA 支付请求地址，保留现有交互、身份令牌与错误语义。测试报价变化、重复提交和付款中断。

## 第 3 轮 回调与后台任务

迁移 Stripe 原始请求体验签、事件模式校验、重复回调、退款、过期预留与通知处理。复用现有租约、幂等及通知机制。保留 Supabase 定时调度，部署并验证受保护的 Vercel 工作入口后才切换地址，避免两个工作器同时领取。

## 第 4 轮 数据隔离

在现有数据库增加最小的服务端管理测试商户标记及模式校验。测试密钥只操作专用测试商户，正式密钥只操作正式商户。工作器在领取前按模式过滤，拒绝跨模式订单、账户和退款。保留现有数据，迁移不删除历史记录。配置尚未齐全时保持旧入口工作。

## 第 5 轮 验收与切换

运行类型检查、数据库集成测试、支付回归和 Playwright 桌面及移动端操作测试。覆盖账户绑定、游客付款、确认、取消退款、重复回调和定时恢复。模拟测试与真实 Stripe 测试分开记录。核对 Vercel 服务端变量、Stripe 两种端点及 Supabase 配置后切换，保留可回退路径。没有可用密钥时不得声称真实支付已验证。

## 边界

UI 包仅负责展示。支付和数据库权限放在服务端及 RPC。无关页面、云端续费和其他推送链路不修改。测试配置不提交 Git，服务角色密钥不得进入浏览器。

## 部署配置与验收

Vercel PWA 项目的服务端变量为 `STRIPE_SECRET_KEY`、`STRIPE_CONNECT_WEBHOOK_SECRET`、`APP_CLOUD_SUPABASE_SERVICE_ROLE_KEY`、`NDJC_PWA_ORIGIN`。前两项分别使用对应模式的 Stripe 平台密钥和 Connect 端点签名密钥。服务角色使用现有 Supabase 项目的私有 service_role JWT，禁止添加 `NEXT_PUBLIC_` 前缀。保留已有的 `NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL` 和公开客户端密钥。`NDJC_PWA_ORIGIN` 填实际 PWA 的 HTTPS 根地址，不带路径。

本地 `.env.local` 使用 `sk_test_` 和对应测试端点签名密钥，开发时可将 `NDJC_PWA_ORIGIN` 设为 `http://localhost:3000`。生产 Vercel 使用 `sk_live_` 和正式 Connect 端点签名密钥。两边均可指向同一数据库，测试必须使用专用商户。先在 Supabase SQL Editor 执行 `insert into public.stripe_payment_test_stores(store_id) values ('测试商户ID');`，该商户须尚无支付账户、申请或付款记录。已有测试商户已由迁移自动登记。

先配置 Stripe Connect 的连接账户事件端点 `/api/booking-payments/webhook`，订阅 `account.updated`、`checkout.session.completed`、`checkout.session.async_payment_succeeded`、`checkout.session.expired`、`payment_intent.payment_failed`、`charge.refunded`。测试和正式环境分别配置端点及签名密钥。确认服务端配置后设置 `NEXT_PUBLIC_BOOKING_PAYMENTS_BACKEND=vercel` 并重新部署。该公开变量在构建时生效，未设置时继续使用原 Edge 入口。

确认 Vercel 工作入口可用后，在 Supabase Vault 将 `ndjc_booking_payments_worker_url` 更新为 PWA 的 `/api/booking-payments/worker` 完整地址。保留现有 worker token 和调度，确保只有一条支付工作链路在执行。旧 Edge 密钥和代码暂时保留。回退时先恢复原工作入口地址，再将公开后端变量恢复为 `edge` 并重新部署，同时恢复原 Stripe 端点配置。

验收依次检查商家绑定和状态刷新、游客报价和支付返回、商家取消退款、Webhook 重放及后台恢复。使用测试商户验证 Test 模式，正式模式需另行验证真实配置和回调投递。浏览器模拟使用测试夹具，不能证明真实 Stripe 收款或退款已成功。

本轮已通过 10 项服务端与数据库集成测试、26 项桌面和移动端 Playwright 测试以及 Next.js 生产构建。浏览器覆盖账户设置、预约支付返回、退款显示和接口拒绝未授权请求。数据库迁移已应用至 app-cloud-us。真实 Stripe 凭据和端点尚未在 Vercel 配齐，正式切换及真实交易验收待完成。现有 Edge 路径和调度保留运行。
