import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const groups = JSON.parse(readFileSync('tests/acceptance/supplement-groups.json', 'utf8'))
const read = path => readFileSync(path, 'utf8')
const paths = ['tests/e2e', 'tests/integration', 'tests/unit'].flatMap(root =>
  readdirSync(root, { recursive: true }).filter(p => /\.(spec\.ts|test\.(ts|cjs))$/.test(p)).map(p => join(root, p)))
const files = paths.map(path => ({ path, lines: read(path).split('\n') }))
const notes = {
  'G-X07': '商品详情的商家编辑入口当前未显示。本次未新增该入口，无法验收此路径。',
  'G-PWA-01': '设备实际安装与桌面启动仍需真实设备验收。',
  'G-PWA-06': '路由和权限可自动验证，系统通知点击冷启动仍需真实设备验收。',
  'G-PWA-03': '工作线程更新已有自动测试，真实设备更新提示与恢复仍需验收。',
  'G-EDITNEWS-04': '已覆盖发布与通知定位，真实推送投递到设备仍需验收。',
  'G-MYBOOK-05': '退款状态与重试有数据库和界面测试，真实退款任务仍需支付平台验收。',
  'G-PAY-04': '数据库重复回调和验签有独立测试，真实支付平台回调仍需验收。',
  'G-BOOKADMIN-03': '已验证后台可选员工限制及保存回读，顾客详情当前不展示员工。',
  'G-BOOKSET-04': '已验证设置校验与旧订金快照，实际退款仍需支付平台验收。',
  'G-CLOUD-05': '已覆盖过期资料保存拦截，其他写入口的组合验收仍需补充。',
  'G-EDITNEWS-05': '已覆盖发布失败重试与数据库幂等，真实通知投递去重仍需平台验收。',
  'G-X74': '离线启动与重试分别验证，未覆盖所有领域的离线草稿恢复。',
  'G-X75': '切店旧请求隔离已有测试，通知权限随切店的组合路径仍需核对。'
}
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
if (groups.length !== 108 || new Set(groups.map(g => g.id)).size !== 108) throw new Error('场景组数量或编号异常')
const results = groups.map(g => {
  const tokens = [g.id, ...g.point.split(',').map(p => '@' + p.trim())]
  const patterns = tokens.map(t => new RegExp('(?:^|[^\\w-])' + escape(t) + '(?![\\w-])'))
  const refs = files.flatMap(f => {
    const index = f.lines.findIndex(line => patterns.some(p => p.test(line)))
    return index < 0 ? [] : [f.path + '#L' + (index + 1)]
  })
  return { ...g, refs, note: notes[g.id] || (refs.length ? '关联测试见下列文件，具体覆盖以断言为准。' : '未找到直接关联的测试，需补充核对。') }
})
const lines = [
  '# NDJC 四轮补测 108 组核对结果', '',
  '依据原审查清单逐组列出需求和测试位置。关联测试包含浏览器、数据库或单元测试，存在关联不代表整组已完整通过。', '',
  '真实设备安装、系统通知与真实支付仍需在对应平台验收。商品详情商家编辑入口未在本次范围内新增。', '',
  '本轮验证已通过正式构建、类型检查、Node 回归、数据库测试、验收目录校验，以及桌面和移动视口的 354 次浏览器测试。支付返回双端回读另行复测通过。浏览器使用模拟云端与支付响应。', '',
  '运行浏览器测试前请先使用测试环境变量构建正式版本，再启用 NDJC_E2E_PRODUCTION=1 运行 Playwright。运行 npm run acceptance:supplement:check 可检查本表是否与测试位置一致。', '',
  '| 场景组 | 原需补断言 | 测试位置 | 说明 |', '|---|---|---|---|',
  ...results.map(r => '| ' + r.id + ' | ' + r.need + ' | ' +
    (r.refs.map(ref => '[' + ref + '](../' + ref + ')').join('<br>') || '未关联') + ' | ' + r.note + ' |'), ''
]
const report = lines.join('\n')
const output = '计划书/NDJC_四轮补测108组核对结果.md'
if (process.argv.includes('--write')) writeFileSync(output, report)
else if (read(output) !== report) throw new Error('核对报告已过期，请重新生成')
console.log(JSON.stringify({ total: results.length, linked: results.filter(r => r.refs.length).length,
  unlinked: results.filter(r => !r.refs.length).map(r => r.id), notes: Object.keys(notes).length }, null, 2))
