import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function buildReport(cases, results, nodeResults = null) {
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
    const nodeLinks = c.tests.filter((t) => ['unit', 'integration', 'db'].includes(t.kind))
    const nodeRuns = nodeLinks.map((t) => (nodeResults || []).filter((r) =>
      r.file === t.file && r.name.includes('@' + c.id)))
    const nodeFailed = nodeRuns.some((group) => group.some((r) => r.status === 'failed'))
    const nodeComplete = nodeRuns.every((group) => group.length && group.every((r) => r.status === 'passed'))
    let status = '待人工验收'
    if (c.tests.length) status = '已关联，未读取运行结果'
    if (c.tests.some((t) => t.kind === 'e2e')) {
      const projects = new Set(runs.map((r) => r.project))
      const failed = runs.some((r) => r.status === 'failed' || r.status === 'timedOut' || r.status === 'interrupted' || r.outcome === 'unexpected' || r.outcome === 'flaky')
      const complete = ['desktop', 'mobile'].every((p) => projects.has(p)) &&
        runs.every((r) => r.status === 'passed' && r.expected === 'passed' && r.outcome === 'expected')
      status = failed ? '浏览器失败或不稳定' : complete ? '浏览器通过' : '浏览器未完整执行'
    }
    if (nodeLinks.length && nodeResults && nodeFailed) status = '关联测试失败'
    else if (nodeLinks.length && !nodeComplete && nodeResults && status === '浏览器通过') status = '关联测试未完整执行'
    else if (!c.tests.some((t) => t.kind === 'e2e') && nodeLinks.length && nodeResults) {
      status = nodeComplete ? '关联测试通过' : '关联测试未完整执行'
    }
    const automated = c.tests.filter((t) => ['e2e', 'unit', 'integration', 'db'].includes(t.kind))
    const partial = automated.length > 0 && !automated.some((t) => t.scope !== 'partial')
    const coverage = !automated.length ? '未自动关联' : partial ? '部分验证' : '完整场景关联'
    return { id: c.id, title: c.title, status, partial, coverage }
  })
  const counts = Object.fromEntries([...new Set(rows.map((r) => r.status))].map((s) => [s, rows.filter((r) => r.status === s).length]))
  const coverageCounts = Object.fromEntries(['完整场景关联', '部分验证', '未自动关联'].map(
    (coverage) => [coverage, rows.filter((r) => r.coverage === coverage).length]))
  const lines = ['# NDJC 验收结果', '', results ? `浏览器运行开始时间 ${results.stats?.startTime || '未知'}` : '尚无浏览器运行结果。', '',
    ...Object.entries(counts).map(([s, n]) => `- ${s} ${n} 项`), '',
    '## 自动化覆盖范围', '',
    ...Object.entries(coverageCounts).map(([s, n]) => `- ${s} ${n} 项`), '',
    '完整场景关联需要同时满足运行通过。部分验证仍需按清单补验。', '',
    '## 逐项结果', '',
    '浏览器结果仅代表模拟云端的桌面与手机视口测试。Node 结果包括本地单元、集成及数据库测试。部分验证和人工场景仍需按清单验收。', '',
    '| 场景 | 状态 |', '| --- | --- |',
    ...rows.map((r) => `| ${r.id} ${r.title} | ${r.status}${r.partial ? '（关联测试仅覆盖部分逻辑）' : ''} |`), '',
    ...(errors.length ? ['## 目录错误', '', ...errors.map((e) => `- ${e}`), ''] : [])]
  return { rows, errors, coverageCounts, markdown: lines.join('\n') + '\n' }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const cases = JSON.parse(readFileSync('tests/acceptance/catalog.json', 'utf8'))
  const input = '.cache/acceptance/playwright.json'
  const results = existsSync(input) ? JSON.parse(readFileSync(input, 'utf8')) : null
  const nodeInput = '.cache/acceptance/node-results.jsonl'
  const nodeResults = existsSync(nodeInput)
    ? readFileSync(nodeInput, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
    : null
  const report = buildReport(cases, results, nodeResults)
  const output = '.cache/acceptance/summary.md'
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, report.markdown)
  process.stdout.write(`验收报告已写入 ${output}\n`)
  const incomplete = report.rows.some((r) =>
    ['浏览器失败或不稳定', '浏览器未完整执行', '关联测试失败', '关联测试未完整执行', '已关联，未读取运行结果'].includes(r.status))
  const incompleteCoverage = report.rows.some((r) => r.coverage !== '完整场景关联')
  if ((process.argv.includes('--require-complete') && (incompleteCoverage || !results || incomplete)) ||
      report.errors.length || (process.argv.includes('--require-results') && (!results || incomplete || results.errors?.length))) process.exitCode = 1
}
