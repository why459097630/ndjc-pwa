# NDJC 72 项验收缺口三轮实施计划

基线 main 64281f4f96f7bd22dc5427c7c6e6785f7e6f149e。以现有 134 项目录和实测结果为依据，72 项为部分验证。

## 范围与执行

- 第一轮补齐页面操作、商品、资料、导航和同步，第二轮覆盖聊天、预约、员工、活动及支付链路，第三轮处理工作线程、设备和规则差异并完成全量验收。
- 优先复用现有 Playwright 夹具、Node 单元测试、PGlite 迁移测试及报告。UI 维持现有组件和样式。只在发现可复现缺陷时修复直接上下游。
- 测试使用隔离身份、模拟支付和推送。生产 Supabase 仅核对结构，确有必要的数据库修复才建立迁移并验证；禁止向真实设备发送通知或触发资金操作。
- 每轮运行关联测试、目录检查、类型检查，通过后提交 main。保留原场景编号。只有断言覆盖原预期且运行通过才升级完整状态。
- 需要真实设备或规则决定的项目保留待验收状态并记录原因。不得以模拟通过替代实际送达、安装或未确认的业务规则。

## 第 1 轮

| 编号 | 原预期 | 修改与验证 | 现有测试入口 |
| --- | --- | --- | --- |
| HOME-01 打开首页 | 显示该商户已发布商品和正确品牌信息 | 核对当前商户商品、品牌资源及商户切换；品牌以实际展示和安装清单分别断言 | `tests/e2e/showcase.spec.ts` |
| HOME-04 分页浏览 | 继续加载无重复，分类查询包含未加载商品 | 扩展分页夹具至超过首屏上限，滚动后切换分类并校验请求参数与去重 | `tests/unit/catalog/showcaseCatalogDomain.test.ts` |
| HOME-05 排序 | 顺序符合所选规则且分页结果一致 | 跨页价格与名称排序，核对全局顺序及切换后重置游标 | `tests/e2e/showcase.spec.ts`<br>`tests/unit/catalog/showcaseCatalogDomain.test.ts` |
| ADMIN-04 入口导航 | 返回正确层级且不丢失登录状态 | 连续进入两个后台子页并逐层返回，确认登录保持 | `tests/e2e/auth-profile.spec.ts` |
| ITEM-06 翻页搜索 | 查询完整数据且分页状态正确 | 在后台商品列表搜索首批之外的商品，检查云端筛选与分页 | `tests/unit/catalog/showcaseCatalogDomain.test.ts` |
| DETAIL-05 商品失效 | 显示不可用且不能继续预约 | 模拟详情打开后商品被删除，验证刷新和预约提交的不可用反馈 | `tests/integration/employeeBooking.test.cjs` |
| EDIT-02 图片上传 | 图片显示在对应商品 | 上传图片保存后打开顾客详情，检查图片地址和对应商品 | `tests/e2e/catalog-workflows.spec.ts` |
| EDIT-05 保存重复点击 | 只产生一次有效写入 | 延迟保存请求并尝试重复操作，校验仅一次有效写入 | `tests/e2e/catalog-workflows.spec.ts` |
| PROFILEVIEW-03 缺少可选信息 | 无空白错误链接或多余占位 | 清空可选字段，检查地图入口及空占位 | `tests/e2e/auth-profile.spec.ts` |
| PROFILE-01 修改资料 | 顾客详情显示新资料 | 保存名称、地址、营业时间后重新打开顾客详情核对 | `tests/e2e/auth-profile.spec.ts` |
| PROFILE-04 保存失败 | 提示失败且保留输入 | 注入保存失败，断言错误反馈、保留输入及重试成功 | `tests/e2e/auth-profile.spec.ts` |
| FAV-03 空收藏 | 显示空状态 | 取消全部收藏后检查空状态 | `tests/unit/favorites/showcaseFavoritesDomain.test.ts` |
| FAV-04 商品已删除 | 不展示可操作的失效商品 | 删除已收藏商品后重新打开收藏，核对失效操作 | `tests/unit/favorites/showcaseFavoritesDomain.test.ts` |
| NAV-01 系统返回 | 返回来源页且无循环 | 多层页面浏览器返回与触控返回路径分别验证 | `tests/e2e/catalog-workflows.spec.ts` |
| NAV-03 键盘操作 | 焦点可见且表单可提交或退出 | 用键盘完成表单、弹窗和退出，检查焦点 | `tests/e2e/catalog-workflows.spec.ts` |
| SYNC-01 离线修改 | 状态可见且数据按规则同步 | 模拟断网编辑、恢复网络和同步，检查状态与最终数据 | `tests/unit/sync/showcaseSyncDomain.test.ts` |
| SYNC-02 多端修改 | 刷新后按现有冲突规则显示结果 | 两上下文并发修改并刷新，核对现有冲突规则 | `tests/unit/sync/showcaseSyncDomain.test.ts` |

验收运行关联浏览器、Node 和数据库测试，检查失败与部分验证状态。

## 第 2 轮

| 编号 | 原预期 | 修改与验证 | 现有测试入口 |
| --- | --- | --- | --- |
| THREADS-01 加载会话 | 显示当前商户会话及最近消息 | 准备两个商户会话，检查列表与最近消息归属 | `tests/unit/chat/showcaseChatDomains.test.ts`<br>`tests/e2e/chat-workflows.spec.ts` |
| THREADS-02 搜索会话 | 找到匹配会话 | 在未加载会话中按名称搜索，核对云端查询与结果 | `tests/integration/chatThreadQueries.test.cjs` |
| THREADS-03 重命名会话 | 后续显示沿用修改后的名称 | 重命名后刷新并加入新消息，验证名称仍保留 | `tests/unit/chat/showcaseChatDomains.test.ts` |
| THREADS-04 分页与返回 | 列表无重复且保留合理位置 | 加载下一页、打开会话、返回并核对顺序与位置 | `tests/unit/chat/showcaseChatDomains.test.ts` |
| THREADS-05 未读状态 | 未读状态随读取更新 | 打开未读会话，核对可见消息已读及其他会话不变 | `tests/integration/visibleChatReads.test.cjs` |
| CHAT-01 发送文字 | 双方看到一条内容一致的消息 | 双角色验证发送后的内容和消息唯一性，复用现有聊天夹具 | `tests/unit/chat/showcaseChatDomains.test.ts`<br>`tests/e2e/chat-workflows.spec.ts` |
| CHAT-03 发送图片 | 双方可查看对应图片 | 发送图片并检查接收方预览、回退和私有存储权限 | `tests/unit/chat/showcaseChatDomains.test.ts`<br>`tests/integration/chatImagePolicies.test.cjs` |
| CHAT-04 发送失败 | 明确提示状态且重试无重复 | 注入发送失败再重试，检查失败提示和唯一消息 | `tests/unit/chat/showcaseChatDomains.test.ts` |
| CHAT-06 角色隔离 | 无法读取他人私有消息 | 独立身份切换后访问旧会话，验证页面和服务端隔离 | `tests/integration/visibleChatReads.test.cjs`<br>`tests/integration/chatPushPolicy.test.cjs` |
| SEARCH-01 搜索消息 | 显示当前会话匹配结果 | 搜索命中消息并打开对应会话位置 | `tests/unit/chat/showcaseChatDomains.test.ts` |
| SEARCH-03 查看更多 | 无重复且按既定顺序显示 | 跨页搜索匹配，核对顺序、去重与返回 | `tests/unit/chat/showcaseChatDomains.test.ts` |
| MEDIA-01 查看图片 | 显示对应图片并可返回会话 | 打开已发送图片并返回，验证对应图片 | `tests/unit/chat/showcaseChatDomains.test.ts` |
| MEDIA-02 图片失效 | 显示失败状态且可退出 | 模拟图片加载失败，检查失败状态与退出 | `tests/unit/chat/showcaseChatDomains.test.ts` |
| MEDIA-03 跨会话访问 | 拒绝访问 | 检查跨商户图片读写权限及可见范围 | `tests/integration/chatImagePolicies.test.cjs` |
| APPT-03 员工筛选 | 只显示能提供该服务的员工 | 配置不同员工服务，验证顾客可选项及服务端拒绝不合适员工 | `tests/unit/employees/showcaseEmployeeScheduleDomain.test.ts`<br>`tests/integration/employeeBooking.test.cjs`<br>`tests/integration/employeeBooking.test.cjs` |
| APPT-06 订金支付 | 支付状态与预约状态一致 | 模拟订金支付完成，验证预约和支付状态一致 | `tests/integration/bookingDepositCheckout.test.cjs` |
| APPT-07 支付取消 | 不把未支付订单标为已支付 | 模拟取消支付返回，验证未支付预约状态 | `tests/integration/bookingDepositCheckout.test.cjs` |
| MYBOOK-01 查看预约 | 只显示本人预约 | 独立顾客身份查询预约，验证列表归属 | `tests/unit/repositories/showcaseBookingRepository.test.ts` |
| MYBOOK-02 取消预约 | 状态更新且商家可见 | 取消预约后刷新商家和顾客视图，验证状态及退款 | `tests/integration/bookingDepositRefunds.test.cjs`<br>`tests/unit/booking/showcaseBookingDomain.test.ts` |
| MYBOOK-04 改期 | 旧时段释放且新时段正确 | 改期后验证新时段、旧时段释放与版本冲突 | `tests/unit/repositories/showcaseBookingRepository.test.ts` |
| MYBOOK-05 退款状态 | 退款状态和实际结果一致 | 模拟退款成功和失败，核对状态、重试与展示 | `tests/integration/bookingDepositRefunds.test.cjs`<br>`tests/integration/bookingDepositRefunds.test.cjs` |
| NEWS-02 打开公告 | 显示对应内容且已读状态正确 | 打开公告后返回并重新进入，核对已读状态 | `tests/e2e/showcase.spec.ts` |
| NEWS-03 分页公告 | 无重复并保持顺序 | 分页加载跨页公告并检查顺序和去重 | `tests/unit/repositories/showcaseAnnouncementRepository.test.ts` |
| NEWS-04 推送进入 | 定位正确商户和公告 | 模拟通知路由，验证对应商户公告及访问权限 | `tests/integration/announcementNavigation.test.cjs` |
| NEWS-05 公告已删除 | 显示不可用并能返回 | 删除公告后打开旧入口，核对不可用与返回 | `tests/unit/repositories/showcaseAnnouncementRepository.test.ts` |
| EMP-01 添加员工 | 列表显示员工与正确服务 | 添加员工并绑定服务，核对列表和保存数据 | `tests/integration/employeeSchedules.test.cjs` |
| EMP-02 编辑服务 | 预约可选员工随之更新 | 编辑服务后核对预约员工候选列表 | `tests/integration/employeeBooking.test.cjs` |
| EMP-03 停用员工 | 新预约不可选择该员工 | 停用员工后检查新预约候选与服务端拒绝 | `tests/integration/employeeBooking.test.cjs` |
| EMP-04 设置排班 | 可预约时间符合排班 | 设置工作时间及休息日，核对可预约时段 | `tests/unit/employees/showcaseEmployeeScheduleDomain.test.ts`<br>`tests/integration/employeeSchedules.test.cjs`<br>`tests/integration/employeeBooking.test.cjs`<br>`tests/unit/booking/showcaseBookingCalendarDomain.test.ts` |
| EMP-05 冲突校验 | 提示错误且不保存无效排班 | 输入无效排班，核对表单错误和无写入 | `tests/unit/employees/showcaseEmployeeScheduleDomain.test.ts`<br>`tests/integration/employeeSchedules.test.cjs` |
| BOOKADMIN-01 日周切换 | 显示对应日期预约 | 切换日周视图并核对各日期预约 | `tests/unit/booking/showcaseBookingCalendarDomain.test.ts`<br>`tests/unit/booking/showcaseBookingCalendarDomain.test.ts` |
| BOOKADMIN-03 分配员工 | 仅允许合适员工且保存后显示一致 | 分配合适员工，验证保存后显示及不合适员工拒绝 | `tests/unit/employees/showcaseEmployeeScheduleDomain.test.ts`<br>`tests/integration/employeeBooking.test.cjs`<br>`tests/integration/employeeBooking.test.cjs` |
| BOOKADMIN-04 取消预约 | 状态同步到顾客端并按规则处理订金 | 商家取消后顾客刷新，核对状态与订金处理 | `tests/integration/bookingDepositRefunds.test.cjs` |
| BOOKADMIN-06 分页筛选 | 显示该时间范围全部匹配记录 | 跨页选择未加载日期，核对全部匹配记录 | `tests/unit/booking/showcaseBookingCalendarDomain.test.ts`<br>`tests/unit/booking/showcaseBookingCalendarDomain.test.ts` |
| BOOKSET-01 修改营业预约规则 | 顾客可选时段按新规则变化 | 保存新营业时间后请求顾客可选时段 | `tests/unit/booking/showcaseBookingDomain.test.ts` |
| BOOKSET-02 无效时间 | 提示错误且不保存 | 结束早于开始时检查错误提示及无写入 | `tests/unit/booking/showcaseBookingDomain.test.ts` |
| BOOKSET-03 预约开关 | 不允许创建新预约 | 关闭预约后验证顾客入口及提交拒绝 | `tests/unit/booking/showcaseBookingDomain.test.ts` |
| PAY-01 查看收款状态 | 显示当前商户连接状态 | 打开收款设置核对当前商户连接状态 | `tests/integration/bookingDepositDirectCharges.test.cjs` |
| PAY-02 启用订金 | 有效服务按设置要求支付 | 模拟连接账户启用订金，检查服务支付要求 | `tests/integration/bookingDepositCheckout.test.cjs` |
| PAY-03 未连接账户 | 提示先完成收款设置 | 未连接时尝试启用，检查提示及无写入 | `tests/integration/bookingDepositDirectCharges.test.cjs` |
| CLOUD-03 付款取消 | 不延长服务期且允许重试 | 模拟支付取消返回，核对期限不变并可重试 | `tests/e2e/cloud-renewal.spec.ts` |
| CLOUD-05 服务到期 | 写入权限与状态提示符合规则 | 模拟到期商户读取状态与写入拒绝 | `tests/integration/freeCloudLifecycle.test.cjs` |
| EDITNEWS-04 发送通知 | 仅目标测试订阅收到对应通知 | 隔离目标订阅和非目标订阅，验证队列及发送结果 | `tests/integration/announcementPush.test.cjs` |
| EDITNEWS-05 重复发布 | 不重复创建活动或发送通知 | 重复提交同一发布请求，验证活动及推送事件唯一 | `tests/integration/announcementPush.test.cjs` |
| EDITNEWS-06 删除活动 | 提示已不可用 | 删除后访问旧公告入口，核对不可用提示 | `tests/unit/repositories/showcaseAnnouncementRepository.test.ts` |
| PWA-04 拒绝推送权限 | 显示权限状态且不反复强制弹窗 | 进入通知设置检查拒绝状态和不重复弹窗 | `tests/e2e/pwa-navigation.spec.ts` |
| PRIV-02 访客身份隔离 | 各自私有预约与聊天不互相泄露 | 两独立身份检查私有预约与聊天，复用数据库权限和浏览器夹具 | `tests/integration/guestIdentity.test.cjs` |

验收运行关联浏览器、Node 和数据库测试，检查失败与部分验证状态。

## 第 3 轮

| 编号 | 原预期 | 修改与验证 | 现有测试入口 |
| --- | --- | --- | --- |
| MYBOOK-03 超时取消 | 按规则阻止并提示原因 | 核对原预期和现有规则，超时目前决定订金退款；保留差异，禁止擅改规则 | `tests/integration/bookingDepositRefunds.test.cjs` |
| BOOKSET-04 取消规则 | 按保存的期限判断 | 验证期限影响退款的现有行为，普通取消限制另列规则差异 | `tests/integration/bookingDepositRefunds.test.cjs` |
| EDITNEWS-03 编辑活动 | 顾客看到更新内容 | 核对已发布编辑入口；当前只支持草稿，记录规则差异，不扩展产品功能 | `tests/e2e/announcement-workflows.spec.ts` |
| PWA-01 安装应用 | 图标名称与启动入口正确 | 验证安装清单与启动入口，实际系统安装留设备验收 | `tests/e2e/pwa-navigation.spec.ts` |
| PWA-02 离线打开 | 显示可用离线界面并提示网络限制 | 验证缓存与断网页面，补充浏览器离线测试及真机记录 | `tests/integration/serviceWorkerAcceptance.test.cjs` |
| PWA-03 版本更新 | 更新提示与刷新行为符合现有策略 | 模拟旧新工作线程更新，核对提示和刷新，保留真机验收 | `tests/integration/serviceWorkerAcceptance.test.cjs` |
| PWA-05 退出后推送 | 不向已退出商家身份展示私密通知 | 检查退出解绑与失败分支、私密通知路由；真实送达需隔离设备 | `tests/unit/repositories/showcasePushDeviceRepository.test.ts` |
| PWA-06 通知跳转 | 打开正确页面且校验访问权限 | 模拟通知点击检查商户路由和登录权限，真机送达单独验收 | `tests/integration/serviceWorkerAcceptance.test.cjs` |

验收运行关联浏览器、Node 和数据库测试，检查失败与部分验证状态。

## 最终验收

运行 npm run test:acceptance-node、npm run test:e2e、npm run acceptance:report -- --require-results。另运行类型检查和全量回归。报告逐项区分完整、部分、真机待验及规则待确认。
