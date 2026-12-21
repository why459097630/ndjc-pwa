# Items 与 Saved 排序三轮详细修改计划

## 基线与范围

基线为 GitHub `why459097630/ndjc-pwa` 的 main，开始时提交 `5567e006032779469028184c0691d5677b1fd878`。Home 已使用 Default、Price ↑、Price ↓、A–Z、Z–A。本次让商家后台 Items 和游客 Saved 使用相同文案及现有分段按钮，补齐名称升降序。Home、分类、其他页面及支付功能保持原状。

已核对 Items 使用独立的 adminItemsSortMode、请求序号和分页查询，现有类型、normalizeSortMode、Repository 与生产 app-cloud-us 的 ndjc_admin_catalog_page 已支持 NameAsc 和 NameDesc。Saved 使用独立的 favoritesSortMode 和 buildFavoriteCards，数据来自实体与收藏快照；当前该函数只处理价格和默认排序。生产现有 RPC 无需变更，不执行无关数据库迁移。

## 第 1 轮：Items

- 在 showcaseAdminItemsScreen.tsx 使用现有 SortRow / SortNavEqualItem，改为五个等宽选项，沿用 Home 的文案及选中样式。
- 保留现有 Items 独立状态、查询参数、过滤、分页和过期请求隔离。名称选项传 NameAsc、NameDesc，使用已有 onItemsSortModeChange。
- 调整直接涉及 Items 价格排序的测试定位，补充名称排序、过滤、翻页和请求隔离测试。运行相关测试后提交 main。

## 第 2 轮：Saved

- 在 showcaseCustomerScreens.tsx 的 Saved 区域使用同样五个选项，复用现有组件和事件。
- 在 showcaseFavoritesDomain.ts 的 buildFavoriteCards 中实现按展示标题排序，复用已有名称比较习惯，名称相同时以商品 ID 稳定排序。兼容实体与仅有快照的收藏，保留默认与价格规则。
- 增加收藏排序单元测试，覆盖双向、同名、快照、过滤和不修改输入。保持收藏状态与 Home、Items 隔离。运行相关测试后提交 main。

## 第 3 轮：端到端验收

- 在现有 Playwright 测试体系增加 Items、Saved 排序链路测试，覆盖五项文案及选中态、双向名称和价格、筛选、分页、请求竞态与页面状态隔离，复用现有业务夹具。
- 在桌面和手机项目执行真实点击操作测试，核对无文字截断。执行相关单元与现有回归测试，修复本次引入的问题后提交 main。
- 再核对 main 和生产 RPC 支持情况，记录测试结果与人工验收步骤。未执行的测试如实列明。

## 边界

UI 包只负责呈现和事件透传，业务排序放在逻辑模块。保持原有分页、权限、价格及筛选行为。生产数据库只在本次确有缺口时才新增必要迁移，避免修改已有权限和历史迁移。

## 执行与验收记录

- 第 1 轮已完成，提交 `8ab3cf7`。Items 使用五项排序并复用原有云端分页链路。
- 第 2 轮已完成，提交 `5615c5f`。Saved 使用独立的名称排序，支持商品实体和收藏快照。
- 第 3 轮补充桌面、手机端排序与隔离测试，并修复窄屏按钮文字截断。Playwright 相关回归 76 项全部通过。类型检查、Repository 64 项、商品域 92 项及数据库集成测试通过。
- Playwright 在本地使用模拟云端数据，数据库集成测试覆盖名称排序和分页。生产 RPC 已支持 NameAsc、NameDesc，未修改生产数据库。

## 人工验收

1. 打开商家后台 Items，依次选择 Default、Price ↑、Price ↓、A–Z、Z–A，检查选中态和商品顺序。
2. 在 Items 中结合分类、搜索和加载更多，快速切换排序，检查列表与当前选择一致。
3. 在游客端收藏多个商品，打开 Saved，检查五种排序及分类筛选。返回 Home 后确认 Home 排序保持独立。
4. 在手机窄屏检查 Items 和 Saved 的排序文案完整显示。
