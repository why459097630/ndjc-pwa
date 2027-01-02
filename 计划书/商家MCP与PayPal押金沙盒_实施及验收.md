# 商家 MCP 与 PayPal 押金沙盒

## 范围

以 PWA main 为准。商家通过 MCP 使用现有经营功能，复用现有授权、预约、商品和设置服务。游客继续自行预约。Stripe 代码和历史记录保留，商家支付设置隐藏 Stripe 操作。PayPal 仅使用沙盒，且仅允许显式登记的测试店铺。

## 实施顺序

| 轮次 | 内容 | 验收 |
| --- | --- | --- |
| 1 | 核对 MCP 工具、授权、店铺隔离及上下游 | OAuth、经营操作单测及浏览器测试 |
| 2 | 增加 PayPal 沙盒账户、订单、退款记录和数据库隔离 | 数据库迁移、权限、锁位及退款幂等测试 |
| 3 | 接入商户授权、游客付款、回跳、Webhook 和后台清理 | 模拟 PayPal 成功、失败、重复及超时 |
| 4 | 使用现有组件展示 PayPal 设置，保留旧 Stripe 实现 | Playwright 桌面和手机操作 |
| 5 | 回归、部署及验收 | 检查 main、数据库迁移、部署状态与配置 |

## 安全与边界

- PayPal 请求固定指向沙盒域名。未配置合作伙伴权限时无法启用收款。
- 商户须在 PayPal 授权，服务端核验跟踪编号、商户身份、收款及退款权限。
- 支付金额由数据库计算，预约锁位和支付状态由服务端控制。历史 Stripe 付款仍由原逻辑处理。
- MCP 继续使用原授权和操作校验，不代游客创建预约。
- 当前只支持测试店铺。未实现 PayPal 正式收款，也未改变云端续费支付链路。

## 配置与验收

在 PayPal 沙盒合作伙伴应用中配置商户授权与 Webhook，并在服务端设置 PAYPAL_DEPOSIT_MODE=sandbox、PAYPAL_DEPOSIT_CLIENT_ID、PAYPAL_DEPOSIT_CLIENT_SECRET、PAYPAL_DEPOSIT_PARTNER_ID、PAYPAL_DEPOSIT_BN_CODE、PAYPAL_DEPOSIT_WEBHOOK_ID。密钥不得提交 Git 或使用 NEXT_PUBLIC 前缀。Webhook 地址为 PWA 域名下的 /api/booking-payments/paypal-webhook，订阅 PAYMENT.CAPTURE.COMPLETED 和 PAYMENT.CAPTURE.REFUNDED。合作伙伴权限由 PayPal 审批，普通沙盒应用不能保证获得代商户收款权限。

测试店铺须先在 public.stripe_payment_test_stores 登记，复用现有测试店铺隔离名单。已有付款记录的店铺不得直接切换模式。使用沙盒商家和买家账户登录，商家在 Payment settings 授权 PayPal，返回后确认连接，再在 Booking settings 启用押金并设置服务。游客提交预约后在 PayPal 沙盒付款，核对预约、金额、取消退款和通知。真实沙盒验证需有效合作伙伴凭据及 Webhook；没有凭据时只能运行模拟测试。

本地运行 npm run typecheck、npm run test:merchant-mcp、npm run test:regression，以及 Playwright 的 MCP 和支付相关测试。使用 Vercel 支付入口，显式设置 NEXT_PUBLIC_BOOKING_PAYMENTS_BACKEND=edge 时仍走旧 Edge 入口。

## 本轮验证记录

- Supabase 已应用 20270102151808 迁移。原有 7 条 Stripe 付款记录仍保留，新表默认无 PayPal 账户。
- 数据库权限检查确认 authenticated 无法执行沙盒预约写入 RPC，service_role 可以执行。
- TypeScript、模板校验及生产构建通过。
- 全量回归通过，196 项通过、1 项跳过。随后补充的 PayPal 模拟测试 4 项通过。
- MCP 单测 9 项、Playwright 4 项通过。
- 支付设置 Playwright 首轮 17 项通过、3 项手机端失败。补充分类选择后，3 项复测通过。
- 更新旧 Stripe 跳转断言及报价、结算故障注入测试后，使用 Vercel 支付入口运行 7 个预约与支付测试文件，桌面和手机共 66 项全部通过。浏览器测试使用模拟服务。
- PayPal 合作伙伴凭据与真实沙盒账户尚未配置，真实授权和付款仍待验收。ChatGPT、Claude、Grok 的真实客户端连接仍需各自验证。
