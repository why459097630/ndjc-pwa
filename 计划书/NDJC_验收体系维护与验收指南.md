# NDJC 验收体系维护与验收指南

## 从修改位置找到测试

在仓库根目录运行以下命令。路径使用仓库相对路径。

```bash
npm run acceptance:find -- src/features/feature-showcase-web/booking/showcaseBookingCalendarDomain.ts
npm run acceptance:find -- BOOKADMIN-03
```

结果会列出场景、操作、预期和关联测试。源码定位由 `tests/acceptance/source-map.json` 维护。公共入口及 ViewModel 的查询会列出较多场景，需结合本次改动选择。没有匹配结果时先补充源码定位。

## 每次修改功能

1. 在 `tests/acceptance/catalog.json` 查找相关场景。新增行为分配新的稳定编号，保留已有编号。
2. 在 `source-map.json` 补充对应源码。共享链路需同时检查受影响页面。
3. 为可自动验证的行为增加单元、集成或浏览器测试。关联测试时填写文件、类型和测试标记。已有测试可填写精确的 `selector` 标题。仅验证部分逻辑时填写 `scope: "partial"`。
4. 浏览器测试名称带场景编号，例如 `@HOME-02`。使用测试商户模拟数据，避免真实账号、消息和付款。
5. 运行下列检查，提交源码、测试、目录及生成的清单。

```bash
npm run acceptance:generate
npm run acceptance:check
npm run test:acceptance-types
npm run test:acceptance-report
npm run typecheck
npm run validate
npm run test:regression
```

## 本地浏览器验收

使用 Node 24，在仓库根目录运行以下命令。浏览器测试会启动独立本地服务，使用模拟云端和独立浏览器上下文。

```bash
npm ci
npx playwright install chromium
npm run test:e2e
npm run acceptance:report -- --require-results
```

结果位于 `.cache/acceptance/summary.md`。浏览器原始结果位于 `.cache/acceptance/playwright.json`。失败截图和追踪位于 `.cache/acceptance/artifacts/`。可用 `npx playwright show-trace <trace.zip路径>` 查看失败过程。修改测试后需重新运行，旧报告可能已过期。

GitHub 的 Actions 页面中选择 PWA acceptance 查看回归和浏览器任务。报告作为工作流附件保存 14 天。默认执行桌面和手机模拟视口，浏览器测试使用模拟云端并禁用 Service Worker。

## Supabase 验收

`supabase/tests/acceptance_schema.test.sql` 检查指定表的行级安全开关及关键字段。准备好已应用项目完整结构的本地或隔离测试数据库后，使用 Supabase CLI 运行 `supabase test db`。需要本地环境时先按项目已有数据库初始化流程准备结构。测试 SQL 使用事务并回滚。

现有集成测试使用本地 PGlite 验证部分迁移、权限和幂等逻辑。结构检查无法证明所有策略都能阻止跨商户访问。对权限改动还需使用两个独立测试商户验证读写隔离。生产环境仅适合执行明确的只读核对。

## 人工与设备验收

按清单中标记待人工验收或部分验证的场景补测。优先处理 P0 项。使用独立测试商户和访客，核对操作前后页面、云端状态及角色权限。

- 预约与员工使用两个商户和两个访客验证可用时段、取消、改期与数据隔离。
- 活动和聊天使用测试订阅验证通知接收、跳转、退出后的身份和重复发送。
- 支付使用支付服务测试环境验证成功、取消、退款和重复回调。
- 安卓及 iOS 真机验证安装、通知权限、后台唤醒、离线与更新。视口模拟无法替代系统级验证。

## 结果含义

浏览器通过表示对应编号的桌面与手机测试均通过。部分验证表示关联测试只覆盖该场景的部分逻辑。已关联但未读取运行结果的单元和集成测试，需要查看回归任务结果。待人工验收表示尚未关联自动测试。新增功能需要主动维护目录，页面类型覆盖检查无法自动识别所有新增业务行为。
