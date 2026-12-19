import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function buildReport(cases, results) {
  const byId = new Map()
  const errors = []
  function visit(suite) {
    for (const spec of suite.specs || []) {
      const ids = [...(spec.title || '').matchAll(/@([A-Z]+-\d{2,})\b/g)].map((m) => m[1])
      for (const id of ids) {
        if (!cases.some((c) => c.id === id)) errors.push(`未知场景 ${id}`)
        const runs = byId.get(id) || []
        for (const test of spec.tests || []) {
          const last = test.results?.at(-1)
          runs.push({ project: test.projectName, status: last?.status || 'not-run', expected: test.expectedStatus, outcome: test.status })
        }
        byId.set(id, runs)
      }
    }
    for (const child of suite.suites || []) visit(child)
  }
  if (results) for (const suite of results.suites || []) visit(suite)
  const rows = cases.map((c) => {
    const runs = byId.get(c.id) || []
    let status = '待人工验收'
    if (c.tests.length) status = '已关联，未读取运行结果'
    if (c.tests.some((t) => t.kind === 'e2e')) {
      const projects = new Set(runs.map((r) => r.project))
      const failed = runs.some((r) => r.status === 'failed' || r.status === 'timedOut' || r.status === 'interrupted' || r.outcome === 'unexpected' || r.outcome === 'flaky')
      const complete = ['desktop', 'mobile'].every((p) => projects.has(p)) &&
        runs.every((r) => r.status === 'passed' && r.expected === 'passed' && r.outcome === 'expected')
      status = failed ? '浏览器失败或不稳定' : complete ? '浏览器通过' : '浏览器未完整执行'
    }
    return { id: c.id, title: c.title, status, partial: (c.tests.some((t) => t.kind === 'e2e') ? c.tests.filter((t) => t.kind === 'e2e') : c.tests).some((t) => t.scope === 'partial') }
  })
  const counts = Object.fromEntries([...new Set(rows.map((r) => r.status))].map((s) => [s, rows.filter((r) => r.status === s).length]))
  const lines = ['# NDJC 验收结果', '', results ? `浏览器运行开始时间 ${results.stats?.startTime || '未知'}` : '尚无浏览器运行结果。', '',
    ...Object.entries(counts).map(([s, n]) => `- ${s} ${n} 项`), '',
    '浏览器结果仅代表模拟云端的桌面与手机视口测试。部分验证和人工场景仍需按清单验收。', '',
    '| 场景 | 状态 |', '| --- | --- |',
    ...rows.map((r) => `| ${r.id} ${r.title} | ${r.status}${r.partial ? '（关联测试仅覆盖部分逻辑）' : ''} |`), '',
    ...(errors.length ? ['## 目录错误', '', ...errors.map((e) => `- ${e}`), ''] : [])]
  return { rows, errors, markdown: lines.join('\n') + '\n' }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const cases = JSON.parse(readFileSync('tests/acceptance/catalog.json', 'utf8'))
  const input = '.cache/acceptance/playwright.json'
  const results = existsSync(input) ? JSON.parse(readFileSync(input, 'utf8')) : null
  const report = buildReport(cases, results)
  const output = '.cache/acceptance/summary.md'
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, report.markdown)
  process.stdout.write(`验收报告已写入 ${output}\n`)
  const incomplete = report.rows.some((r) => r.status.startsWith('浏览器') && r.status !== '浏览器通过')
  if (report.errors.length || (process.argv.includes('--require-results') && (!results || incomplete || results.errors?.length))) process.exitCode = 1
}
