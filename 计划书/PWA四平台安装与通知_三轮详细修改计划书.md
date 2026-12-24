# PWA 四平台安装与通知三轮修改计划书

基于 main 46a1f6c。目标是 Windows、Android、iOS、macOS 安装引导准确，通知由用户主动授权，已授权且已同意的设备可恢复订阅。保留网页使用能力。现有 App setup、控制器、推送服务与数据库结构优先复用。

## 范围与边界

- 安装识别在 src/pwa，展示在现有 showcase UI 包。Core 只传递状态和动作。
- 权限与浏览器订阅在 webPushRegistration，门店、角色及业务订阅在 feature-showcase-web。禁止 UI 直接调用浏览器权限或数据库。
- 现有 push_devices 和发送链路已支持各受众，先核对线上结构，避免无必要的 SQL、数据清理及推送服务改动。
- 不修改预约、聊天、商品、支付等业务规则，不引入第三方库。

## R1 安装状态与界面
1. 扩展安装状态，区分 iOS 手动、Mac Safari 添加到程序坞、Windows/Mac Chromium 与 Android 浏览器菜单。仅捕获可用安装事件时显示安装按钮，事件一次性使用。
2. 独立运行时隐藏安装引导；普通浏览器无法确定是否已安装时不声称已安装。处理前后台切换及拒绝安装。
3. 在现有 App setup 中按状态展示对应说明，保留原有卡片和按钮。iOS 引导添加主屏幕并从图标打开。
4. 验证平台识别、安装事件、独立运行和取消流程的单元及界面测试。

## R2 通知权限与订阅隔离
1. 移除底层订阅函数隐式请求权限，仅明确点击开启时请求。启动、登录、聊天及预约页只恢复已授权的业务订阅。
2. iOS 浏览器提示先安装，从主屏幕打开后授权；区分不支持、未授权、拒绝、离线、注册失败及成功。
3. 按门店与角色隔离同意状态，保留已有公告偏好；避免访问其他门店自动订阅。商家与游客分别注册，退出商家保留现有撤销机制。
4. 验证权限拒绝不重复弹窗、已授权恢复、部分失败重试、切换门店和角色。复用 push_devices 现有字段，不迁移生产数据。

## R3 全链路验收
1. 补充自动化覆盖安装引导、授权、订阅写入、恢复及失败分支，核对测试中的系统能力模拟边界。
2. 运行类型检查、相关回归测试及 Playwright 桌面与移动模拟点击。真实 iOS/macOS 系统安装与推送需真机验收。
3. 逐轮通过测试后提交 main，记录提交与测试结果，提供真机验收步骤。

## 执行记录

- R1 已提交 8f4dd3b。类型检查和安装控制器单测通过。
- R2 已提交 907b59f。类型检查和门店、角色隔离单测通过。已只读核对 app-cloud-us 的 push_devices 字段，现有结构足够，无需数据库迁移。历史仅有全局标记的设备需在对应门店重新点击开启，避免自动订阅其他门店。
- R3 完成桌面与移动端 Playwright 安装、授权、拒绝后恢复、部分失败重试、商家和游客隔离，以及正式构建下的离线启动和 Service Worker 接收模拟推送测试。类型检查、验收类型检查、生产构建及相关推送回归测试通过。测试使用模拟权限、订阅和云端响应。真实推送服务、系统通知展示及安装仍需真机验证。

## 人工验收

1. 在 Windows Chrome 或 Edge 打开门店页面，点铃铛进入 App setup。有安装提示时点击 Add，没有提示时按菜单说明安装。取消后仍可继续使用网页。
2. 在 Android Chrome 打开页面，按安装提示添加图标。点击 Enable 后允许通知。关闭应用后发送测试消息或预约，检查系统通知和点击跳转。
3. 在 iPhone 或 iPad 的浏览器里打开门店，确认先出现添加到主屏幕说明。添加后从新图标打开，进入 App setup，再点击 Enable 并允许通知。iOS/iPadOS 需支持主屏幕 Web Push。
4. 在 Mac Safari 使用 File → Add to Dock，从程序坞打开后开启通知。Mac Chrome 或 Edge 可从浏览器菜单安装，也可直接在网页中开启通知。
5. 游客和已登录商家分别开启通知。商家登录本身不应弹授权。用另一台设备发送聊天或创建预约，确认各角色收到对应消息。退出商家后确认不再显示该商家的私密推送。
6. 拒绝通知后检查页面给出系统设置说明，修改浏览器或系统权限并返回页面，再主动开启。测试断网后恢复和注册失败重试。确认不同门店的开启状态互不影响。

## 自动化复查

运行 npm run typecheck、npm run test:acceptance-types。单测使用 node --test tests/unit/pwaInstallController.test.mjs tests/unit/pushOptInPreference.test.mjs。

安装 Playwright Chromium 后运行 npx playwright test tests/e2e/pwa-install-push-platforms.spec.ts tests/e2e/push-permission-supplement.spec.ts tests/e2e/pwa-navigation.spec.ts。

正式构建并配置测试环境变量后，设置 NDJC_E2E_PRODUCTION=1，运行 tests/e2e/pwa-app-lifecycle.spec.ts 和 tests/e2e/pwa-push-worker.spec.ts。推送测试通过浏览器调试协议投递模拟消息，检查真实工作线程发起展示请求。系统通知中心与外部推送服务需单独真机验证。
