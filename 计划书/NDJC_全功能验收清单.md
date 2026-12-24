# NDJC 全功能验收清单

本文件由 `tests/acceptance/catalog.json` 生成。修改清单后运行 `npm run acceptance:generate`，并提交生成结果。

共 150 个场景，覆盖 26 个页面类型。已有自动测试关联 150 项，其余 0 项需人工验收或补充自动测试。关联文件仅供定位，不代表该场景已自动验证。

优先级 P0 为权限、资金或关键写入风险，P1 为常规功能。实际验收须同时检查预期和测试结果。

## 首页与商品浏览

相关源码 `src/features/feature-showcase-web/catalog/showcaseCatalogDomain.ts`，`src/features/feature-showcase-web/view-model/useShowcaseCatalogState.ts`，`src/features/feature-showcase-web/view-model/useShowcaseCatalogActions.ts`，`src/features/feature-showcase-web/repositories/domains/catalogRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/customer/showcaseCustomerScreens.tsx`，`src/ui-packs/ui-pack-clean-neutral-web/common/showcaseCatalog.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| HOME-01 打开首页 | 顾客 / Home | 从有效商户入口打开首页 | 显示该商户已发布商品和正确品牌信息 | P1 | e2e `tests/e2e/showcase.spec.ts` |
| HOME-02 切换分类 | 顾客 / Home | 选择分类再返回 All | 只显示对应分类且可恢复全部 | P1 | e2e `tests/e2e/showcase.spec.ts` |
| HOME-03 按名称搜索 | 顾客 / Home | 输入完整名称、部分名称和不存在的名称 | 结果按名称匹配且无结果时显示空状态 | P1 | e2e `tests/e2e/showcase.spec.ts` |
| HOME-04 分页浏览 | 顾客 / Home | 滚动至下一页并切换分类 | 继续加载无重复，分类查询包含未加载商品 | P1 | unit 部分验证 `tests/unit/catalog/showcaseCatalogDomain.test.ts`，e2e `tests/e2e/catalog-acceptance-gaps.spec.ts` |
| HOME-05 排序 | 顾客 / Home | 切换名称和价格排序 | 顺序符合所选规则且分页结果一致 | P1 | e2e 部分验证 `tests/e2e/showcase.spec.ts`，unit 部分验证 `tests/unit/catalog/showcaseCatalogDomain.test.ts`，e2e `tests/e2e/catalog-acceptance-gaps.spec.ts` |
| HOME-06 打开商品 | 顾客 / Home | 点击商品后返回首页 | 详情对应所点商品且返回位置合理 | P1 | e2e `tests/e2e/showcase.spec.ts` |
| HOME-07 云端返回空列表 | 顾客 / Home | 清空测试商户商品后刷新 | 显示空状态且不回退展示过期商品 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |

## 商家登录

相关源码 `src/features/feature-showcase-web/auth/showcaseAuthSessionManager.ts`，`src/features/feature-showcase-web/auth/showcaseStoreSession.ts`，`src/features/feature-showcase-web/view-model/useShowcaseAuthState.ts`，`src/features/feature-showcase-web/repositories/domains/accountRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/customer/showcaseCustomerScreens.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| AUTH-01 正确凭据登录 | 商家 / Login | 输入有效测试账号并登录 | 进入所属商户后台 | P0 | e2e `tests/e2e/auth-profile.spec.ts` |
| AUTH-02 错误凭据登录 | 商家 / Login | 输入错误密码并提交 | 显示可理解的错误且不进入后台 | P0 | e2e `tests/e2e/auth-profile.spec.ts` |
| AUTH-03 重复提交 | 商家 / Login | 连续点击登录 | 请求期间防重复提交 | P0 | e2e `tests/e2e/auth-profile.spec.ts` |
| AUTH-04 会话失效 | 商家 / Login | 使用过期会话进入后台 | 要求重新登录且不显示私有数据 | P1 | e2e `tests/e2e/session-expiry.spec.ts` |
| AUTH-05 切换账号 | 商家 / Login | 退出后登录另一商户 | 只显示新商户数据 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |
| AUTH-06 未登录进入后台 | 商家 / Login | 未登录时点击后台入口 | 显示邮箱和密码登录表单 | P0 | e2e `tests/e2e/showcase.spec.ts` |

## 后台入口

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseAuthState.ts`，`src/features/feature-showcase-web/showcaseHost.ts`，`src/ui-packs/ui-pack-clean-neutral-web/admin/showcaseAdminHomeScreen.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| ADMIN-01 打开后台 | 商家 / Admin | 登录后进入后台 | 显示当前商户管理入口 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |
| ADMIN-02 退出登录 | 商家 / Admin | 从后台退出并返回 | 受保护页面不可继续访问 | P0 | e2e `tests/e2e/auth-profile.spec.ts` |
| ADMIN-03 检查云端状态 | 商家 / Admin | 打开云端状态入口 | 显示当前商户的状态和续费入口 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |
| ADMIN-04 入口导航 | 商家 / Admin | 依次进入管理页后返回 | 返回正确层级且不丢失登录状态 | P1 | e2e 部分验证 `tests/e2e/auth-profile.spec.ts`，e2e `tests/e2e/catalog-acceptance-gaps.spec.ts` |

## 商品管理

相关源码 `src/features/feature-showcase-web/catalog/showcaseCatalogDomain.ts`，`src/features/feature-showcase-web/view-model/useShowcaseCatalogActions.ts`，`src/features/feature-showcase-web/view-model/useShowcaseCatalogState.ts`，`src/features/feature-showcase-web/repositories/domains/catalogRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/admin/showcaseAdminItemsScreen.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| ITEM-01 新增商品 | 商家 / AdminItems | 填写有效名称价格并保存 | 列表与顾客端显示同一商品 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| ITEM-02 必填校验 | 商家 / AdminItems | 留空名称并保存 | 提示缺失字段且不写入 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| ITEM-03 编辑商品 | 商家 / AdminItems | 修改名称价格后保存 | 详情及列表显示新值 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| ITEM-04 删除商品 | 商家 / AdminItems | 确认删除测试商品 | 后台和顾客端不再展示该商品 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| ITEM-05 取消删除 | 商家 / AdminItems | 打开删除确认后取消 | 商品保留 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| ITEM-06 翻页搜索 | 商家 / AdminItems | 搜索尚未加载的商品 | 查询完整数据且分页状态正确 | P1 | unit 部分验证 `tests/unit/catalog/showcaseCatalogDomain.test.ts`，e2e `tests/e2e/catalog-acceptance-gaps.spec.ts` |

## 分类管理

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseCatalogActions.ts`，`src/features/feature-showcase-web/repositories/domains/catalogRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/admin/showcaseAdminCategoriesScreen.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| CAT-01 新增分类 | 商家 / AdminCategories | 输入有效名称并保存 | 新分类可供商品选择 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| CAT-02 重复名称 | 商家 / AdminCategories | 添加同名分类 | 按现有规则提示或阻止重复 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| CAT-03 重命名 | 商家 / AdminCategories | 修改分类名称 | 相关商品显示新分类名称 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| CAT-04 删除使用中的分类 | 商家 / AdminCategories | 删除仍有关联商品的分类 | 提示关联影响并按现有规则处理 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| CAT-05 取消编辑 | 商家 / AdminCategories | 修改名称后取消 | 原分类保持不变 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |

## 商品详情

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseCatalogActions.ts`，`src/features/feature-showcase-web/favorites/showcaseFavoritesDomain.ts`，`src/ui-packs/ui-pack-clean-neutral-web/customer/showcaseCustomerScreens.tsx`，`src/ui-packs/ui-pack-clean-neutral-web/common/showcaseDetail.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| DETAIL-01 查看详情 | 顾客 / Detail | 从商品列表打开详情 | 名称图片价格与所选商品一致 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| DETAIL-02 收藏切换 | 顾客 / Detail | 收藏并再次取消 | 按钮状态及收藏列表同步 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| DETAIL-03 发起预约 | 顾客 / Detail | 从可预约商品打开预约 | 预约预选正确服务 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| DETAIL-04 返回列表 | 顾客 / Detail | 从详情返回来源页 | 返回来源与原筛选状态合理 | P1 | e2e `tests/e2e/showcase.spec.ts` |
| DETAIL-05 商品失效 | 顾客 / Detail | 打开已删除商品的旧入口 | 显示不可用且不能继续预约 | P1 | db 部分验证 `tests/integration/employeeBooking.test.cjs`，e2e `tests/e2e/catalog-acceptance-gaps.spec.ts` |

## 商品编辑

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseCatalogActions.ts`，`src/features/feature-showcase-web/repositories/domains/catalogRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/admin/showcaseEditDishScreen.tsx`，`src/ui-packs/ui-pack-clean-neutral-web/common/showcaseEditItem.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| EDIT-01 填写编辑表单 | 商家 / Edit | 打开现有商品并修改字段 | 初始值正确且保存后可见 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| EDIT-02 图片上传 | 商家 / Edit | 选择合法图片并保存 | 图片显示在对应商品 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| EDIT-03 上传失败 | 商家 / Edit | 模拟上传失败再重试 | 提示失败且保留可重试表单 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| EDIT-04 取消编辑 | 商家 / Edit | 修改后取消返回 | 未保存内容不生效 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| EDIT-05 保存重复点击 | 商家 / Edit | 连续点击保存 | 只产生一次有效写入 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |

## 商家详情

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseStoreProfileState.ts`，`src/features/feature-showcase-web/repositories/domains/storeProfileRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/customer/showcaseCustomerScreens.tsx`，`src/ui-packs/ui-pack-clean-neutral-web/common/showcaseStoreProfile.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| PROFILEVIEW-01 查看商户信息 | 顾客 / StoreProfileView | 打开商家详情 | 名称地址营业时间对应当前商户 | P1 | e2e `tests/e2e/showcase.spec.ts` |
| PROFILEVIEW-02 打开地图 | 顾客 / StoreProfileView | 点击有效地图入口 | 打开正确地址的地图链接 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |
| PROFILEVIEW-03 缺少可选信息 | 顾客 / StoreProfileView | 查看未填写可选信息的商户 | 无空白错误链接或多余占位 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |

## 商户资料编辑

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseStoreProfileActions.ts`，`src/features/feature-showcase-web/repositories/domains/storeProfileRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/admin/showcaseStoreProfileEditScreen.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| PROFILE-01 修改资料 | 商家 / StoreProfile | 更改名称地址营业时间后保存 | 顾客详情显示新资料 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |
| PROFILE-02 无效地图地址 | 商家 / StoreProfile | 输入无效地图地址并保存 | 提示或安全处理无效链接 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |
| PROFILE-03 取消修改 | 商家 / StoreProfile | 编辑后取消 | 已保存资料保持不变 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |
| PROFILE-04 保存失败 | 商家 / StoreProfile | 模拟网络失败后保存 | 提示失败且保留输入 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |

## 修改密码

相关源码 `src/contracts/showcasePasswordRules.ts`，`src/features/feature-showcase-web/auth/showcaseAuthSessionManager.ts`，`src/features/feature-showcase-web/view-model/useShowcaseAuthState.ts`，`src/features/feature-showcase-web/repositories/domains/accountRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/admin/showcaseChangePasswordScreen.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| PASSWORD-01 修改成功 | 商家 / ChangePassword | 输入符合要求的密码并确认 | 提示成功且新密码可用于登录 | P1 | e2e `tests/e2e/auth-profile.spec.ts` |
| PASSWORD-02 密码不一致 | 商家 / ChangePassword | 输入不同的确认密码 | 提示不一致且不提交 | P1 | e2e `tests/e2e/auth-profile.spec.ts`，e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-03 密码过短 | 商家 / ChangePassword | 输入不符合规则的密码 | 显示校验错误 | P1 | e2e `tests/e2e/auth-profile.spec.ts`，e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-04 会话过期 | 商家 / ChangePassword | 会话过期时提交修改 | 要求重新登录 | P1 | e2e `tests/e2e/session-expiry.spec.ts`，e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-05 旧密码错误 | 商家 / ChangePassword | 输入错误的当前密码后提交 | 提示旧密码错误，保留会话且不更新 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-06 验证服务异常 | 商家 / ChangePassword | 验证接口返回服务异常 | 提示稍后重试，保留输入且不更新 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-07 密码边界 | 商家 / ChangePassword | 输入七位、八位、纯空格及不一致的密码 | 仅符合规则的输入可提交并显示校验提示 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-08 密码空格 | 商家 / ChangePassword | 使用带首尾空格的新密码并重新登录 | 原样保存密码且仅原始密码可登录 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-09 新旧密码相同 | 商家 / ChangePassword | 输入与当前密码相同的新密码 | 提示错误且不能提交 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-10 保存期间导航 | 商家 / ChangePassword | 保存中尝试返回、Home 和重复提交 | 留在页面且仅发送一次更新 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-11 更新被拒绝 | 商家 / ChangePassword | 服务端拒绝更新后重试 | 保留输入并可重试 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-12 令牌刷新失败 | 商家 / ChangePassword | 更新时令牌过期且刷新失败 | 清理会话并要求重新登录 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-13 身份不一致 | 商家 / ChangePassword | 验证返回其他账户身份 | 拒绝更新且保留原会话 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-14 退出失败 | 商家 / ChangePassword | 密码更新成功后模拟退出接口失败 | 清理本机登录并可用新密码登录 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-15 离开清理 | 商家 / ChangePassword | 输入密码后返回并重新进入 | 三个密码字段均为空 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-16 离线保护 | 商家 / ChangePassword | 离线状态提交修改 | 提示联网且不发送更新 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-17 重新登录 | 商家 / ChangePassword | 修改后分别使用旧密码和新密码登录 | 旧密码失败，新密码进入所属商户 | P1 | e2e `tests/e2e/password-change.spec.ts` |
| PASSWORD-18 更新响应丢失 | 商家 / ChangePassword | 更新成功但响应丢失 | 提示重新登录确认状态并清理本机会话 | P1 | e2e `tests/e2e/password-change.spec.ts` |

## 会话列表

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseChatState.ts`，`src/features/feature-showcase-web/view-model/useShowcaseChatActions.ts`，`src/features/feature-showcase-web/chat/showcaseChatListDomain.ts`，`src/features/feature-showcase-web/chat/showcaseChatCloudRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/chat/showcaseChatListScreen.tsx`，`supabase/migrations/20261219074336_chat_sequence_and_thread_queries.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| THREADS-01 加载会话 | 商家 / MerchantChatList | 打开商家聊天列表 | 显示当前商户会话及最近消息 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，e2e 部分验证 `tests/e2e/chat-workflows.spec.ts`，e2e `tests/e2e/booking-chat-acceptance.spec.ts` |
| THREADS-02 搜索会话 | 商家 / MerchantChatList | 输入尚未加载会话的对象名称 | 找到匹配会话 | P1 | db 部分验证 `tests/integration/chatThreadQueries.test.cjs`，e2e `tests/e2e/booking-chat-acceptance.spec.ts` |
| THREADS-03 重命名会话 | 商家 / MerchantChatList | 修改会话显示名称后收到新消息 | 后续显示沿用修改后的名称 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，e2e `tests/e2e/chat-workflows.spec.ts` |
| THREADS-04 分页与返回 | 商家 / MerchantChatList | 加载下一页打开会话后返回 | 列表无重复且保留合理位置 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，e2e `tests/e2e/booking-chat-acceptance.spec.ts` |
| THREADS-05 未读状态 | 商家 / MerchantChatList | 打开有未读消息的会话 | 未读状态随读取更新 | P1 | e2e 部分验证 `tests/e2e/loading-refresh-badges.spec.ts`，e2e `tests/e2e/chat-workflows.spec.ts`，db `tests/integration/visibleChatReads.test.cjs` |

## 聊天会话

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseChatActions.ts`，`src/features/feature-showcase-web/view-model/useShowcaseChatState.ts`，`src/features/feature-showcase-web/chat/showcaseChatMessageDomain.ts`，`src/features/feature-showcase-web/chat/showcaseChatCloudRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/chat/showcaseChatThreadScreen.tsx`，`src/ui-packs/ui-pack-clean-neutral-web/chat/showcaseChatBubbles.tsx`，`supabase/migrations/20261219063956_secure_chat_delivery.sql`，`supabase/migrations/20261219060146_guest_anonymous_identity.sql`，`supabase/migrations/20261219073827_visible_chat_reads.sql`，`supabase/migrations/20261219074336_chat_sequence_and_thread_queries.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| CHAT-01 发送文字 | 顾客与商家 / Chat | 在会话输入文字并发送 | 双方看到一条内容一致的消息 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，e2e 部分验证 `tests/e2e/chat-workflows.spec.ts`，e2e `tests/e2e/dual-client-acceptance.spec.ts` |
| CHAT-02 空白消息 | 顾客与商家 / Chat | 仅输入空格并发送 | 不产生空消息 | P1 | e2e `tests/e2e/chat-workflows.spec.ts` |
| CHAT-03 发送图片 | 顾客与商家 / Chat | 选择有效图片并发送 | 双方可查看对应图片 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，db 部分验证 `tests/integration/chatImagePolicies.test.cjs`，e2e `tests/e2e/dual-media-acceptance.spec.ts` |
| CHAT-04 发送失败 | 顾客与商家 / Chat | 断网时发送再恢复网络 | 明确提示状态且重试无重复 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，e2e `tests/e2e/chat-workflows.spec.ts` |
| CHAT-05 打开搜索 | 顾客与商家 / Chat | 进入会话搜索并选择结果 | 定位到对应会话消息 | P1 | e2e `tests/e2e/chat-workflows.spec.ts` |
| CHAT-06 角色隔离 | 顾客与商家 / Chat | 切换商户或顾客后打开旧会话 | 无法读取他人私有消息 | P0 | e2e `tests/e2e/chat-supplement.spec.ts`，db 部分验证 `tests/integration/visibleChatReads.test.cjs`，integration 部分验证 `tests/integration/chatPushPolicy.test.cjs`，db `tests/integration/guestIdentity.test.cjs` |

## 聊天记录搜索

相关源码 `src/features/feature-showcase-web/chat/showcaseChatSearchDomain.ts`，`src/features/feature-showcase-web/view-model/useShowcaseChatActions.ts`，`src/ui-packs/ui-pack-clean-neutral-web/chat/showcaseChatSearchScreen.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| SEARCH-01 搜索消息 | 顾客与商家 / ChatSearchResults | 输入存在的消息内容 | 显示当前会话匹配结果 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，e2e `tests/e2e/chat-workflows.spec.ts` |
| SEARCH-02 无结果 | 顾客与商家 / ChatSearchResults | 输入不存在的关键词 | 显示空状态 | P1 | e2e `tests/e2e/chat-workflows.spec.ts` |
| SEARCH-03 查看更多 | 顾客与商家 / ChatSearchResults | 滚动加载更多匹配结果 | 无重复且按既定顺序显示 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，e2e `tests/e2e/chat-workflows.spec.ts` |
| SEARCH-04 返回搜索结果 | 顾客与商家 / ChatSearchResults | 点开结果再返回 | 保留搜索词及结果列表 | P1 | e2e `tests/e2e/chat-workflows.spec.ts` |

## 聊天媒体

相关源码 `src/features/feature-showcase-web/chat/showcaseChatImagePaths.ts`，`src/features/feature-showcase-web/view-model/useShowcaseChatActions.ts`，`src/ui-packs/ui-pack-clean-neutral-web/chat/showcaseChatMediaScreen.tsx`，`supabase/migrations/20261219072729_restrict_chat_image_writes.sql`，`supabase/migrations/20261219075019_make_chat_images_private.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| MEDIA-01 查看图片 | 顾客与商家 / ChatMedia | 打开聊天图片 | 显示对应图片并可返回会话 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，e2e `tests/e2e/chat-media-acceptance.spec.ts` |
| MEDIA-02 图片失效 | 顾客与商家 / ChatMedia | 打开不可访问图片 | 显示失败状态且可退出 | P1 | unit 部分验证 `tests/unit/chat/showcaseChatDomains.test.ts`，e2e `tests/e2e/chat-media-acceptance.spec.ts` |
| MEDIA-03 跨会话访问 | 顾客与商家 / ChatMedia | 尝试访问其他商户图片 | 拒绝访问 | P1 | e2e `tests/e2e/chat-media-acceptance.spec.ts`，db `tests/integration/chatImagePolicies.test.cjs` |

## 收藏

相关源码 `src/features/feature-showcase-web/favorites/showcaseFavoritesDomain.ts`，`src/features/feature-showcase-web/view-model/useShowcaseCatalogActions.ts`，`src/ui-packs/ui-pack-clean-neutral-web/customer/showcaseCustomerScreens.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| FAV-01 查看收藏 | 顾客 / Favorites | 收藏两个商品后打开收藏页 | 显示已收藏商品 | P1 | e2e `tests/e2e/showcase.spec.ts` |
| FAV-02 取消收藏 | 顾客 / Favorites | 从收藏页取消一个商品 | 列表与详情收藏状态一致 | P1 | e2e `tests/e2e/showcase.spec.ts` |
| FAV-03 空收藏 | 顾客 / Favorites | 取消全部收藏 | 显示空状态 | P1 | unit 部分验证 `tests/unit/favorites/showcaseFavoritesDomain.test.ts`，e2e `tests/e2e/catalog-acceptance-gaps.spec.ts` |
| FAV-04 商品已删除 | 顾客 / Favorites | 打开包含已删除商品的收藏列表 | 不展示可操作的失效商品 | P1 | unit 部分验证 `tests/unit/favorites/showcaseFavoritesDomain.test.ts`，e2e `tests/e2e/catalog-acceptance-gaps.spec.ts` |
| FAV-05 切换商户 | 顾客 / Favorites | 访问另一商户的收藏页 | 不混入前一商户商品 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |

## 预约提交

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseBookingAvailability.ts`，`src/features/feature-showcase-web/booking/showcaseBookingDomain.ts`，`src/features/feature-showcase-web/view-model/useShowcaseBookingActions.ts`，`src/features/feature-showcase-web/view-model/useShowcaseBookingDeposit.ts`，`src/features/feature-showcase-web/repositories/domains/bookingRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseBookingSubmitScreen.tsx`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseRescheduleDialog.tsx`，`supabase/migrations/20261218034319_employee_booking_assignment.sql`，`supabase/migrations/20261218034327_employee_services_and_legacy_reschedule.sql`，`supabase/migrations/20261218_booking_reschedule.sql`，`supabase/migrations/20261224145322_automatic_guest_employee_assignment.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| APPT-01 正常预约 | 顾客 / Appointments | 选服务日期时间并提交 | 生成一条预约并显示结果 | P1 | e2e `tests/e2e/booking-workflows.spec.ts` |
| APPT-02 必填缺失 | 顾客 / Appointments | 不选时间直接提交 | 提示补全且不创建预约 | P1 | e2e `tests/e2e/booking-workflows.spec.ts` |
| APPT-03 员工自动分配 | 顾客 / Appointments | 选择服务和可用日期时间并提交预约 | 按服务资格和排班自动分配员工，无可用员工的时段不可选 | P1 | e2e `tests/e2e/booking-automatic-employee.spec.ts`，e2e `tests/e2e/booking-supplement.spec.ts`，unit 部分验证 `tests/unit/employees/showcaseEmployeeScheduleDomain.test.ts`，integration `tests/integration/employeeBooking.test.cjs`，db 部分验证 `tests/integration/employeeBooking.test.cjs` |
| APPT-04 不可用时段 | 顾客 / Appointments | 选择已占用或休息时段 | 无法成功预约该时段 | P1 | unit 部分验证 `tests/unit/booking/showcaseBookingCalendarDomain.test.ts`，e2e `tests/e2e/booking-workflows.spec.ts` |
| APPT-05 重复提交 | 顾客 / Appointments | 连续点击预约提交 | 只创建一条预约 | P0 | e2e `tests/e2e/booking-workflows.spec.ts` |
| APPT-06 订金支付 | 顾客 / Appointments | 在要求订金的服务完成测试支付 | 支付状态与预约状态一致 | P0 | e2e `tests/e2e/payment-return-supplement.spec.ts`，db `tests/integration/bookingDepositCheckout.test.cjs` |
| APPT-07 支付取消 | 顾客 / Appointments | 中断测试支付返回预约页 | 不把未支付订单标为已支付 | P0 | e2e `tests/e2e/payment-return-supplement.spec.ts`，db `tests/integration/bookingDepositCheckout.test.cjs` |

## 顾客预约管理

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseBookingActions.ts`，`src/features/feature-showcase-web/view-model/useShowcaseBookingState.ts`，`src/features/feature-showcase-web/repositories/domains/bookingRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseCustomerBookingsScreen.tsx`，`supabase/migrations/20261218_booking_reschedule.sql`，`supabase/migrations/20261218074134_booking_deposit_refunds.sql`，`supabase/migrations/20261217162235_booking_reminders.sql`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseBookingDetailsPage.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| MYBOOK-01 查看预约 | 顾客 / CustomerBookings | 打开本人预约列表 | 只显示本人预约 | P1 | unit 部分验证 `tests/unit/repositories/showcaseBookingRepository.test.ts`，e2e `tests/e2e/dual-client-acceptance.spec.ts` |
| MYBOOK-02 取消预约 | 顾客 / CustomerBookings | 在允许时间内取消预约 | 状态更新且商家可见 | P0 | db 部分验证 `tests/integration/bookingDepositRefunds.test.cjs`，unit 部分验证 `tests/unit/booking/showcaseBookingDomain.test.ts`，e2e `tests/e2e/dual-client-acceptance.spec.ts` |
| MYBOOK-03 服务开始后取消 | 顾客 / CustomerBookings | 在服务开始前后尝试取消，或在确认期间跨过开始时间 | 开始后禁止顾客取消，退款截止单独决定退款资格 | P1 | db `tests/integration/confirmedBusinessRules.test.cjs`，e2e `tests/e2e/customer-cancellation-boundary.spec.ts` |
| MYBOOK-04 商家改期后查看 | 顾客 / CustomerBookings | 商家改期后顾客打开预约详情 | 顾客不能自行改期，显示新时间及更新后的退款截止时间 | P1 | db `tests/integration/merchantReschedulePushPolicy.test.cjs`，unit 部分验证 `tests/unit/repositories/showcaseBookingRepository.test.ts`，e2e `tests/e2e/booking-reschedule-policy.spec.ts`，e2e `tests/e2e/dual-client-acceptance.spec.ts` |
| MYBOOK-05 退款状态 | 顾客 / CustomerBookings | 取消已付订金的测试预约 | 退款状态和实际结果一致 | P0 | e2e `tests/e2e/refund-acceptance.spec.ts`，integration 部分验证 `tests/integration/bookingDepositRefunds.test.cjs`，db 部分验证 `tests/integration/bookingDepositRefunds.test.cjs` |
| MYBOOK-06 查看预约详情 | 顾客 / CustomerBookingDetails | 从预约列表打开一条预约 | 详情页显示预约信息，且列表筛选不出现在详情页 | P1 | e2e `tests/e2e/booking-details-page.spec.ts` |

## 活动公告

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseAnnouncementState.ts`，`src/features/feature-showcase-web/view-model/useShowcaseAnnouncementActions.ts`，`src/features/feature-showcase-web/push/announcementNotificationPreference.ts`，`src/features/feature-showcase-web/repositories/domains/announcementRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/announcement/showcaseAnnouncementsScreen.tsx`，`src/ui-packs/ui-pack-clean-neutral-web/common/showcaseAnnouncement.tsx`，`supabase/migrations/20261219084857_announcement_push_delivery.sql`，`supabase/migrations/20261219091151_announcement_push_scope_guard.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| NEWS-01 查看公告 | 顾客 / Announcements | 打开活动公告列表 | 显示当前商户已发布公告 | P1 | e2e `tests/e2e/showcase.spec.ts`，e2e `tests/e2e/announcement-cross-session.spec.ts`，e2e `tests/e2e/announcement-resilience.spec.ts` |
| NEWS-02 打开公告 | 顾客 / Announcements | 点击公告后返回 | 显示对应内容且已读状态正确 | P1 | e2e 部分验证 `tests/e2e/showcase.spec.ts`，e2e `tests/e2e/announcement-workflows.spec.ts` |
| NEWS-03 分页公告 | 顾客 / Announcements | 加载更多公告 | 无重复并保持顺序 | P1 | unit 部分验证 `tests/unit/repositories/showcaseAnnouncementRepository.test.ts`，e2e `tests/e2e/announcement-workflows.spec.ts`，e2e 部分验证 `tests/e2e/announcement-resilience.spec.ts` |
| NEWS-04 推送进入 | 顾客 / Announcements | 从测试通知打开公告 | 定位正确商户和公告 | P1 | integration 部分验证 `tests/integration/announcementNavigation.test.cjs`，e2e `tests/e2e/announcement-workflows.spec.ts`，e2e 部分验证 `tests/e2e/announcement-resilience.spec.ts` |
| NEWS-05 公告已删除 | 顾客 / Announcements | 打开旧通知中的已删除公告 | 显示不可用并能返回 | P1 | unit 部分验证 `tests/unit/repositories/showcaseAnnouncementRepository.test.ts`，e2e `tests/e2e/announcement-workflows.spec.ts`，e2e 部分验证 `tests/e2e/announcement-resilience.spec.ts` |

## 员工管理

相关源码 `src/features/feature-showcase-web/employees/showcaseEmployeeScheduleDomain.ts`，`src/features/feature-showcase-web/employees/showcaseEmployeeServiceDomain.ts`，`src/ui-packs/ui-pack-clean-neutral-web/employees/showcaseEmployeeManager.tsx`，`supabase/migrations/20261218034301_merchant_employee_schedules.sql`，`supabase/migrations/20261218034327_employee_services_and_legacy_reschedule.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| EMP-01 添加员工 | 商家 / AdminEmployeeManager | 填写姓名和可提供服务后保存 | 列表显示员工与正确服务 | P1 | db 部分验证 `tests/integration/employeeSchedules.test.cjs`，e2e `tests/e2e/employee-workflows.spec.ts` |
| EMP-02 编辑服务 | 商家 / AdminEmployeeManager | 调整员工服务后保存 | 预约可选员工随之更新 | P1 | e2e `tests/e2e/booking-supplement.spec.ts`，db `tests/integration/employeeBooking.test.cjs` |
| EMP-03 停用员工 | 商家 / AdminEmployeeManager | 停用有排班的员工 | 新预约不可选择该员工 | P1 | db `tests/integration/employeeBooking.test.cjs`，e2e `tests/e2e/employee-workflows.spec.ts` |
| EMP-04 设置排班 | 商家 / AdminEmployeeManager | 配置工作时间与休息日 | 可预约时间符合排班 | P1 | e2e `tests/e2e/booking-supplement.spec.ts`，unit 部分验证 `tests/unit/employees/showcaseEmployeeScheduleDomain.test.ts`，integration 部分验证 `tests/integration/employeeSchedules.test.cjs`，db `tests/integration/employeeBooking.test.cjs`，unit 部分验证 `tests/unit/booking/showcaseBookingCalendarDomain.test.ts` |
| EMP-05 冲突校验 | 商家 / AdminEmployeeManager | 输入重叠或无效工作时间 | 提示错误且不保存无效排班 | P1 | unit 部分验证 `tests/unit/employees/showcaseEmployeeScheduleDomain.test.ts`，db 部分验证 `tests/integration/employeeSchedules.test.cjs`，e2e `tests/e2e/employee-workflows.spec.ts` |
| EMP-06 保存失败重试 | 商家 / AdminEmployeeManager | 模拟保存失败后重试 | 保留输入并避免重复员工 | P1 | e2e `tests/e2e/employee-workflows.spec.ts` |

## 商家预约管理

相关源码 `src/features/feature-showcase-web/booking/showcaseBookingCalendarDomain.ts`，`src/features/feature-showcase-web/view-model/useShowcaseBookingActions.ts`，`src/features/feature-showcase-web/repositories/domains/bookingRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseAdminBookingsScreen.tsx`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseBookingCalendar.tsx`，`supabase/migrations/20261218034319_employee_booking_assignment.sql`，`supabase/migrations/20261218050446_merchant_booking_calendar_index.sql`，`supabase/migrations/20261218_booking_reschedule.sql`，`supabase/migrations/20261217162235_booking_reminders.sql`，`src/features/feature-showcase-web/view-model/useShowcaseBookingState.ts`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseRescheduleDialog.tsx`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| BOOKADMIN-01 日周切换 | 商家 / AdminAppointmentManager | 切换日历日视图和周视图 | 显示对应日期预约 | P1 | unit 部分验证 `tests/unit/booking/showcaseBookingCalendarDomain.test.ts`，unit 部分验证 `tests/unit/booking/showcaseBookingCalendarDomain.test.ts`，e2e `tests/e2e/dual-client-acceptance.spec.ts` |
| BOOKADMIN-02 横向滑动 | 商家 / AdminAppointmentManager | 在日历中横向拖动并纵向滚动页面 | 切换日期且页面滚动不冲突 | P1 | e2e `tests/e2e/booking-calendar.spec.ts` |
| BOOKADMIN-03 分配员工 | 商家 / AdminAppointmentManager | 打开预约并选择可提供服务的员工 | 仅允许合适员工且保存后显示一致 | P1 | e2e `tests/e2e/booking-employee-status-save.spec.ts`，unit 部分验证 `tests/unit/employees/showcaseEmployeeScheduleDomain.test.ts`，integration `tests/integration/employeeBooking.test.cjs`，db 部分验证 `tests/integration/employeeBooking.test.cjs` |
| BOOKADMIN-04 取消预约 | 商家 / AdminAppointmentManager | 取消测试预约 | 状态同步到顾客端并按规则处理订金 | P0 | db 部分验证 `tests/integration/bookingDepositRefunds.test.cjs`，e2e `tests/e2e/admin-booking-acceptance.spec.ts` |
| BOOKADMIN-05 查看详情 | 商家 / AdminAppointmentManager | 打开预约后关闭详情 | 返回原日期与视图 | P1 | e2e `tests/e2e/booking-calendar.spec.ts` |
| BOOKADMIN-06 分页筛选 | 商家 / AdminAppointmentManager | 筛选未加载日期的预约 | 显示该时间范围全部匹配记录 | P1 | unit 部分验证 `tests/unit/booking/showcaseBookingCalendarDomain.test.ts`，unit 部分验证 `tests/unit/booking/showcaseBookingCalendarDomain.test.ts`，e2e `tests/e2e/admin-booking-acceptance.spec.ts` |
| BOOKADMIN-07 详情页直接改期 | 商家 / AdminBookingDetails | 打开预约详情并选择新的日期和时间 | 详情页直接显示可选日期与时间，当前预约日期和时间默认选中 | P1 | e2e `tests/e2e/booking-details-page.spec.ts` |

## 预约设置

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseBookingActions.ts`，`src/features/feature-showcase-web/view-model/useShowcaseBookingState.ts`，`src/features/feature-showcase-web/repositories/domains/bookingRepository.ts`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseAdminBookingSettingsScreen.tsx`，`supabase/migrations/20261218034301_merchant_employee_schedules.sql`，`supabase/migrations/20261218_booking_reschedule.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| BOOKSET-01 修改营业预约规则 | 商家 / AdminBookingSettings | 修改允许预约时间后保存 | 顾客可选时段按新规则变化 | P1 | unit 部分验证 `tests/unit/booking/showcaseBookingDomain.test.ts`，e2e `tests/e2e/booking-chat-acceptance.spec.ts`，db `tests/integration/employeeBooking.test.cjs` |
| BOOKSET-02 无效时间 | 商家 / AdminBookingSettings | 设置结束早于开始 | 提示错误且不保存 | P1 | unit 部分验证 `tests/unit/booking/showcaseBookingDomain.test.ts`，e2e `tests/e2e/booking-chat-acceptance.spec.ts` |
| BOOKSET-03 预约开关 | 商家 / AdminBookingSettings | 关闭后从顾客端尝试预约 | 不允许创建新预约 | P1 | unit 部分验证 `tests/unit/booking/showcaseBookingDomain.test.ts`，e2e `tests/e2e/booking-workflows.spec.ts` |
| BOOKSET-04 取消规则 | 商家 / AdminBookingSettings | 修改取消期限后测试取消 | 按保存的期限判断 | P1 | db 部分验证 `tests/integration/bookingDepositRefunds.test.cjs`，e2e `tests/e2e/boundary-acceptance.spec.ts`，db `tests/integration/bookingDepositFoundation.test.cjs` |

## 收款设置

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseBookingDeposit.ts`，`supabase/functions/booking_payments/index.ts`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseAdminPaymentSettingsScreen.tsx`，`src/ui-packs/ui-pack-clean-neutral-web/booking/showcaseBookingDepositSettings.tsx`，`supabase/migrations/20261218071338_booking_deposits_connect.sql`，`supabase/migrations/20261218072931_booking_deposit_checkout.sql`，`supabase/migrations/20261218074134_booking_deposit_refunds.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| PAY-01 查看收款状态 | 商家 / AdminPaymentSettings | 打开收款设置 | 显示当前商户连接状态 | P0 | e2e `tests/e2e/payment-supplement.spec.ts`，integration `tests/integration/bookingDepositDirectCharges.test.cjs` |
| PAY-02 启用订金 | 商家 / AdminPaymentSettings | 在已连接测试收款账户启用订金 | 有效服务按设置要求支付 | P1 | e2e `tests/e2e/payment-supplement.spec.ts`，db `tests/integration/bookingDepositCheckout.test.cjs` |
| PAY-03 未连接账户 | 商家 / AdminPaymentSettings | 未完成连接时启用订金 | 提示先完成收款设置 | P1 | e2e `tests/e2e/payment-supplement.spec.ts`，integration `tests/integration/bookingDepositDirectCharges.test.cjs` |
| PAY-04 支付回调重复 | 商家 / AdminPaymentSettings | 重放相同测试事件 | 不重复记录付款或退款 | P0 | integration 部分验证 `tests/integration/bookingDepositWebhook.test.cjs`，integration `tests/integration/bookingDepositWebhookReplay.test.cjs`，integration `tests/integration/unpaidBookingRecovery.test.cjs`，db `tests/integration/bookingDepositCheckout.test.cjs`，db `tests/integration/bookingDepositRefunds.test.cjs` |

## 云端续费

相关源码 `src/features/feature-showcase-web/view-model/useCloudRenewal.ts`，`src/features/feature-showcase-web/cloudRenewalDomain.ts`，`src/features/feature-showcase-web/cloudRenewalApi.ts`，`src/ui-packs/ui-pack-clean-neutral-web/admin/showcaseCloudRenewalScreen.tsx`，`supabase/migrations/20261218113054_cloud_renewal_idempotency.sql`，`supabase/migrations/20261219045050_free_cloud_lifecycle.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| CLOUD-01 打开续费 | 商家 / AdminCloudRenewal | 从后台云端状态进入续费 | 显示所属商户和可选续费内容 | P1 | e2e 部分验证 `tests/e2e/auth-profile.spec.ts`，e2e `tests/e2e/cloud-renewal.spec.ts` |
| CLOUD-02 选择期限 | 商家 / AdminCloudRenewal | 切换续费期限 | 显示对应金额与到期时间 | P1 | unit 部分验证 `tests/integration/cloudRenewalDomain.test.cjs`，e2e `tests/e2e/cloud-renewal.spec.ts` |
| CLOUD-03 付款取消 | 商家 / AdminCloudRenewal | 在测试支付页取消返回 | 不延长服务期且允许重试 | P1 | e2e `tests/e2e/boundary-acceptance.spec.ts`，e2e 部分验证 `tests/e2e/cloud-renewal.spec.ts` |
| CLOUD-04 付款完成 | 商家 / AdminCloudRenewal | 完成测试付款并刷新 | 服务期按规则更新一次 | P1 | e2e `tests/e2e/payment-supplement.spec.ts`，db `tests/integration/cloudRenewal.test.cjs` |
| CLOUD-05 服务到期 | 商家 / AdminCloudRenewal | 使用到期测试商户进入后台 | 写入权限与状态提示符合规则 | P1 | db 部分验证 `tests/integration/freeCloudLifecycle.test.cjs`，e2e `tests/e2e/boundary-acceptance.spec.ts` |

## 活动发布

相关源码 `src/features/feature-showcase-web/view-model/useShowcaseAnnouncementActions.ts`，`src/features/feature-showcase-web/repositories/domains/announcementRepository.ts`，`supabase/functions/announcement_push_worker/`，`src/ui-packs/ui-pack-clean-neutral-web/announcement/showcaseAnnouncementEditScreen.tsx`，`supabase/migrations/20261219084857_announcement_push_delivery.sql`，`supabase/migrations/20261219091151_announcement_push_scope_guard.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| EDITNEWS-01 发布活动 | 商家 / AdminAnnouncementEdit | 上传封面，可选填写正文后发布 | 顾客可看到该商户活动 | P0 | e2e `tests/e2e/announcement-workflows.spec.ts`，e2e `tests/e2e/announcement-cross-session.spec.ts` |
| EDITNEWS-02 封面必填校验 | 商家 / AdminAnnouncementEdit | 未选择封面时尝试发布 | 发布按钮不可用且不发布 | P1 | e2e `tests/e2e/announcement-workflows.spec.ts`，e2e 部分验证 `tests/e2e/announcement-cross-session.spec.ts` |
| EDITNEWS-03 编辑草稿 | 商家 / AdminAnnouncementEdit | 修改草稿后保存，尝试覆盖已发布公告 | 草稿保存成功，已发布公告不可编辑 | P1 | e2e 部分验证 `tests/e2e/announcement-workflows.spec.ts`，e2e 部分验证 `tests/e2e/boundary-acceptance.spec.ts`，e2e `tests/e2e/announcement-cross-session.spec.ts`，db `tests/integration/announcementWriteConflicts.test.cjs` |
| EDITNEWS-04 发送通知 | 商家 / AdminAnnouncementEdit | 发布测试公告并核对隔离投递与重试 | 仅同商户同环境的订阅收到通知；重复发布不重复入队 | P1 | db `tests/integration/announcementPush.test.cjs`，integration `tests/integration/announcementWorker.test.cjs`，integration `tests/integration/announcementDeliveryIntegration.test.cjs`，e2e `tests/e2e/announcement-workflows.spec.ts` |
| EDITNEWS-05 重复发布 | 商家 / AdminAnnouncementEdit | 连续点击发布或重试 | 不重复创建活动或发送通知 | P0 | db `tests/integration/announcementPush.test.cjs`，e2e `tests/e2e/announcement-cross-session.spec.ts`，db `tests/integration/announcementWriteConflicts.test.cjs` |
| EDITNEWS-06 删除草稿 | 商家 / AdminAnnouncementEdit | 选择并删除草稿后查看公告列表 | 仅删除所选草稿，已发布公告保留 | P1 | unit 部分验证 `tests/unit/repositories/showcaseAnnouncementRepository.test.ts`，e2e `tests/e2e/announcement-workflows.spec.ts`，e2e 部分验证 `tests/e2e/announcement-cross-session.spec.ts`，db `tests/integration/announcementWriteConflicts.test.cjs` |

## 安装与离线

相关源码 `src/pwa/`，`public/sw.js`，`src/features/feature-showcase-web/push/showcasePushRegistrationService.ts`，`src/features/feature-showcase-web/push/showcasePushRouter.ts`，`supabase/migrations/20261219084857_announcement_push_delivery.sql`，`supabase/migrations/20261219091151_announcement_push_scope_guard.sql`，`supabase/migrations/20261219063956_secure_chat_delivery.sql`，`supabase/functions/send_push/index.ts`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| PWA-01 安装应用 | 顾客 / Home | 在支持的浏览器安装 PWA | 图标名称与启动入口正确 | P1 | e2e `tests/e2e/pwa-navigation.spec.ts` |
| PWA-02 离线打开 | 顾客 / Home | 首次加载后断网重新打开 | 显示可用离线界面并提示网络限制 | P1 | integration 部分验证 `tests/integration/serviceWorkerAcceptance.test.cjs`，e2e `tests/e2e/service-worker-lifecycle.spec.ts` |
| PWA-03 版本更新 | 顾客 / Home | 部署新版本后打开旧客户端 | 更新提示与刷新行为符合现有策略 | P1 | integration `tests/integration/serviceWorkerAcceptance.test.cjs`，e2e `tests/e2e/service-worker-lifecycle.spec.ts` |

## 推送与权限

相关源码 `src/pwa/`，`public/sw.js`，`src/features/feature-showcase-web/push/showcasePushRegistrationService.ts`，`src/features/feature-showcase-web/push/showcasePushRouter.ts`，`supabase/migrations/20261219084857_announcement_push_delivery.sql`，`supabase/migrations/20261219091151_announcement_push_scope_guard.sql`，`supabase/migrations/20261219063956_secure_chat_delivery.sql`，`supabase/functions/send_push/index.ts`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| PWA-04 拒绝推送权限 | 商家 / Home | 拒绝通知权限后进入设置 | 显示权限状态且不反复强制弹窗 | P1 | e2e `tests/e2e/pwa-navigation.spec.ts` |
| PWA-05 退出后推送 | 商家 / Home | 退出商家账号后发送测试事件 | 不向已退出商家身份展示私密通知 | P1 | unit 部分验证 `tests/unit/repositories/showcasePushDeviceRepository.test.ts`，e2e 部分验证 `tests/e2e/service-worker-lifecycle.spec.ts`，e2e `tests/e2e/auth-profile.spec.ts` |
| PWA-06 通知跳转 | 顾客 / Home | 点击测试通知并验证窗口确认、回退与访问权限 | 打开正确页面，拒绝跨站目标和未授权的私密内容 | P1 | integration `tests/integration/serviceWorkerAcceptance.test.cjs`，e2e `tests/e2e/service-worker-lifecycle.spec.ts`，e2e `tests/e2e/boundary-acceptance.spec.ts` |

## 导航与设备

相关源码 `src/core/runtime/`，`src/pwa/`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| NAV-01 系统返回 | 顾客与商家 / Home | 在多层页面使用浏览器返回和手势返回 | 返回来源页且无循环 | P1 | e2e `tests/e2e/catalog-workflows.spec.ts` |
| NAV-02 桌面与手机 | 顾客与商家 / Home | 在窄屏和宽屏操作主要入口 | 内容可读且关键按钮可操作 | P1 | e2e `tests/e2e/pwa-navigation.spec.ts` |
| NAV-03 键盘操作 | 顾客与商家 / Home | 使用键盘聚焦并操作表单与弹窗 | 焦点可见且表单可提交或退出 | P1 | e2e 部分验证 `tests/e2e/catalog-workflows.spec.ts`，e2e `tests/e2e/catalog-acceptance-gaps.spec.ts` |

## 同步与隔离

相关源码 `src/features/feature-showcase-web/sync/showcaseSyncDomain.ts`，`src/features/feature-showcase-web/view-model/useShowcaseSyncState.ts`，`src/features/feature-showcase-web/view-model/useShowcaseBootstrapModule.ts`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| SYNC-01 离线修改 | 商家 / Admin | 断网修改后恢复并触发同步 | 状态可见且数据按规则同步 | P0 | unit 部分验证 `tests/unit/sync/showcaseSyncDomain.test.ts`，e2e `tests/e2e/dual-client-acceptance.spec.ts` |
| SYNC-02 多端修改 | 商家 / Admin | 两台测试设备修改同一商户内容 | 刷新后按现有冲突规则显示结果 | P0 | unit 部分验证 `tests/unit/sync/showcaseSyncDomain.test.ts`，e2e `tests/e2e/dual-client-acceptance.spec.ts` |
| SYNC-03 跨商户写入 | 商家 / Admin | 使用商户 A 会话请求写入商户 B | 服务端拒绝且 B 数据不变 | P0 | integration `tests/integration/guestIdentity.test.cjs`，integration `tests/integration/merchantTenantIsolation.test.cjs` |

## 隐私与访问

相关源码 `src/app/privacy/`，`src/features/feature-showcase-web/auth/showcaseGuestIdentity.ts`，`supabase/migrations/20261219060146_guest_anonymous_identity.sql`，`supabase/migrations/20261219060427_protect_store_maintenance_tables.sql`

| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |
| --- | --- | --- | --- | --- | --- |
| PRIV-01 隐私入口 | 顾客 / StoreProfileView | 打开隐私政策并返回 | 政策内容可读且返回正确页面 | P0 | e2e `tests/e2e/pwa-navigation.spec.ts` |
| PRIV-02 访客身份隔离 | 顾客 / Home | 使用两个独立浏览器访问同一商户 | 各自私有预约与聊天不互相泄露 | P0 | e2e `tests/e2e/navigation-supplement.spec.ts`，db `tests/integration/guestIdentity.test.cjs` |

