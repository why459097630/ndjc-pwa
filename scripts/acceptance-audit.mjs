import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const read = (p) => readFileSync(p, 'utf8')
const cases = JSON.parse(read('tests/acceptance/catalog.json'))
const sources = JSON.parse(read('tests/acceptance/source-map.json'))
const errors = []
const specs = readdirSync('tests/e2e', { recursive: true }).filter((p) => p.endsWith('.spec.ts'))
const tags = new Map()
for (const spec of specs) {
  const path = join('tests/e2e', spec)
  for (const m of read(path).matchAll(/@([A-Z]+-\d{2,})\b/g)) {
    if (!tags.has(m[1])) tags.set(m[1], new Set())
    tags.get(m[1]).add(path)
  }
}
for (const [id] of tags) if (!cases.some((c) => c.id === id)) errors.push(`未知编号 ${id}`)
for (const c of cases) {
  const paths = sources['@' + c.id.split('-')[0]] || sources[c.screen]
  if (!paths?.length || paths.some((p) => !existsSync(p))) errors.push(`源码定位错误 ${c.id}`)
  for (const t of c.tests.filter((t) => ['unit', 'integration', 'db'].includes(t.kind))) {
    if (!existsSync(t.file) || !new RegExp('@' + c.id + '\\b').test(read(t.file))) {
      errors.push(`Node 测试标记缺失 ${c.id} ${t.file}`)
    }
  }
  for (const t of c.tests.filter((t) => t.kind === 'e2e')) {
    if (!tags.get(c.id)?.has(t.file)) errors.push(`浏览器标记缺失 ${c.id} ${t.file}`)
  }
  if (tags.has(c.id) && !c.tests.some((t) => t.kind === 'e2e' && tags.get(c.id).has(t.file))) {
    errors.push(`浏览器测试未关联 ${c.id}`)
  }
}
const full = cases.filter((c) => c.tests.some((t) => t.kind === 'e2e' && t.scope !== 'partial')).length
const other = cases.filter((c) => !c.tests.some((t) => t.kind === 'e2e' && t.scope !== 'partial') &&
  c.tests.some((t) => t.kind !== 'e2e' && t.scope === 'scenario')).length
const partial = cases.filter((c) => c.tests.length && !c.tests.some((t) => t.scope !== 'partial')).length
const missing = cases.filter((c) => !c.tests.length).length
console.log(JSON.stringify({ total: cases.length, browserScenario: full, otherScenario: other, partial, unlinked: missing, errors }, null, 2))
if (errors.length) process.exitCode = 1
