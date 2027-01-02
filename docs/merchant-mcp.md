# NDJC 商家 MCP

## 连接

生产 MCP 地址为 `https://hub.thinkitdoneapp.com/api/mcp`。在支持远程 Streamable HTTP 和 OAuth 的客户端添加此地址。客户端自行决定是否支持自定义连接器及写操作，需在各客户端分别验证。

ChatGPT 网页端可在 Plugins 中选择 Add custom MCP server，填写地址并选择 OAuth。完成 NDJC 商家登录与授权后，在新对话中选择该插件。具体入口受账户和工作区权限影响。Claude 和 Grok 请检查当前账户是否提供自定义远程 MCP 与 OAuth 接入。尚未用这三个客户端的真实账户完成端到端连接。

官方参考

- [ChatGPT 连接与测试](https://developers.openai.com/plugins/deploy/connect-chatgpt)
- [OAuth 配置](https://developers.openai.com/plugins/build/auth)

## 使用

先让 AI 列出店铺并选择店铺，再查询预约、商品、员工、消息或公告。修改时先调用对应的 prepare 工具，检查目标与参数，再明确确认。确认后客户端调用 confirm_change。准备阶段不会执行经营变更。操作令牌五分钟过期且只能使用一次。

商家可在 `/mcp/connections` 登录并撤销授权。每次请求都校验账号，写入前再次校验店铺权限和有效期。只读店铺不能修改。版本冲突时重新读取记录后再操作。

可用范围包括预约状态、改期和改派，员工与排班，商品与分类，聊天、公告、店铺资料及现有押金设置。图片上传、账号密码、支付账户开户、云端续费和外部付款仍使用现有界面。代游客创建预约不提供。押金设置通过现有支付校验保存。PayPal 沙盒开户在 PWA 的 Payment settings 完成，退款重试由后台按原支付渠道处理。

## 部署

生产项目需要 `NDJC_MCP_ORIGIN`（无路径的 HTTPS 域名）、`NDJC_MCP_ENCRYPTION_KEY`（32 字节随机值的 Base64 编码）、现有 Supabase URL、公开密钥、服务角色密钥和 `NDJC_PWA_ORIGIN`。可选的 `NDJC_MCP_ALLOWED_ORIGINS` 用逗号分隔可信浏览器来源。密钥仅放服务端环境变量。更换加密密钥会使现有授权失效，需要重新授权。

先执行仓库中两份 merchant_mcp 迁移，再部署应用。发现文档位于 `/.well-known/oauth-authorization-server` 和 `/.well-known/oauth-protected-resource/api/mcp`。未授权的 MCP POST 应返回 401 和资源发现地址。

## 验证

在测试环境运行 `npm run typecheck`、`npm run test:merchant-mcp` 和 `npm run test:merchant-mcp:e2e`。Playwright 需要已安装 Chromium，可用 `npx playwright install chromium` 安装。已有 Chromium 可通过 `NDJC_CHROMIUM_PATH` 指定。测试使用本地模拟 Supabase，不会修改真实店铺。

真实客户端验收时，使用测试店铺先查询预约，再请求修改一条测试预约。确认前核对 PWA 中数据未变，确认后检查状态和通知。测试跨店拒绝、重复确认和撤销连接。真实支付和退款须另行在支付平台沙盒验收。
