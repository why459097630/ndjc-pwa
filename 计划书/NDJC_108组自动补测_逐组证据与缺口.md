# NDJC 108 组自动补测证据与缺口

本表对应九轮计划中的 108 组。证据类型表示找到相关测试，不能单凭测试名称认定整组上下游均已覆盖。浏览器测试使用隔离云端夹具，数据库测试使用本地 PostgreSQL 模拟环境。设备安装、系统通知和真实支付需要单独验收。

## 运行方式

运行 `npm run typecheck`、`npm run test:acceptance-types` 和 `npm run test:regression`。浏览器测试运行 `npm run test:e2e`，也可按文件或场景名称筛选。运行前安装 Playwright Chromium。

## 验证记录

类型检查、业务回归、Node 验收及目录检查均通过。首次全量浏览器运行 330 项通过、4 项失败，随后这 4 项的桌面和移动端定向复测均通过。新增通知授权恢复测试使用模拟订阅和注册接口，桌面和移动端均通过。第二次全量运行 335 项通过、1 项通知权限模拟测试失败。调整该测试的权限变化顺序后，桌面和移动端各重复 6 次，共 12 次通过。尚未在调整后重新完成一次全量运行。

表内浏览器或已有测试表示存在相关证据。计划核对范围保留原始审查内容，仍需按每条测试的实际断言判断完整性。

## 证据索引

| 轮次 | 场景组 | 证据类型 | 测试文件 | 已知限制 |
| --- | --- | --- | --- | --- |
| 2 | G-DETAIL-01 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts)、[`catalog-workflows.spec.ts`](../tests/e2e/catalog-workflows.spec.ts) | 计划核对范围：详情测试主要核对价格，补核对名称和所选商品图片 |
| 2 | G-DETAIL-02 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts)、[`catalog-workflows.spec.ts`](../tests/e2e/catalog-workflows.spec.ts) | 计划核对范围：详情按钮切换已测，缺取消后收藏列表即时或刷新回读 |
| 2 | G-FAV-02 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts)、[`showcase.spec.ts`](../tests/e2e/showcase.spec.ts) | 计划核对范围：已测从收藏进入详情取消，缺返回收藏列表后对应项消失 |
| 2 | G-X01 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补首页推荐筛选翻页后保持条件的界面断言 |
| 2 | G-X02 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补首页折扣筛选翻页及详情价格一致性 |
| 2 | G-X03 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补价格区间应用和清除后的页面查询 |
| 2 | G-X04 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补组合筛选全部清除后的分页重置 |
| 2 | G-X05 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补详情多图切换与返回来源 |
| 2 | G-X06 | 缺少操作入口 | — | 现有商品详情未提供联系商家入口 |
| 2 | G-X07 | 缺少操作入口 | — | 现有商品详情未提供商家编辑入口 |
| 2 | G-X08 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补批量删除中部分失败时双方列表和图片 |
| 2 | G-X09 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补后台组合筛选与未加载页查询 |
| 2 | G-X10 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补隐藏或推荐修改后顾客首页及旧详情刷新 |
| 2 | G-X11 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补修改折扣与时长后新预约及旧快照 |
| 2 | G-X12 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补多图移除排序后详情和首页图片顺序 |
| 2 | G-X13 | 缺少操作入口 | — | 现有分类管理未发现排序操作 |
| 2 | G-X14 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补收藏筛选后进入详情与返回 |
| 2 | G-X20 | 浏览器专项 | [`catalog-supplement.spec.ts`](../tests/e2e/catalog-supplement.spec.ts) | 计划核对范围：补商品离开确认继续编辑和放弃路径 |
| 3 | G-ADMIN-03 | 浏览器专项 | [`profile-supplement.spec.ts`](../tests/e2e/profile-supplement.spec.ts)、[`auth-profile.spec.ts`](../tests/e2e/auth-profile.spec.ts) | 计划核对范围：入口测试只验证续费页面，缺后台当前商户状态与到期信息核对 |
| 3 | G-X15 | 浏览器专项 | [`profile-supplement.spec.ts`](../tests/e2e/profile-supplement.spec.ts) | 计划核对范围：补资料图片上传后顾客详情显示正确图片 |
| 3 | G-X16 | 浏览器专项 | [`profile-supplement.spec.ts`](../tests/e2e/profile-supplement.spec.ts) | 计划核对范围：补资料封面移除排序保存后顾客回读 |
| 3 | G-X17 | 浏览器专项 | [`profile-supplement.spec.ts`](../tests/e2e/profile-supplement.spec.ts) | 计划核对范围：补联系方式与网站保存后正确打开 |
| 3 | G-X18 | 浏览器专项 | [`profile-supplement.spec.ts`](../tests/e2e/profile-supplement.spec.ts) | 计划核对范围：补资料服务项保存后顾客展示及预约边界 |
| 3 | G-X19 | 浏览器专项 | [`profile-supplement.spec.ts`](../tests/e2e/profile-supplement.spec.ts) | 计划核对范围：补资料离开确认的放弃与继续两分支 |
| 3 | G-X65 | 浏览器专项 | [`profile-supplement.spec.ts`](../tests/e2e/profile-supplement.spec.ts) | 计划核对范围：补后台凭据设置后重新登录与绑定 |
| 3 | G-X66 | 浏览器专项 | [`profile-supplement.spec.ts`](../tests/e2e/profile-supplement.spec.ts) | 计划核对范围：补记住登录开关与重启恢复及退出 |
| 3 | G-X67 | 浏览器专项 | [`profile-supplement.spec.ts`](../tests/e2e/profile-supplement.spec.ts) | 计划核对范围：补网站外链返回商户资料 |
| 4 | G-EDITNEWS-04 | 浏览器专项 | [`announcement-workflows.spec.ts`](../tests/e2e/announcement-workflows.spec.ts)、[`announcementPush.test.cjs`](../tests/integration/announcementPush.test.cjs) | 计划核对范围：数据库验证队列和订阅筛选，页面测试只确认发布，缺发送结果到通知跳转的闭环 |
| 4 | G-EDITNEWS-05 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts)、[`announcementPush.test.cjs`](../tests/integration/announcementPush.test.cjs) | 计划核对范围：数据库验证重复发布幂等，缺界面超时重试后同一活动和通知去重 |
| 4 | G-EDITNEWS-06 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts)、[`announcement-workflows.spec.ts`](../tests/e2e/announcement-workflows.spec.ts) | 计划核对范围：测试直接移除夹具数据后访问旧链接，未从管理端执行删除；现有入口仅删草稿 |
| 4 | G-NEWS-04 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts)、[`announcement-workflows.spec.ts`](../tests/e2e/announcement-workflows.spec.ts) | 计划核对范围：测试直接打开通知网址，缺通知点击到活动定位的端到端路径 |
| 4 | G-X21 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts) | 计划核对范围：补保存草稿后顾客活动列表不出现 |
| 4 | G-X22 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts) | 计划核对范围：补草稿预览关闭后回管理页且不写入 |
| 4 | G-X23 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts) | 计划核对范围：补草稿编辑后发布并核对顾客内容 |
| 4 | G-X24 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts) | 计划核对范围：补活动编辑器退出确认与草稿保护 |
| 4 | G-X25 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts) | 计划核对范围：补移除封面后保存与发布均被阻止 |
| 4 | G-X26 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts) | 计划核对范围：补展开或图片查看后的入口未读计数联动 |
| 4 | G-X27 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts) | 计划核对范围：补订阅开关变更后设备注册与发布投递范围 |
| 4 | G-X28 | 浏览器专项 | [`announcement-supplement.spec.ts`](../tests/e2e/announcement-supplement.spec.ts) | 计划核对范围：补活动入口未读提示在查看后消除 |
| 5 | G-CHAT-04 | 浏览器专项 | [`chat-supplement.spec.ts`](../tests/e2e/chat-supplement.spec.ts)、[`chat-workflows.spec.ts`](../tests/e2e/chat-workflows.spec.ts) | 计划核对范围：测试模拟发送失败，缺服务端已写入但客户端超时后的重试去重；补已写入但响应丢失后重试及通知去重 |
| 5 | G-CHAT-06 | 浏览器专项 | [`chat-supplement.spec.ts`](../tests/e2e/chat-supplement.spec.ts)、[`chatPushPolicy.test.cjs`](../tests/integration/chatPushPolicy.test.cjs) | 计划核对范围：数据库验证身份隔离，缺切换身份后打开旧会话的界面路径 |
| 5 | G-THREADS-05 | 浏览器专项 | [`chat-supplement.spec.ts`](../tests/e2e/chat-supplement.spec.ts)、[`visibleChatReads.test.cjs`](../tests/integration/visibleChatReads.test.cjs) | 计划核对范围：数据库验证可见消息已读，缺打开会话后列表和入口未读数联动；补可见消息已读后列表和首页角标刷新 |
| 5 | G-X29 | 浏览器专项 | [`chat-supplement.spec.ts`](../tests/e2e/chat-supplement.spec.ts) | 计划核对范围：补置顶保存后列表重排且顾客视图不变 |
| 5 | G-X30 | 浏览器专项 | [`chat-supplement.spec.ts`](../tests/e2e/chat-supplement.spec.ts) | 计划核对范围：补商家删除会话后商家列表与顾客消息范围 |
| 5 | G-X31 | 浏览器专项 | [`chat-supplement.spec.ts`](../tests/e2e/chat-supplement.spec.ts) | 计划核对范围：补发送引用后对方点击定位原消息 |
| 5 | G-X32 | 领域单测 | [`showcaseChatDomains.test.ts`](../tests/unit/chat/showcaseChatDomains.test.ts) | 仅消息计划与快照解析，完整分享界面待验证 |
| 5 | G-X33 | 浏览器专项 | [`chat-booking-contact-supplement.spec.ts`](../tests/e2e/chat-booking-contact-supplement.spec.ts) | 计划核对范围：补预约卡发送到对方并核对权限与状态 |
| 5 | G-X34 | 浏览器专项 | [`chat-booking-contact-supplement.spec.ts`](../tests/e2e/chat-booking-contact-supplement.spec.ts) | 计划核对范围：补预约详情联系对应会话及返回 |
| 5 | G-X36 | 浏览器专项 | [`chat-supplement.spec.ts`](../tests/e2e/chat-supplement.spec.ts) | 计划核对范围：补聊天历史前后分页及定位恢复 |
| 5 | G-X38 | 领域单测 | [`showcaseChatDomains.test.ts`](../tests/unit/chat/showcaseChatDomains.test.ts) | 仅领域层，界面入口未接入 |
| 5 | G-X39 | 浏览器专项 | [`dual-media-acceptance.spec.ts`](../tests/e2e/dual-media-acceptance.spec.ts) | 验证下载确认及下载链接，设备实际保存需实机验证 |
| 5 | G-X40 | 领域单测 | [`showcaseChatDomains.test.ts`](../tests/unit/chat/showcaseChatDomains.test.ts) | 仅领域层，界面入口未接入 |
| 5 | G-X41 | 浏览器专项 | [`chat-supplement.spec.ts`](../tests/e2e/chat-supplement.spec.ts) | 计划核对范围：补点击引用定位与搜索返回上下文 |
| 6 | G-APPT-01 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts)、[`booking-workflows.spec.ts`](../tests/e2e/booking-workflows.spec.ts) | 计划核对范围：验证写入记录，缺新预约在商家日历及顾客列表的连续回读 |
| 6 | G-APPT-03 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts)、[`employeeBooking.test.cjs`](../tests/integration/employeeBooking.test.cjs) | 计划核对范围：数据库和领域层验证员工限制，缺顾客选择服务后的员工列表联动；补切换服务后员工和订金报价同时刷新 |
| 6 | G-APPT-06 | 浏览器专项 | [`payment-return-supplement.spec.ts`](../tests/e2e/payment-return-supplement.spec.ts)、[`bookingDepositCheckout.test.cjs`](../tests/integration/bookingDepositCheckout.test.cjs) | 计划核对范围：结账与支付数据库测试分开，缺支付返回后双方页面的状态联动；补支付返回状态查询到预约页与后台刷新 |
| 6 | G-APPT-07 | 浏览器专项 | [`payment-return-supplement.spec.ts`](../tests/e2e/payment-return-supplement.spec.ts)、[`bookingDepositCheckout.test.cjs`](../tests/integration/bookingDepositCheckout.test.cjs) | 计划核对范围：验证未支付保护，缺支付取消返回后占位释放及页面恢复 |
| 6 | G-BOOKADMIN-03 | 已有测试 | [`employeeBooking.test.cjs`](../tests/integration/employeeBooking.test.cjs)、[`showcaseEmployeeScheduleDomain.test.ts`](../tests/unit/employees/showcaseEmployeeScheduleDomain.test.ts) | 计划核对范围：数据库验证分配限制，缺后台分配后双方详情同步 |
| 6 | G-BOOKADMIN-04 | 浏览器专项 | [`admin-booking-acceptance.spec.ts`](../tests/e2e/admin-booking-acceptance.spec.ts)、[`bookingDepositRefunds.test.cjs`](../tests/integration/bookingDepositRefunds.test.cjs) | 计划核对范围：浏览器验证取消同步，缺同次操作的订金退款状态联动 |
| 6 | G-BOOKSET-01 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts)、[`booking-chat-acceptance.spec.ts`](../tests/e2e/booking-chat-acceptance.spec.ts) | 计划核对范围：页面只验证保存，数据库另测时段规则，缺顾客刷新可选时段；补窗口间隔保存后顾客实际可选时段 |
| 6 | G-BOOKSET-04 | 浏览器专项 | [`boundary-acceptance.spec.ts`](../tests/e2e/boundary-acceptance.spec.ts)、[`bookingDepositFoundation.test.cjs`](../tests/integration/bookingDepositFoundation.test.cjs) | 计划核对范围：现有测试验证订金退款提前量；目录需明确适用订金及旧订单快照 |
| 6 | G-EMP-02 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts)、[`employeeBooking.test.cjs`](../tests/integration/employeeBooking.test.cjs) | 计划核对范围：数据库验证服务限制，缺编辑服务后顾客员工列表刷新；补解绑服务后新预约不再列出该员工 |
| 6 | G-EMP-03 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts)、[`employee-workflows.spec.ts`](../tests/e2e/employee-workflows.spec.ts) | 计划核对范围：页面验证停用保存，数据库验证可用性规则，缺顾客已打开表单后的停用处理 |
| 6 | G-EMP-04 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts)、[`employeeBooking.test.cjs`](../tests/integration/employeeBooking.test.cjs) | 计划核对范围：数据库验证排班时段，缺商家保存排班后顾客时段页面更新；补休息日与例外日期保存后顾客时段及分配 |
| 6 | G-MYBOOK-02 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts)、[`dual-client-acceptance.spec.ts`](../tests/e2e/dual-client-acceptance.spec.ts) | 计划核对范围：取消状态和退款显示分开验证，缺顾客取消后商家日历同步 |
| 6 | G-MYBOOK-04 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts)、[`dual-client-acceptance.spec.ts`](../tests/e2e/dual-client-acceptance.spec.ts) | 计划核对范围：数据库验证旧时段释放，浏览器只核对新时间写入，缺两端时段回读；补商家改期后顾客与日历和提醒同步 |
| 6 | G-MYBOOK-05 | 浏览器专项 | [`payment-return-supplement.spec.ts`](../tests/e2e/payment-return-supplement.spec.ts)、[`refund-acceptance.spec.ts`](../tests/e2e/refund-acceptance.spec.ts) | 计划核对范围：退款界面使用手动更新的模拟数据，缺真实工作任务至界面闭环 |
| 6 | G-X43 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts) | 计划核对范围：补顾客与商家改期放弃草稿后原预约不变 |
| 6 | G-X44 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts) | 计划核对范围：补商家确认后顾客列表和通知状态 |
| 6 | G-X45 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts) | 计划核对范围：补商家完成后顾客列表及通知条件 |
| 6 | G-X46 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts) | 计划核对范围：补商家标记未到场后顾客状态和订金保留 |
| 6 | G-X48 | 浏览器专项 | [`booking-filter-supplement.spec.ts`](../tests/e2e/booking-filter-supplement.spec.ts) | 计划核对范围：补顾客和商家状态筛选的跨页结果 |
| 6 | G-X49 | 浏览器专项 | [`booking-filter-supplement.spec.ts`](../tests/e2e/booking-filter-supplement.spec.ts) | 计划核对范围：补双角色服务筛选跨页及返回状态 |
| 6 | G-X50 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts) | 计划核对范围：补预约联系方式复制结果与无写入 |
| 6 | G-X51 | 浏览器专项 | [`booking-filter-supplement.spec.ts`](../tests/e2e/booking-filter-supplement.spec.ts) | 验证请求失败后重试，日期和员工切换后的冲突提交仍需核对 |
| 6 | G-X52 | 已有测试 | [`bookingReminders.test.cjs`](../tests/integration/bookingReminders.test.cjs) | 验证数据库领取、重试与取消，实际设备投递需单独验证 |
| 6 | G-X56 | 浏览器专项 | [`booking-supplement.spec.ts`](../tests/e2e/booking-supplement.spec.ts) | 计划核对范围：补提醒模式保存后新旧预约提醒资格 |
| 7 | G-CLOUD-03 | 浏览器专项 | [`boundary-acceptance.spec.ts`](../tests/e2e/boundary-acceptance.spec.ts)、[`cloud-renewal.spec.ts`](../tests/e2e/cloud-renewal.spec.ts) | 计划核对范围：验证清除未完成订单，缺支付平台取消返回的完整路由 |
| 7 | G-CLOUD-04 | 浏览器专项 | [`payment-supplement.spec.ts`](../tests/e2e/payment-supplement.spec.ts)、[`cloudRenewal.test.cjs`](../tests/integration/cloudRenewal.test.cjs) | 计划核对范围：数据库验证续费幂等，缺付款确认后续费页和后台有效期回读 |
| 7 | G-CLOUD-05 | 浏览器专项 | [`boundary-acceptance.spec.ts`](../tests/e2e/boundary-acceptance.spec.ts)、[`freeCloudLifecycle.test.cjs`](../tests/integration/freeCloudLifecycle.test.cjs) | 计划核对范围：验证资料保存限制，缺各类写入口与服务端过期拦截统一核对 |
| 7 | G-PAY-01 | 浏览器专项 | [`payment-supplement.spec.ts`](../tests/e2e/payment-supplement.spec.ts)、[`bookingDepositDirectCharges.test.cjs`](../tests/integration/bookingDepositDirectCharges.test.cjs) | 计划核对范围：模拟 Edge 状态与连接，缺收款设置页面到顾客报价的联动 |
| 7 | G-PAY-02 | 浏览器专项 | [`payment-return-supplement.spec.ts`](../tests/e2e/payment-return-supplement.spec.ts)、[`payment-supplement.spec.ts`](../tests/e2e/payment-supplement.spec.ts) | 计划核对范围：数据库及 Edge 测试启用与结账，缺设置页启用后顾客预约进入支付 |
| 7 | G-PAY-03 | 浏览器专项 | [`payment-supplement.spec.ts`](../tests/e2e/payment-supplement.spec.ts)、[`bookingDepositDirectCharges.test.cjs`](../tests/integration/bookingDepositDirectCharges.test.cjs) | 计划核对范围：Edge 拒绝未就绪账户，缺设置页的提示与禁止启用 |
| 7 | G-PAY-04 | 已有测试 | [`bookingDepositCheckout.test.cjs`](../tests/integration/bookingDepositCheckout.test.cjs)、[`bookingDepositRefunds.test.cjs`](../tests/integration/bookingDepositRefunds.test.cjs) | 已测回调与幂等，真实支付平台需验收 |
| 7 | G-X57 | 浏览器专项 | [`payment-supplement.spec.ts`](../tests/e2e/payment-supplement.spec.ts) | 计划核对范围：补收款连接页面跳转返回后状态和报价 |
| 7 | G-X58 | 浏览器专项 | [`payment-supplement.spec.ts`](../tests/e2e/payment-supplement.spec.ts) | 计划核对范围：补账户管理跳转返回后页面状态 |
| 7 | G-X59 | 浏览器专项 | [`payment-supplement.spec.ts`](../tests/e2e/payment-supplement.spec.ts) | 计划核对范围：补修改服务金额后新报价和旧支付快照 |
| 7 | G-X61 | 浏览器专项 | [`payment-return-supplement.spec.ts`](../tests/e2e/payment-return-supplement.spec.ts) | 计划核对范围：补商家点击退款重试后顾客状态变化 |
| 7 | G-X62 | 浏览器专项 | [`payment-supplement.spec.ts`](../tests/e2e/payment-supplement.spec.ts) | 计划核对范围：补恢复未完成支付并确认最终有效期 |
| 7 | G-X63 | 浏览器专项 | [`payment-return-supplement.spec.ts`](../tests/e2e/payment-return-supplement.spec.ts) | 使用模拟迟到的服务状态验证回读，真实付款回调需平台验收 |
| 8 | G-NAV-01 | 浏览器专项 | [`navigation-supplement.spec.ts`](../tests/e2e/navigation-supplement.spec.ts)、[`catalog-workflows.spec.ts`](../tests/e2e/catalog-workflows.spec.ts) | 计划核对范围：验证部分返回路径，缺弹窗和多层搜索详情完整返回组合 |
| 8 | G-NAV-02 | 浏览器专项 | [`navigation-supplement.spec.ts`](../tests/e2e/navigation-supplement.spec.ts)、[`pwa-navigation.spec.ts`](../tests/e2e/pwa-navigation.spec.ts) | 计划核对范围：桌面和移动视口只检查首页，缺其他主要页面 |
| 8 | G-NAV-03 | 浏览器专项 | [`navigation-supplement.spec.ts`](../tests/e2e/navigation-supplement.spec.ts)、[`catalog-acceptance-gaps.spec.ts`](../tests/e2e/catalog-acceptance-gaps.spec.ts) | 计划核对范围：验证商品表单和首页键盘，缺其他弹窗焦点与退出 |
| 8 | G-PRIV-02 | 浏览器专项 | [`navigation-supplement.spec.ts`](../tests/e2e/navigation-supplement.spec.ts)、[`guestIdentity.test.cjs`](../tests/integration/guestIdentity.test.cjs) | 计划核对范围：数据库验证顾客身份隔离，缺两个浏览器的私有聊天和预约界面联动 |
| 8 | G-PWA-01 | 浏览器专项 | [`pwa-navigation.spec.ts`](../tests/e2e/pwa-navigation.spec.ts) | 系统安装或设备通知仍需实机验收 |
| 8 | G-PWA-02 | 浏览器专项 | [`service-worker-lifecycle.spec.ts`](../tests/e2e/service-worker-lifecycle.spec.ts)、[`serviceWorkerAcceptance.test.cjs`](../tests/integration/serviceWorkerAcceptance.test.cjs) | 系统安装或设备通知仍需实机验收 |
| 8 | G-PWA-03 | 浏览器专项 | [`service-worker-lifecycle.spec.ts`](../tests/e2e/service-worker-lifecycle.spec.ts)、[`serviceWorkerAcceptance.test.cjs`](../tests/integration/serviceWorkerAcceptance.test.cjs) | 系统安装或设备通知仍需实机验收 |
| 8 | G-PWA-06 | 浏览器专项 | [`boundary-acceptance.spec.ts`](../tests/e2e/boundary-acceptance.spec.ts)、[`serviceWorkerAcceptance.test.cjs`](../tests/integration/serviceWorkerAcceptance.test.cjs) | 系统安装或设备通知仍需实机验收 |
| 8 | G-SYNC-02 | 浏览器专项 | [`navigation-supplement.spec.ts`](../tests/e2e/navigation-supplement.spec.ts)、[`dual-client-acceptance.spec.ts`](../tests/e2e/dual-client-acceptance.spec.ts) | 计划核对范围：两端依次保存资料，缺同时提交及旧响应晚到的冲突处理 |
| 8 | G-SYNC-03 | 已有测试 | [`guestIdentity.test.cjs`](../tests/integration/guestIdentity.test.cjs)、[`merchantTenantIsolation.test.cjs`](../tests/integration/merchantTenantIsolation.test.cjs) | 计划核对范围：数据库夹具验证匿名顾客隔离，缺商户 A 直接写商户 B 各资源 |
| 8 | G-X64 | 领域单测 | [`showcaseSyncDomain.test.ts`](../tests/unit/sync/showcaseSyncDomain.test.ts) | 仅队列重试，后台触发至页面回读待验证 |
| 8 | G-X68 | 浏览器专项 | [`navigation-supplement.spec.ts`](../tests/e2e/navigation-supplement.spec.ts) | 计划核对范围：补首页底部所有入口及返回路径 |
| 8 | G-X69 | 浏览器专项 | [`navigation-supplement.spec.ts`](../tests/e2e/navigation-supplement.spec.ts) | 计划核对范围：补弹窗和多层离开确认与浏览器后退 |
| 8 | G-X71 | 浏览器专项 | [`navigation-supplement.spec.ts`](../tests/e2e/navigation-supplement.spec.ts) | 计划核对范围：补预约通知点击后定位本人预约并处理失效 |
| 8 | G-X72 | 浏览器专项 | [`push-permission-supplement.spec.ts`](../tests/e2e/push-permission-supplement.spec.ts) | 模拟权限恢复、浏览器订阅和当前商户设备注册，真实推送需实机验证 |
| 8 | G-X73 | 浏览器专项 | [`lifecycle-supplement.spec.ts`](../tests/e2e/lifecycle-supplement.spec.ts) | 模拟前后台切换及商品刷新，会话和旧请求隔离仍需核对 |
| 8 | G-X74 | 领域单测 | [`showcaseSyncDomain.test.ts`](../tests/unit/sync/showcaseSyncDomain.test.ts) | 仅同步队列，其他本地草稿恢复待验证 |
| 8 | G-X75 | 浏览器专项 | [`navigation-supplement.spec.ts`](../tests/e2e/navigation-supplement.spec.ts) | 计划核对范围：补切店后旧请求晚到不覆盖当前店与通知权限 |

## 仍需核对的范围

- 商品详情联系、详情编辑和分类排序在现有界面缺少操作入口，G-X06、G-X07、G-X13 无法按原场景执行浏览器验收。
- 商品分享、聊天选择和会话内查找的部分能力仅有领域测试，G-X32、G-X38、G-X40 的完整界面路径尚未验证。
- 同步队列与离线恢复已有领域测试，G-X64、G-X74 的全部后台操作和草稿恢复仍需补充验证。
- 支付与退款使用模拟服务及数据库测试。真实支付平台回调、系统通知投递、安装和设备下载需在相应平台验收。
- 预约提醒已验证数据库领取、重试和取消，实际设备收到提醒仍需验证。其余场景的原计划范围可对照各测试文件逐项核查。
