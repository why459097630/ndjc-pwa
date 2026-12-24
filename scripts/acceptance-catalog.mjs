import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const root = process.cwd()
const read = (path) => readFileSync(resolve(root, path), 'utf8')
const catalogPath = 'tests/acceptance/catalog.json'
const outputPath = '计划书/NDJC_全功能验收清单.md'
const source = read('src/contracts/showcase-ui/common.ts')
const screenBlock = source.match(/export type ShowcaseScreenName =([\s\S]*?)\n\nexport type ShowcaseScreen\s*=/)?.[1]
if (!screenBlock) throw new Error('无法读取页面类型定义')
const screens = [...screenBlock.matchAll(/'([^']+)'/g)].map((m) => m[1])
const cases = JSON.parse(read(catalogPath))
const sourceMap = JSON.parse(read('tests/acceptance/source-map.json'))
const sourcesFor = (c) => sourceMap['@' + c.id.split('-')[0]] || sourceMap[c.screen] || []
const errors = []
const ids = new Set()
const coveredScreens = new Set()
const kinds = new Set(['unit', 'integration', 'e2e', 'db', 'device', 'manual'])
for (const item of cases) {
  for (const field of ['id', 'screen', 'role', 'area', 'title', 'action', 'expected', 'priority', 'method']) {
    if (typeof item[field] !== 'string' || !item[field].trim()) errors.push(`${item.id ?? '?'} 缺少 ${field}`)
  }
  if (!/^[A-Z]+-\d{2,}$/.test(item.id) || ids.has(item.id)) errors.push(`编号无效或重复 ${item.id}`)
  ids.add(item.id)
  if (!screens.includes(item.screen)) errors.push(`${item.id} 未知页面 ${item.screen}`)
  coveredScreens.add(item.screen)
  if (!sourcesFor(item).length) errors.push(`${item.id} 缺少源码定位`)
  if (!['P0', 'P1', 'P2'].includes(item.priority) || !kinds.has(item.method)) errors.push(`${item.id} 优先级或方式无效`)
  if (!Array.isArray(item.tests) || !Array.isArray(item.related)) {
    errors.push(`${item.id} 测试关联格式无效`)
    continue
  }
  for (const path of item.related) {
    if (typeof path !== 'string' || !existsSync(resolve(root, path))) errors.push(`${item.id} 相关文件不存在 ${path}`)
  }
  for (const test of item.tests) {
    if (!test || !kinds.has(test.kind) || test.kind === 'manual' || typeof test.file !== 'string' || !existsSync(resolve(root, test.file))) {
      errors.push(`${item.id} 测试文件无效`)
    } else {
      const marker = test.selector || `@${item.id}`
      if (!read(test.file).includes(marker)) errors.push(`${item.id} 找不到测试标记 ${marker}`)
      if (test.scope && !['partial', 'scenario'].includes(test.scope)) errors.push(`${item.id} 测试范围无效`)
    }
  }
  if (item.method !== 'manual' && !item.tests.some((test) => test.kind === item.method)) errors.push(`${item.id} 缺少对应测试`)
}
for (const [key, paths] of Object.entries(sourceMap)) {
  if (!Array.isArray(paths) || paths.some((path) => !existsSync(resolve(root, path)))) errors.push(`源码定位无效 ${key}`)
}
for (const screen of screens) if (!coveredScreens.has(screen)) errors.push(`页面未列入清单 ${screen}`)
if (errors.length) {
  process.stderr.write(errors.join('\n') + '\n')
  process.exit(1)
}
const automatic = cases.filter((c) => c.tests.length).length
const lines = [
  '# NDJC 全功能验收清单', '',
  '本文件由 `tests/acceptance/catalog.json` 生成。修改清单后运行 `npm run acceptance:generate`，并提交生成结果。', '',
  `共 ${cases.length} 个场景，覆盖 ${screens.length} 个页面类型。已有自动测试关联 ${automatic} 项，其余 ${cases.length - automatic} 项需人工验收或补充自动测试。关联文件仅供定位，不代表该场景已自动验证。`, '',
  '优先级 P0 为权限、资金或关键写入风险，P1 为常规功能。实际验收须同时检查预期和测试结果。', ''
]
for (const area of new Set(cases.map((c) => c.area))) {
  const areaSources = [...new Set(cases.filter((c) => c.area === area).flatMap(sourcesFor))]
  lines.push(`## ${area}`, '', '相关源码 ' + areaSources.map((p) => '`' + p + '`').join('，'), '', '| 编号 | 角色与页面 | 操作 | 预期 | 优先级 | 测试关联 |', '| --- | --- | --- | --- | --- | --- |')
  for (const c of cases.filter((item) => item.area === area)) {
    const refs = c.tests.length ? c.tests.map((t) => `${t.kind}${t.scope === 'partial' ? ' 部分验证' : ''} \`${t.file}\``).join('，') : '待自动化或人工验收'
    const esc = (s) => String(s).replaceAll('|', '\\|').replaceAll('\n', ' ')
    lines.push('| ' + [c.id + ' ' + c.title, c.role + ' / ' + c.screen, c.action, c.expected, c.priority, refs].map(esc).join(' | ') + ' |')
  }
  lines.push('')
}
const result = lines.join('\n') + '\n'
if (process.argv.includes('--write')) {
  writeFileSync(resolve(root, outputPath), result)
} else if (!existsSync(resolve(root, outputPath)) || read(outputPath) !== result) {
  process.stderr.write('验收清单已过期，请运行 npm run acceptance:generate\n')
  process.exit(1)
}
process.stdout.write(`验收目录通过，${cases.length} 个场景，${screens.length} 个页面类型\n`)
