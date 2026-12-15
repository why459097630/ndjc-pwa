# 注册模块渲染器

Core 的 `moduleScreenRegistry.tsx` 只提供通用的 `registerModuleRenderer(moduleId, uiPackId, renderer)` 注册与解析机制，不硬编码 Showcase 业务或具体 UI 包。

当前 Showcase 的注册由 `src/app/pwa/ShowcasePwaComposition.tsx` 负责：

- 业务模块 ID：`feature-showcase-web`，对应 `src/features/feature-showcase-web/`。
- 当前 UI 包 ID：`ui-pack-clean-neutral-web`，对应 `src/ui-packs/ui-pack-clean-neutral-web/`。
- 兼容 UI ID：`ui-pack-showcase-greenpink-web`，供当前 `public/assembly/assembly.json` 继续使用。

两个 UI ID 都注册到同一个 `CleanNeutralShowcaseUiRenderer`。Greenpink UI 实现目录在当前仓库中不存在；旧 ID 只作为兼容配置键保留。

模板只根据 moduleId/uiPackId 查找已注册渲染器，不直接访问 Supabase、store_id 或商品、预约、聊天等业务实现。
