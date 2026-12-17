# NDJC PWA R7 全项目收口修改计划书

## 基线与执行方式

- 代码事实源 [GitHub main 基线提交](https://github.com/why459097630/ndjc-pwa/commit/3110041fe2085c8ae8830a849cfc96306fbb5ce3)，审查时确认 193 个文件的 Git blob 哈希一致。已阅读仓库内 R6 死代码清理版计划书。下列路径均相对仓库根目录。
- 本计划是三轮修改说明，尚未改动仓库。每轮先重新读取最新 main，记录提交 SHA，核对目标文件和调用方。若 main 有变化，按实际代码重新定位，不能照抄旧 BEFORE。每轮单独生成完整 PATCH，用户应用并同步 main 后再执行下一轮。
- 每轮先在临时副本应用补丁，检查 BEFORE 在目标文件中唯一匹配、内容完整、文件存在或新建目标不存在。保留原缩进、空行及换行风格。使用用户现有 REPLACE / CREATE_FILE / MOVE_FILE / DELETE_FILE 格式；仅在对应轮明确需要时使用。不要输出未经验证的代码。
- 基线验证已通过 typecheck、validate、75 项领域测试、42 项仓库测试及生产构建。额外 noUnusedLocals/noUnusedParameters 发现 6 个未使用参数。静态图发现类型依赖环，未发现静态运行时环。动态入口、兼容导出与公开资源需要单独核查。

## 共同验收

1. 在应用后的临时副本按锁文件安装依赖，依项目环境执行 npm ci；无法安装时记录原因，不能声称通过。
2. 依次运行 npm run typecheck、npm run validate、npm run test:catalog、npm run test:repository、npm run build。两组测试都会写 .cache，避免并发执行。另运行 npx tsc --noEmit --noUnusedLocals --noUnusedParameters --incremental false；未处理的历史诊断须逐条列出。
3. 对改动文件检查 import、export、tsconfig 路径、动态 import、require、配置字符串、测试、脚本及资源引用。重新计算静态运行时与类型依赖图。运行时不得新增环，R7.2 要验证指定类型环已断开。
4. 每轮记录提交 SHA、变更清单、删除依据、测试结果和未验证项。构建成功不能替代真实设备上的推送、安装、登录和视觉回归。页面回归覆盖商家登录/退出、商品筛选收藏、预约提交/取消、聊天发送/媒体/搜索、公告和通知授权，真实服务不可用时明确标记未验证。
5. 不修改线上数据库、推送注册、密钥、支付、权限规则或 Git 远端。失败时保留原行为，撤回临时副本内该项变更并重新验证；禁止跳过类型检查或吞掉错误来通过测试。

## R7.1 无用代码收口

### 文件和修改清单

| 文件 | 处理 |
|---|---|
| src/core/assembly/loader.ts | 删除无引用的 loadAssemblyFromInline；保留 loadAssemblyFromPublic、mergeAssemblyRuntimeValues、normalizeAssembly。 |
| src/core/runtime/moduleRegistry.ts | 删除无引用的 resolveTabRoutesFromModules；保留 MODULE_REGISTRY、resolveEntryRouteFromModules 和注册机制。 |
| src/features/feature-showcase-web/chat/showcaseChatDomain.ts | 清理下列无引用旧函数，保留实际使用的解析、发送计划和展示转换。 |
| src/features/feature-showcase-web/chat/showcaseChatListDomain.ts | 删除 mergeMerchantThreads、buildMerchantThreadReadOperationResult，保留 mergeMerchantThreadSummariesByConversationId、当前读状态更新和排序。 |
| src/features/feature-showcase-web/chat/showcaseChatModels.ts | 删除无引用 createShowcaseChatThreadSummaryUi、createDefaultShowcaseChatUiStateDomain、hasShowcaseChatConversation；核查并删除仅声明的 ShowcaseChatIdentity、ShowcaseChatConversation。 |
| src/features/feature-showcase-web/chat/showcaseChatLocalDb.ts | 删除无引用 createShowcaseChatLocalDb；保留 getShowcaseChatLocalDb 和其唯一实例、版本与迁移。 |
| src/features/feature-showcase-web/showcaseModels.ts | 删除仅声明的 loadAppointmentsEnabledFromStorage、saveAppointmentsEnabledToStorage；核查删除仅声明的 ShowcaseSortMode。保留仍用于旧数据读取的代码与存储键。 |
| src/features/feature-showcase-web/view-model/showcaseViewModelUtils.ts | 删除 readFavoriteIds、persistFavoritesToStorage 等无调用包装；核查清理仅由这些函数使用的 import、常量和类型。 |
| src/features/feature-showcase-web/repositories/showcaseRepositoryCommon.ts | 删除无引用 ensureLeadingSlash、appendQuery、buildRawArrayBody。 |
| src/features/feature-showcase-web/showcaseMerchantAuthPreferences.ts | 删除无引用 clearLastMerchantLoginName、isMerchantSessionLoggedIn；不更改实际退出清理链路。 |
| src/ui-packs/ui-pack-clean-neutral-web/common/showcaseChat.tsx | apkChatMessageRowStyle、apkChatMessageStackStyle 的 failed 参数未读取。保留可选位置参数和调用契约，内部可改为 _failed。 |
| src/ui-packs/ui-pack-clean-neutral-web/common/showcasePwaBanners.tsx | NdjcNotificationOptInPanel 的 registered、messageCode、debugMessage 未在函数体读取。只去掉解构，保留 props 类型及上游传参。 |
| src/ui-packs/ui-pack-clean-neutral-web/showcaseChatBubbles.tsx | ChatMessageBubble 的 selectionMode 未读取。只去掉解构，保留 props 类型和上游传参。 |

### 聊天旧函数允许清理清单

在 showcaseChatDomain.ts 中，本次基线全仓代码、测试及配置检索未发现以下名称在声明以外的引用。逐项重新核对后删除完整声明，连同仅被其使用且没有其他引用的私有辅助项一并清理。

- buildAppointmentSharePayloadForClipboard、applyDraftTextChange、setPendingProductShare、clearPendingProductShare、clearPendingAppointmentShare、addDraftImages、removeDraftImage、setPendingCameraUri。
- buildOutgoingMessagesForSend、applySendResult、applySendFailure、togglePinnedUi、hideFindKeepState、clearFlash、deleteOneMessageFromState、markRetrySending、markRetryResult。
- uiToEntity、applyLocalSnapshot、applyServerMessages、replaceLocalWithServer、ensureClientIdFromStorage。

如最新 main 新增引用、存在重导出或动态访问，保留该项并说明原因。尤其 fallbackFindQuotedMessageId 等虽未发现实际调用，却经 showcaseCommonComponents.tsx 重导出，本轮保留。无引用结论限于当前仓库，若存在仓库外明确兼容承诺则保留兼容导出。

### 调用链、状态与合同

- Core 装配由 app 页面调用 loadAssemblyFromPublic，再进入注册表和 Host。删除的 inline 入口未参与此链，JSON 解析、默认路由不变。
- 聊天入口由 useShowcaseViewModel 连接 useShowcaseChatActions、useShowcaseChatState、ShowcaseChatRepository；消息持久化由本地 DB/云端仓库负责。仅移除无调用的旧状态变换，不改发送、重试、去重、请求序号、会话可见性及轮询。
- 收藏仍由现有收藏状态和存储入口管理。旧包装删除前核查是否有函数作为参数传递或重导出。保留实际传入 Actions 的函数。
- UI 参数只清理函数内未使用的绑定。保留组件类型的可选性、位置参数、JSX 传参、样式和文案。状态由现有调用方传入，不新增状态。

### 数据与 API 合同

- 保留活跃函数的参数、返回值、导出名称和持久化格式。被删函数只限本轮白名单且确认无重导出；测试代码、脚本和动态字符串也算调用方。
- UI 组件仍接受原 props，apkChatMessageRowStyle / apkChatMessageStackStyle 仍接受原位置参数。未使用的绑定不能被替换成新的默认行为。

### 失败语义与测试

- 遇到间接引用或动态协议不确定时保留，禁止以空实现替代。存储键、历史消息格式、登录清除语义不变。
- 优先运行 tests/unit/chat/showcaseChatDomains.test.ts、tests/unit/favorites/showcaseFavoritesDomain.test.ts、tests/unit/booking/showcaseBookingDomain.test.ts、tests/unit/repositories/showcaseRepositoryRequests.test.ts 及共同验收命令。
- 验收要求已删除名称无代码引用，保留导出仍能编译，6 处未用参数诊断消失。清理引起的无用 import 必须同步清理。

### 禁止修改

不移动目录，不改变 API、数据库结构、认证或同步流程，不删除 showcaseCloudRepository.ts、showcaseUiContract.ts、各 Screen 兼容入口及公开资源。禁止依据文件名批量删除。

## R7.2 路径整理与类型依赖收口

### 文件归属

| 原路径 | 目标路径 | 状态所有者 |
|---|---|---|
| src/features/feature-showcase-web/showcaseAuthSessionManager.ts | src/features/feature-showcase-web/auth/showcaseAuthSessionManager.ts | Supabase 会话及刷新流程 |
| src/features/feature-showcase-web/showcaseMerchantAuthPreferences.ts | src/features/feature-showcase-web/auth/showcaseMerchantAuthPreferences.ts | 登录偏好及持久化兼容 |
| src/features/feature-showcase-web/showcaseStoreSession.ts | src/features/feature-showcase-web/auth/showcaseStoreSession.ts | 当前商家和运行时会话 |
| src/features/feature-showcase-web/showcaseBusinessIndexedDb.ts | src/features/feature-showcase-web/storage/showcaseBusinessIndexedDb.ts | 业务缓存读写与裁剪 |
| src/features/feature-showcase-web/showcasePendingSyncIndexedDb.ts | src/features/feature-showcase-web/sync/showcasePendingSyncIndexedDb.ts | 待同步队列持久化 |

以上为本轮限定移动清单。先核查所有入站、出站引用，修改源文件内部相对路径后再 MOVE，随后更新调用方。优先保持现有文件名。旧路径若有明确外部兼容承诺，保留原路径纯转发且新位置为唯一实现；否则只改仓库内引用，不为每个文件新增转发。禁止让旧文件和新文件同时持有模块级状态。

### 类型环处理

- 当前链路 showcaseUiInternalContract.ts 的 ShowcaseUiModel 引用 ShowcaseUiWiring，后者经 showcaseUiWiring.ts、ui-wiring/showcaseCommonWiring.ts、showcaseUiContract.ts 回到内部类型。
- 将 ShowcaseUiModel 类型定义移至现有 showcaseUiWiring.ts，保留字段和类型。showcaseUiContract.ts 从原内部文件继续导出 ShowcaseUiState，从 showcaseUiWiring.ts 导出 ShowcaseUiModel，保持对外类型名称和形状。
- 从 showcaseUiInternalContract.ts 删除对 showcaseUiWiring 的类型引用及已移走的 Model 定义。核对该内部文件中不再使用的类型 import。
- ui-wiring 下 6 个模块的公共展示类型改从 @/contracts/showcase-ui 或对应公开契约文件导入；内部 ShowcaseUiState 直接使用内部状态类型。showcaseUiState.ts 同样将公共类型与内部状态类型分开导入和导出，避免经兼容入口绕回装配。若某个类型仅存在于内部，按其真实归属显式导入。
- 保留 showcaseUiWiring.ts 的 createShowcaseUiWiring、createDefaultShowcaseUiWiringActions 和既有重导出。核对所有使用 ShowcaseUiModel 的 showcaseHost.ts、useShowcaseViewModel.ts 及契约入口。

### 调用链和失败语义

- 登录/恢复由 useShowcaseAuthState、useShowcaseBootstrapModule 调用会话模块，云请求经 showcaseStoreScopedCloudClient 和 repositories 使用同一会话。移动文件时同步相对路径和别名，不改变 refresh 顺序、过期判断、会话清除或 token 存储。
- 缓存恢复由 useShowcaseBootstrapModule 调用业务 IndexedDB；待同步经 sync 域及队列库恢复。保留数据库名、版本、object store、键、TTL、旧 localStorage 迁移和失败回退。
- 类型移动仅改变编译期依赖，不改变 UI 数据、Renderer 参数及默认值。导入失败或环未断开时停止该变更并检查图，不以 any 或重复定义绕过。
- 检查旧路径所有静态和动态引用。不得在 Core 中引入 Showcase 业务依赖。

### 数据与 API 合同

- 移动不改变函数签名、导出名、token 内容、会话生命周期、数据库名称/版本、索引、过期时间或队列记录。运行时只允许一个会话模块实例。
- ShowcaseUiModel 保留全部字段及可选性，ShowcaseUiState 仍由内部状态契约定义。兼容入口继续导出原有类型。所有 Renderer、Host 和 ViewModel 调用方式不变。
- 运行时错误沿用原有处理；路径错误应在类型检查或测试阶段暴露，不能用重复文件或空实现兜底。

### 测试与验收

- 运行共同命令；重点 tests/unit/repositories/showcaseAccountRepository.test.ts、showcaseRepositoryRequests.test.ts、tests/unit/sync/showcaseSyncDomain.test.ts 和 tests/unit/booking/showcaseBookingDomain.test.ts。
- 对类型图重新检查上述环消失，运行时无新增循环；对移动前后导出签名进行比较。检查登录恢复/退出、跨店隔离、缓存恢复及待同步失败重试。
- 保留 public/assembly/assembly.json 的旧 UI ID 和两个 Renderer 注册；保持现有路由与页面参数。

### 禁止修改

不合并 IndexedDB 数据库，不改变存储键、版本、云端表、鉴权、环境变量、缓存或请求实现。保留 showcaseCloudRepository.ts、showcaseUiContract.ts、showcaseUiWiring.ts 的公开兼容契约。不得顺带搬动全部文件或重写状态 owner。

## R7.3 重复实现收口与最终验收

### A. 云端路径函数

- 文件 src/features/feature-showcase-web/showcaseCloudConfig.ts、showcaseStoreScopedCloudClient.ts、repositories/showcaseRepositoryCommon.ts；必要时 chat/showcaseChatCloudRepository.ts。
- 以 showcaseCloudConfig.ts 的 trimTrailingSlashes、trimLeadingSlashes、trimSlashes、normalizePathPart 为现有实现 owner，导出需复用的函数。StoreScopedCloudClient 删除对应重复私有实现并导入。RepositoryCommon 的 trimSlashes、normalizePathPart 保持原导出名，可从配置模块重导出。
- 保持 String(value || '')、首尾斜杠处理、逐段 encodeURIComponent、路径分隔符不变。不要改 decodeURIComponent 的执行位置、鉴权头、请求 scope、AbortSignal、错误码和重试。检查依赖方向，配置模块不得反向导入客户端或 Repository。
- 测试 tests/unit/repositories/showcaseRepositoryRequests.test.ts 补充空串、多斜杠、空格、中文、百分号及嵌套路径；保持异常行为及编码次数。

### B. 聊天纯文本解析

- 文件 chat/showcaseChatDomain.ts、chat/showcaseChatCloudRepository.ts、chat/showcaseChatLocalDb.ts，测试 tests/unit/chat/showcaseChatDomains.test.ts。
- 将云端与本地完全相同的 extractPlainTextFromChatText 和 CHAT_STRUCTURED_PAYLOAD_PATTERN 放入现有聊天领域模块并复用，删除两处重复函数及正则。保留 `/⟪[A-Z]⟫[\s\S]*?⟪\/[A-Z]⟫/g`、替换空格、压缩空白及 trim 顺序。
- 调用链为云端写入/本地搜索预览到纯文本提取。不能改为 parseNdjcChatPayload 的 body，因为两者对旧格式处理可能不同。领域模块不得导入云端或本地 DB 实现。若产生循环，停止该项并说明依赖，不能复制第二套实现。
- 测试空文本、普通文本、多段标签、跨行标签、旧格式和不完整标签；严格比较重构前输出，保留历史兼容。

### C. UTF-8 字节计算

- 文件 src/ui-packs/ui-pack-clean-neutral-web/showcaseBookingSubmitScreen.tsx、src/ui-packs/ui-pack-clean-neutral-web/showcaseStoreProfileEditScreen.tsx。现有 ndjcUtf8ByteLength / storeProfileUtf8ByteLength 和 ndjcTrimToUtf8Bytes / trimStoreProfileTextToUtf8Bytes 重复。
- 若现有代码仍无可复用的通用文本模块，新建 src/lib/text/utf8.ts，提供 utf8ByteLength(value: string): number、trimToUtf8Bytes(value: string, maxBytes: number): string，迁移原有等价算法。UI 只调用纯函数，100 字节上限、输入回调及计数展示保持原值。不得在 UI 引入业务服务。
- 按 Unicode 码点计数，截断保留完整代理对；孤立代理项、组合字符和边界值按原算法处理，不能改为字符数。没有现成适用模块才新建上述文件。
- 新建 tests/unit/text/utf8.test.ts，并在 tsconfig.test.json 的 include 及 package.json 的 test:catalog 命令中加入对应测试路径。覆盖 ASCII、中文、emoji、混合文本、0 字节、恰好上限、超限及孤立代理项。

### D. 已有包装与差异逻辑

- showcaseViewModelUtils.ts 的 normalizeSortMode、sortDishes、hasDiscount、parseHomePriceDraft 已委托 catalog/showcaseCatalogDomain.ts。检查实际调用后可直接替换内部调用为领域函数，保留确有兼容需求的导出；禁止因薄包装而改排序规则。
- showcaseChatBubbles.tsx 的 appointmentShareSummaryText 与 chat/showcaseChatDomain.ts 的同名内部函数状态规范化不同。记录 Cancelled by customer、大小写、Confirmed by merchant、Pending confirmation 的对照测试。保留 UI 原输出和领域原输出，不强行合并不同语义。
- ui-wiring/showcaseBookingWiring.ts 的日期/时间选项与 showcaseDateTime.ts 的 appointmentDatesForWindow、appointmentTimesForDate 在窗口长度、休息日、最短提前时间、间隔和文案上存在差异。仅记录差异并保留当前行为，本轮不改变预约规则。
- createUuidLikeId、readJson/writeJson、不同数据库及登录状态不直接合并。先核查格式、异常、生命周期和隔离；无等价证据时列为保留项。

### 数据/API 合同与失败语义

- 路径函数仍接受 string 并返回 string；保留 RepositoryCommon 的原导出。非法代理项传入 encodeURIComponent 时仍按原行为抛错，不能静默替换。
- extractPlainTextFromChatText 接受 string 并返回 string，仅移除现有模式匹配片段。保留云端写入字段、本地搜索和预览的原处理结果；不修改存储内容。
- 新增的 utf8ByteLength / trimToUtf8Bytes 为无状态纯函数。调用方保留自己的 100 字节限制、原回调和显示文本。截断逻辑保留原有边界行为，不引入异步或浏览器 API 依赖。
- 对照测试失败时保留原实现并记录差异。禁止为使测试通过而调整历史协议、补默认值或改变请求顺序。

### 最终验收与禁止范围

- 运行共同命令及新增测试。验证 URL 构造、聊天旧格式解析、预约与资料输入长度、商品排序和收藏顺序。对改动点做重构前后对照测试。
- 状态所有者保持现有 Auth、Catalog、Booking、Chat、Sync 各模块。无新增缓存、会话或并行流程。失败保留原结果或原异常，不能更改网络请求、数据格式、历史 ID、推送或权限。
- 禁止顺手修改页面布局、文案、数据库、云端 SQL、Service Worker、依赖版本和锁文件。若某项经核实不等价，保留原实现并在验收报告列明原因。

## 每轮交付格式

基于当轮最新 main 生成 UTF-8 PATCH 文本。每处 REPLACE 的 BEFORE 必须从该提交逐字取出并唯一匹配，AFTER 完整；移动先 REPLACE 源文件再 MOVE_FILE，新增文件使用完整 CONTENT。对临时副本应用并验证后才交付。若无法验证关键条件，报告具体阻碍，不生成虚构补丁。
