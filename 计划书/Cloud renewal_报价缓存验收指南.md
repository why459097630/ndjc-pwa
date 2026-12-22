# Cloud renewal 报价缓存验收指南

## 手动验收

1. 登录商家后台，核对 Admin 的云端状态和到期时间。进入 Cloud renewal，核对两页状态一致。
2. 首次打开应显示加载提示，报价返回后显示三个周期。返回 Admin 再打开，应先看到上次价格，并显示更新提示。
3. 断网后再次进入，旧价格应保留，页面提示失败并提供 Retry，付款按钮保持不可用。联网重试后可继续。
4. 选择一个周期并点击付款。若云端价格已变化，页面应显示新价格并要求再次点击。确认后进入 PayPal。
5. 完成支付后回到页面，检查支付状态、到期时间和报价。切换到另一商户，检查不会显示前一商户的价格。

## 自动验证

在项目根目录运行 `npm ci`、`npm run typecheck` 和 `npm run test:regression`。

浏览器测试可运行 `npx playwright install chromium` 后执行 `npx playwright test tests/e2e/cloud-renewal-cache.spec.ts tests/e2e/cloud-renewal.spec.ts tests/e2e/payment-supplement.spec.ts tests/e2e/payment-return-supplement.spec.ts`。测试覆盖桌面和移动视口，使用模拟云端与支付响应。

生产构建测试需先设置项目现有公开环境变量并执行 `npm run build`，再设置 `NDJC_E2E_PRODUCTION=1` 运行上述测试。测试环境变量示例见项目的页面加载与刷新验收指南。

## 范围

本次使用现有云端报价与订单接口，无 Supabase 表或函数变更。真实 PayPal 收款、回调与线上价格配置需在对应支付环境验证。

## 本轮结果

- 类型检查、生产构建、Node 回归、验收类型检查和验收目录校验通过。
- 生产构建下 Playwright 桌面及移动视口共 30 项通过，其中新增报价缓存场景 10 次。
- 历史补测报告校验 `acceptance:supplement:check` 提示报告过期。已用修改前 main 独立复核，问题原已存在，本次保留历史报告。
- 浏览器使用模拟云端及支付响应。真实 PayPal 支付与回调尚需线上验收。
