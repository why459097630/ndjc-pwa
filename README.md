# NDJC PWA Core Template

这是把 `Core-Templates` Android 模板壳转换成的 PWA / Web 版模板壳。

它只负责模板层，不负责 UI 包样式，也不负责 feature-showcase-web 的业务实现。对应关系如下：

| Android 模板文件 | PWA 模板文件 |
|---|---|
| `app/src/main/java/com/ndjc/app/MainActivity.kt` | `src/app/page.tsx`、`src/app/pwa/[storeId]/page.tsx`、`src/core/runtime/AppRoot.tsx` |
| `core-skeleton/AssemblyLoader.kt` | `src/core/assembly/loader.ts` |
| `core-skeleton/Contract.kt` | `src/core/assembly/types.ts` |
| `core-skeleton/Hooks.kt` | `src/core/runtime/hooks.ts` |
| `core-skeleton/Host.kt` | `src/core/runtime/host.tsx` |
| `core-skeleton/Navigator.kt` | `src/core/routing/navigator.tsx` |
| `core-skeleton/Routes.kt` | `src/core/routing/routes.tsx` |
| `core-skeleton/ModuleRegistry.kt` | `src/core/runtime/moduleRegistry.ts` |
| `core-skeleton/UiPackRegistry.kt` | `src/core/runtime/uiPackRegistry.ts` |
| `core/ui/UiPack.kt` | `src/core/ui/UiPack.tsx` |
| `AndroidManifest.xml` | `src/app/manifest.ts`、`public/sw.js` |
| Android push service | `public/sw.js`、`src/pwa/webPushRegistration.ts` |

## 边界

- 模板壳只负责：assembly、路由、hooks、manifest、service worker、模块渲染器注册、PWA 入口。
- 模板壳不负责：商品/公告/预约/聊天业务逻辑，也不负责具体 UI 包样式。
- 业务逻辑位于 `src/features/feature-showcase-web/`。
- UI 样式位于 `src/ui-packs/ui-pack-clean-neutral-web/`。
- `public/assembly/assembly.json` 当前仍保留线上 UI ID `ui-pack-showcase-greenpink-web`；应用装配层将该旧 ID 映射到 Clean Neutral UI，不再依赖 Greenpink UI 实现。

## 与现有 NDJC 分层对应

```txt
pwa-core-template
  ↓
feature-showcase-web
  ↓
ui-pack-clean-neutral-web
```

PWA 版仍然保持：

```txt
模板只负责壳子
逻辑模块只负责操作逻辑
UI 包只负责长相
```

## 启动

```powershell
npm install
npm run dev
```

默认入口：

```txt
/
/pwa/store_showcase_paid_000001
/privacy/store_showcase_paid_000001
```

## 业务模块与 UI 包注册

当前应用装配入口为 `src/app/pwa/ShowcasePwaComposition.tsx`，由该入口连接业务模块与 UI 包。

- 业务模块 ID：`feature-showcase-web`，对应目录 `src/features/feature-showcase-web/`。
- 当前 UI 包 ID：`ui-pack-clean-neutral-web`，对应目录 `src/ui-packs/ui-pack-clean-neutral-web/`。
- 兼容 UI ID：`ui-pack-showcase-greenpink-web`。当前 `public/assembly/assembly.json` 仍使用该 ID，因此保留该配置 ID，并将它注册到同一个 `CleanNeutralShowcaseUiRenderer`。它不再对应 Greenpink UI 实现。

Core 的 `registerModuleRenderer(moduleId, uiPackId, renderer)` 仍是通用注册接口；具体 ID 映射由应用装配入口负责。

## 原始 Android 文件

原模板文件已保留在：

```txt
original-android-template/
```

用于后续逐文件核对迁移边界。
