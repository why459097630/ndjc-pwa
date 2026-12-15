# NDJC-PWA R0 基线审计记录

## 1. 审计范围与事实来源

- 项目：NDJC-PWA
- 仓库：`why459097630/ndjc-pwa`
- 审计分支：`main`
- 唯一代码事实源：GitHub `main`
- 本轮性质：只审计、记录和冻结基线，不修改业务代码、UI、数据库结构、PWA 行为或现有调用链。
- 代码审计基准：本轮文档更新前，GitHub `main` 的代码基线 HEAD 为 `17cf85dcebc21409274933c54ac61280e6c04958`（2026-12-15 06:11:19 UTC），父提交为 `2a93a183d821d73b4784e541d4cf3275e0d7fb03`。本轮 R0 文档提交为 `f0d5e5dae62a05f5529a9dcf5b7692a73445fbac`，仅修改本目录三份文档；当前 `main` HEAD 为该文档提交。
- 最近可见的源代码提交为 `8068d4029932a34343586f8016eafc9194f21f0f`；其后的近期提交分别涉及 `.gitignore`/构建缓存、SQL 与计划文档、架构计划文档，没有观察到源代码文件变更。
- 本轮没有读取 `.env.local`，不记录任何密钥、令牌或私有环境变量值。

### 最近提交核对

| 提交 | 观察到的变更 |
|---|---|
| `2a93a183` | 新增/同步两份架构计划 Word 文档 |
| `48fd3a395` | 同步架构计划 Word 文档和 `app内云端-----SQL_v1.6.sql` |
| `44997c8b` | 新增 `.gitignore`，从 Git 跟踪中移除 `tsconfig.tsbuildinfo` |
| `8068d402` | 最近可见的源代码提交，更新 `showcaseCommonWiring.ts` |

以上是 GitHub 远程提交记录，不代表本地工作区已经干净。本地分支、HEAD、未提交修改和远程同步状态必须在 `E:\NDJC\PWA` 中再次核实。

## 2. 项目技术基线

### 2.1 技术栈

| 项目 | 当前仓库记录 |
|---|---|
| 项目包名 | `ndjc-pwa-core-template` |
| package version | `1.0.0` |
| 框架 | Next.js `16.2.6` |
| UI 框架 | React `19.2.5` |
| 语言 | TypeScript `6.0.3` |
| 云端服务 | `@supabase/supabase-js` `2.105.4` |
| 锁文件格式 | npm lockfile version `3` |
| Node 版本要求 | Next.js 锁定包声明 `node >=20.9.0`；`package.json` 本身没有声明 `engines` |

`package.json` 对 React、TypeScript 和部分类型包使用 `latest` 声明，实际安装版本由 `package-lock.json` 锁定。R0 不升级依赖、不改版本范围。

### 2.2 当前 package scripts

| 命令 | 实际脚本 |
|---|---|
| `npm run dev` | `node scripts/write-pwa-build-version.mjs && next dev --webpack` |
| `npm run build` | `node scripts/write-pwa-build-version.mjs && next build` |
| `npm run start` | `next start` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run validate` | `node scripts/validate-template.mjs` |
| `npm run test` | 未配置 |
| `npm run lint` | 未配置 |

不要假设项目存在独立的 test 或 lint 脚本。后续如需增加测试工具，必须在对应轮次先核对现有依赖和测试能力。

### 2.3 验证脚本覆盖范围

` scripts/validate-template.mjs` 当前主要检查：

- 必需的 Next.js、PWA 入口文件是否存在。
- `package.json` 中 build、start、typecheck、validate 脚本是否符合预期。
- 根布局的 manifest、Apple Web App、viewport 和 theme metadata。
- 根 manifest 的 standalone、start URL、scope 和图标配置。
- 商家专属 manifest 路由的构建函数、Content-Type 和缓存策略。
- Service Worker 的版本常量、离线页、缓存、install/activate/fetch/push/notificationclick 处理。
- 离线页面的基本 HTML 和提示文案。
- Service Worker 注册是否指向 `/sw.js` 并检查浏览器支持。

该脚本目前不是完整的架构依赖边界检查，也不是业务自动化测试。

### 2.4 构建命令的副作用

`npm run build` 和 `npm run dev` 都会先运行 `scripts/write-pwa-build-version.mjs`。该脚本会改写 `public/sw.js` 中的 `NDJC_SW_VERSION`，默认生成新的时间版本号。

当前 `public/sw.js` 的版本常量为：

`ndjc-pwa-1.0.0-20261215060528`

为了在 R0 执行正式构建时不产生无关的 Service Worker 版本差异，PowerShell 中可在构建前设置与当前版本一致的显式版本：

```powershell
$env:NDJC_PWA_BUILD_VERSION = "1.0.0-20261215060528"
npm run build
Remove-Item Env:NDJC_PWA_BUILD_VERSION
```

该设置只控制构建版本字符串，不改变业务行为。构建前后仍需检查 `git status` 和 `git diff -- public/sw.js`，确认没有其他文件被意外改动。

## 3. 当前源码规模基线

以下行数来自 GitHub `main` 对应文件的当前内容，不是历史计划书中的估算值。

| 文件 | 当前路径 | 行数 |
|---|---|---:|
| AppRoot | `src/core/runtime/AppRoot.tsx` | 598 |
| 页面注册与解析 | `src/core/runtime/moduleScreenRegistry.tsx` | 424 |
| 主 ViewModel | `src/features/feature-showcase-web/useShowcaseViewModel.ts` | 17,242 |
| Repository 门面 | `src/features/feature-showcase-web/showcaseCloudRepository.ts` | 5 |
| Repository 核心实现 | `src/features/feature-showcase-web/repositories/showcaseCloudRepositoryCore.ts` | 3,980 |
| Repository 公共类型与工具 | `src/features/feature-showcase-web/repositories/showcaseRepositoryCommon.ts` | 833 |
| Chat Repository | `src/features/feature-showcase-web/chat/showcaseChatRepository.ts` | 2,052 |
| Chat Cloud Repository | `src/features/feature-showcase-web/chat/showcaseChatCloudRepository.ts` | 1,932 |
| Chat Domain | `src/features/feature-showcase-web/chat/showcaseChatDomain.ts` | 1,975 |
| Chat Local DB | `src/features/feature-showcase-web/chat/showcaseChatLocalDb.ts` | 1,740 |
| 公共 UI 组件 | `src/ui-packs/ui-pack-clean-neutral-web/showcaseCommonComponents.tsx` | 7,258 |
| Chat UI | `src/ui-packs/ui-pack-clean-neutral-web/showcaseChatScreens.tsx` | 5,365 |
| Booking UI | `src/ui-packs/ui-pack-clean-neutral-web/showcaseBookingScreens.tsx` | 3,858 |
| Admin UI | `src/ui-packs/ui-pack-clean-neutral-web/showcaseAdminScreens.tsx` | 3,426 |
| Announcement UI | `src/ui-packs/ui-pack-clean-neutral-web/showcaseAnnouncementScreens.tsx` | 1,754 |
| Service Worker | `public/sw.js` | 1,011 |
| 空文件 | `src/core/runtime/tokens.ts` | 0 |

主 ViewModel 当前静态扫描结果：

- `useState`：224 处。
- `useEffect`：42 处。
- `function name(...)` 形式的函数声明：413 处。

这些数字用于建立重构前基线，不代表所有函数都应该拆分，也不代表无引用。R0 不据此删除或迁移代码。

## 4. 已确认的入口与配置文件

| 文件 | 已确认用途 |
|---|---|
| `src/app/page.tsx` | 根页面读取 `public/assembly/assembly.json` 并渲染 `AppRoot` |
| `src/app/pwa/[storeId]/page.tsx` | 商家 PWA 页面，合并路径中的 `storeId` 和 `privacyUrl` 后渲染 `AppRoot` |
| `src/app/pwa/[storeId]/manifest.webmanifest/route.ts` | 商家专属 manifest API 路由 |
| `src/app/manifest.ts` | 根 manifest |
| `src/app/layout.tsx` | 根布局、全局 metadata 和 viewport |
| `src/app/privacy/[storeId]/page.tsx` | 商家隐私政策页面 |
| `public/assembly/assembly.json` | 当前模块、UI Pack、路由入口和默认 storeId 配置 |
| `scripts/validate-template.mjs` | 项目模板结构与 PWA 配置验证 |
| `scripts/write-pwa-build-version.mjs` | 构建前改写 Service Worker 版本 |

当前 `public/assembly/assembly.json` 的关键值：

- `template`：`pwa-core-skeleton`
- `uiPack`：`ui-pack-showcase-greenpink-web`
- `modules`：`feature-showcase-web`
- `routingEntry`：`home`
- `startRoute`：`home`
- 当前文件内默认 `storeId`：`store_showcase_paid_000023`

商家 PWA 路由会将 URL 中的 `storeId` 覆盖合并到运行时 assembly，不能把 assembly 文件中的默认 storeId 当成所有线上商家的唯一 ID。

## 5. 当前已知风险与待核实项

1. Core 运行入口直接引用业务 ViewModel、推送注册服务和具体 UI Renderer，依赖边界尚未隔离。
2. UI Renderer 类型和多个 UI 页面直接引用 feature 业务类型、服务或模型。
3. `showcaseHost.ts` / `showcaseFeatureAssembly.ts` 与 `moduleScreenRegistry.tsx` 存在两套候选宿主/装配路径，需要完整调用关系确认，暂不能将任何一方认定为死代码。
4. 计划书中的部分 Repository/Chat 文件路径与当前仓库实际路径不同，后续 PATCH 必须使用当前路径。
5. README 中的示例目录和当前真实目录存在不一致，R0 只记录，不修改 README。
6. `src/core/runtime/tokens.ts` 当前是 0 字节文件；是否删除必须留到后续引用核验，不在 R0 处理。
7. SQL 文件包含建表、迁移、字段变更、RLS、Storage 和函数定义；R0 只读取和记录，不执行 SQL。
8. GitHub 最新提交的 Vercel 状态为 success，但该状态不能替代本地 `npm ci`、typecheck、validate 和 build 的实际结果。
9. 当前连接器未能完整枚举 `.github/workflows` 目录；最新提交查询未返回 GitHub Actions workflow run。CI 是否存在，须在本地目录和仓库完整文件清单中确认。

## 6. 本地验证状态

以下项目必须在用户本地 `E:\NDJC\PWA` 实际执行。本次远程静态审计无法访问用户电脑、读取本地 `.env.local`、运行本地 Node/npm 或检查本地工作区，因此不得将这些项目标记为通过。

| 检查项 | 当前状态 | 结果记录 |
|---|---|---|
| 本地分支为 `main` | 待本地核实 | 未读取本地 Git |
| 本地 HEAD 与 `origin/main` 一致 | 待本地核实 | 未读取本地 Git |
| 工作区干净 | 待本地核实 | 未读取本地 Git |
| Node 版本 | 待本地执行 | 要求满足 Next.js `>=20.9.0` |
| `npm ci` | 待本地执行 | 未运行 |
| `npm run typecheck` | 待本地执行 | 未运行 |
| `npm run validate` | 待本地执行 | 未运行 |
| `npm run build` | 待本地执行 | 未运行 |
| 关键页面 UI 截图 | 待本地采集 | 远程仓库不能提供当前浏览器截图 |
| iOS / Android / PC 回归 | 待人工测试 | 未运行 |

### 本地执行命令

请在 PowerShell 中逐条执行，并保留完整输出：

```powershell
cd E:\NDJC\PWA

git switch main
git pull --ff-only origin main

git status --short --branch
git rev-parse HEAD
git rev-parse origin/main

node --version
npm --version

npm ci
npm run typecheck
npm run validate

$env:NDJC_PWA_BUILD_VERSION = "1.0.0-20260614082722"
npm run build
Remove-Item Env:NDJC_PWA_BUILD_VERSION

git status --short
git diff -- public/sw.js
```

若 `git pull`、依赖安装或任一验证失败，记录原始错误，不要通过删除锁文件、升级依赖、关闭检查或修改业务代码来绕过。

## 7. R0 完成判定

R0 只有在以下条件全部满足后才能验收：

- 本地 `main` 与 `origin/main` 对齐，工作区状态已确认。
- `npm ci`、typecheck、validate、build 的真实结果已记录；失败项有明确错误和原因。
- 功能回归清单已建立。
- 关键页面 UI 截图已采集并归档。
- Supabase、Storage、Edge Function、IndexedDB、localStorage、推送协议、路由和浏览器事件基线已记录。
- 动态导入、路由注册、Service Worker 消息、字符串资源引用和外部调用入口已完成进一步本地核查。
- R0 没有改变任何业务代码、UI、数据库结构或 PWA 运行行为。

在 R0 完成验收前，不进入 R1 架构重构。

## 8. R0 远程核查补充记录（2026-12-15）

### 8.1 GitHub 基线复核

| 项目 | 实际结果 |
|---|---|
| 仓库 | why459097630/ndjc-pwa |
| 分支 | main |
| 代码审计基准 HEAD | 17cf85dcebc21409274933c54ac61280e6c04958 |
| R0 文档提交 | f0d5e5dae62a05f5529a9dcf5b7692a73445fbac |
| 文档提交后 main HEAD | f0d5e5dae62a05f5529a9dcf5b7692a73445fbac |
| 文档提交修改范围 | 仅 docs/refactor 三份文档 |
| HEAD 提交时间 | 2026-12-15 06:11:19 UTC |
| 父提交 | 2a93a183d821d73b4784e541d4cf3275e0d7fb03 |
| HEAD 提交说明 | ChangeLatch: manual project sync 2026-12-15 14:11:18 |
| HEAD 本次变更文件 | next-env.d.ts、public/sw.js |
| HEAD 是否修改业务 TS/TSX | 否 |

本次远程审计只确认了 GitHub 远程 main。没有读取用户 Windows 电脑的本地 Git，因此本地分支、HEAD、工作区是否干净、是否存在未提交或未推送内容仍然待本地核实。

### 8.2 当前仓库清单

基于当前 main 的 Git Tree：

| 项目 | 数量/结果 |
|---|---:|
| Tree 条目总数 | 164 |
| .ts 文件 | 70 |
| .tsx 文件 | 33 |
| .js / .mjs 文件 | 4 |
| 匹配常见 test/spec/tests/e2e 命名的文件 | 0 |
| .github/workflows 文件 | 0 |

package.json 没有 test、lint 脚本。当前仓库没有可直接运行的项目级自动化测试套件，也没有 GitHub Actions 工作流。

### 8.3 远程部署状态

GitHub 对代码审计基准 17cf85dcebc21409274933c54ac61280e6c04958 的提交状态返回：

- Vercel 状态：success
- 描述：Deployment has completed
- 状态时间：2026-12-15 06:12:07 UTC
- GitHub Check Runs：0

这只能证明 Vercel 对该提交报告了部署完成，不能替代本地 npm ci、npm run typecheck、npm run validate 的执行记录，也不能代替 iOS、Android、PC 的人工回归。

### 8.4 执行环境与本地命令状态

本次工具执行容器报告：

| 项目 | 结果 |
|---|---|
| Node.js | v22.16.0 |
| npm | 10.9.2 |
| Git | 2.47.3 |
| Node.js 是否满足锁定的 Next.js >=20.9.0 | 是 |

以上版本属于本次远程执行容器，不代表用户 Windows 电脑的版本。

尝试从 GitHub 克隆当前 main 到执行容器时，网络 DNS 无法解析 github.com，克隆失败。因此没有获得可运行的本地项目目录。

| 检查项 | 本次实际结果 |
|---|---|
| npm ci | 未执行；没有成功克隆项目 |
| npm run typecheck | 未执行 |
| npm run validate | 未执行 |
| npm run build | 未在本地执行；仅有上述 Vercel 部署完成状态 |
| 本地 git status / HEAD 对比 | 未执行；无法访问 E:\NDJC\PWA |
| 关键 UI 截图 | 未采集 |
| iOS / Android / PC 人工回归 | 未执行 |

### 8.5 当前 Service Worker 构建版本

当前 main 的 public/sw.js 版本常量为：

ndjc-pwa-1.0.0-20261215060528

scripts/write-pwa-build-version.mjs 在设置 NDJC_PWA_BUILD_VERSION 时，会将其拼接为 ndjc-pwa-加显式版本。因此，本基线构建时使用的显式版本值应为：

1.0.0-20261215060528

本文件第 2.4 节的构建命令已同步更新为当前值。

### 8.6 R0 当前判定

状态：未通过验收

远程仓库基线、文件清单、入口代码、构建脚本、Vercel 提交状态和 Supabase 项目清单已经完成本轮可访问范围内的核查；但本地依赖安装、独立 TypeScript 检查、模板验证、构建命令、真实页面截图、多端功能回归、PWA 运行时 Supabase 项目映射和完整本地引用扫描仍未完成。

在这些项目取得真实结果之前，不得把 R0 标记为通过，也不得开始 R1。


补充：文档提交 f0d5e5dae62a05f5529a9dcf5b7692a73445fbac 的 GitHub 提交文件列表也已复核，只有 docs/refactor/baseline.md、docs/refactor/dependency-map.md、docs/refactor/regression-checklist.md；未修改应用源码。该文档提交对应的 Vercel 状态在本轮核对时为 pending，描述为 Vercel is deploying your app。