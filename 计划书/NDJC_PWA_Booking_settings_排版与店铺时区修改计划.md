# NDJC PWA Booking settings 排版与店铺时区修改计划

## 基线与范围

基线 main `057b1a59aea8cd3172d37607df7d85fb54a118cf`。本次仅调整商家预约设置页面分组、店铺时区识别与选择，以及相关测试。保留现有预约、支付、提醒和保存协议。

## 现状与链路

- `showcaseAdminBookingSettingsScreen.tsx` 使用现有卡片、开关、选择框和统一保存。桌面和手机均为窄版单列。
- `showcaseBookingDepositSettings.tsx` 管理订金独立草稿，由底部统一保存入口协调。
- `useShowcaseBookingState.ts` 将缺失时区显示为 UTC，`defaultAppointmentSettings` 同样提供 UTC。需要区分未配置和明确保存的 UTC。
- `useShowcaseBookingActions.ts` 校验并保存时区；`bookingRepository.ts` 已读写 `store_time_zone`。
- Supabase 现有列为可空 text，已核对线上结构。无需新增表、迁移或修改已有商家数据。
- 日历和预约使用已保存时区；设备时区仅作为未配置时的建议值。

## R1 页面分组

复用现有 SettingsGroup、开关、字段、时间选择器、胶囊按钮及间距 tokens。按 General、Availability、Booking rules、Reminders、Booking deposits 排列。Availability 包含时区、营业时间、休息时间、关闭日期。Booking rules 包含预约窗口、提前预约、默认服务时长、时段间隔。桌面与手机保留现有窄版单列，Start / End 并排。保留开关控制的字段及底部 Save settings。运行类型检查及相关布局测试后提交。

## R2 店铺时区

- 使用浏览器 Intl.DateTimeFormat().resolvedOptions().timeZone 获取电脑或手机的当前时区，无需定位权限。
- 已保存的时区始终优先，包含明确设置的 UTC。未配置时显示设备建议值，由商家点击保存确认。读取失败时显示可手动选择的状态，避免静默覆盖。
- 展示易读城市与时区名称。支持 Change 后搜索标准时区和常见城市别名，并提供使用设备时区的操作。浏览器不支持时区列表时允许校验有效的 IANA 名称。
- 将时区识别、格式化、检索与校验放在业务模块；UI 复用现有组件。已有保存、版本冲突和缓存刷新链路继续使用。
- 默认值及 UI 状态保留未配置语义。云端加载后优先恢复已保存值，用户主动编辑时不覆盖草稿。明确保存后固定店铺时区。
- 运行单元、仓库与预约设置并发测试后提交。

## R3 端到端验证

覆盖桌面、手机设备时区不同、首次建议、已保存时区、手动更改、保存重新进入、加载竞态、无时区列表、只读和保存失败。运行相关 Playwright 测试与类型检查，修复本次范围内问题并提交。验证线上 Supabase 既有字段及权限，避免为纯 UI 变更新增数据库迁移。

## 验收

1. 在电脑与手机打开 Booking settings，确认五组顺序、间距、开关展开和底部保存。
2. 未设置店铺时区时检查设备时区建议，手动修改后保存。
3. 更换设备时区重新进入，确认店铺仍显示已保存值。
4. 检查预约日历日期、预约规则、提醒与订金设置正常，保存失败时可重试。
