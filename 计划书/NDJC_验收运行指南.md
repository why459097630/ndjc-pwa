# NDJC 验收运行指南

## 本地运行

安装 Node.js 24 后，在项目根目录运行。

```bash
npm ci
npx playwright install chromium
npm run acceptance:check
npm run acceptance:audit
npm run test:acceptance-node
npm run test:e2e
npm run acceptance:report -- --require-results
```

报告位于 `.cache/acceptance/summary.md`。浏览器截图和失败记录位于 `.cache/acceptance/artifacts/`。在 Linux 上如缺少浏览器系统依赖，可使用 `npx playwright install --with-deps chromium`。

浏览器测试使用本地服务和模拟云端。数据库测试在本地内存 PostgreSQL 中执行仓库迁移，不连接生产数据库。支付和通知使用模拟响应。测试不会向真实顾客发送通知或发起付款。

## 查询修改对应的测试

```bash
npm run acceptance:find -- CHAT-05
npm run acceptance:find -- src/features/feature-showcase-web/view-model/useShowcaseChatActions.ts
```

修改功能时，检查查询结果中的场景编号和测试文件。新增场景或调整关联后，运行 `npm run acceptance:generate` 并提交生成的清单。运行 `npm run acceptance:audit` 检查测试标记和关联文件。

## 如何判断结果

- 完整场景关联表示已有覆盖该场景的测试，仍需确认本次运行通过。
- 部分验证表示已测试部分逻辑，需按清单补验剩余操作。
- `--require-results` 检查关联测试是否执行并通过，允许部分验证存在。
- `--require-complete` 额外要求所有场景均有完整测试关联。

GitHub Actions 的 PWA acceptance 工作流会执行回归和浏览器测试。浏览器任务上传的 `pwa-browser-results` 包含本次报告和失败记录。

## 已知范围

- MYBOOK-03 的原预期要求超时后禁止取消。现有订金规则按期限决定退款或保留订金，取消流程本身未以该期限禁止取消。当前数据库测试验证退款边界。需确认业务规则后再决定是否调整产品行为。
- BOOKSET-04 已验证保存的期限影响订金退款。一般预约的取消限制仍需核对。
- EDITNEWS-03 原预期要求修改已发布活动。现有编辑入口只选择草稿，已自动测试草稿编辑。已发布内容的编辑方式需要产品确认。
- PWA-01、PWA-02、PWA-03、PWA-05、PWA-06 涉及系统安装、真实离线更新和通知送达。现有测试覆盖清单、工作线程逻辑或注销请求等部分，仍需在隔离设备上验证完整链路。
- 真实支付、退款到账、系统通知、iOS 安装和真机触控体验需要独立沙盒或设备验收。测试环境不接入生产资金和订阅。
