import { readFileSync } from 'node:fs'

const query = process.argv[2]?.replaceAll('\\', '/').replace(/^\.\//, '')
if (!query) {
  process.stderr.write('请提供仓库相对路径或场景编号\n')
  process.exit(1)
}
const cases = JSON.parse(readFileSync('tests/acceptance/catalog.json', 'utf8'))
const map = JSON.parse(readFileSync('tests/acceptance/source-map.json', 'utf8'))
const shared = map['@SHARED'] || []
const found = cases.filter((c) => {
  if (c.id.toLowerCase() === query.toLowerCase()) return true
  const paths = [...shared, ...(map['@' + c.id.split('-')[0]] || map[c.screen] || []), ...c.tests.map((t) => t.file), ...c.related]
  return paths.some((p) => p === query || (p.endsWith('/') && query.startsWith(p)))
})
for (const c of found) {
  process.stdout.write(`${c.id} [${c.method}] ${c.title}\n  操作 ${c.action}\n  预期 ${c.expected}\n`)
  for (const t of c.tests) process.stdout.write(`  ${t.kind} ${t.file}${t.scope === 'partial' ? '（部分验证）' : ''}\n`)
  if (!c.tests.length) process.stdout.write('  待自动化或人工验收\n')
}
if (!found.length) {
  process.stderr.write('未找到关联场景，请检查源码定位或补充目录\n')
  process.exitCode = 1
}
