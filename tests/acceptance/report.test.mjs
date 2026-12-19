import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReport } from '../../scripts/acceptance-report.mjs'

const cases = [
  { id: 'HOME-01', title: '首页', tests: [{ kind: 'e2e' }] },
  { id: 'CHAT-01', title: '聊天', tests: [{ kind: 'unit', scope: 'partial' }] },
  { id: 'PAY-01', title: '收款', tests: [] }
]
const run = (project, status = 'passed', outcome = 'expected') => ({
  projectName: project, expectedStatus: 'passed', status: outcome, results: [{ status }]
})
test('reports only complete browser runs as passed', () => {
  const results = { suites: [{ suites: [{ specs: [{ title: '首页 @HOME-01', tests: [run('desktop'), run('mobile')] }] }] }] }
  const report = buildReport(cases, results)
  assert.deepEqual(report.rows.map((r) => r.status), ['浏览器通过', '已关联，未读取运行结果', '待人工验收'])
  assert.equal(report.rows[1].partial, true)
})
test('distinguishes missing, failing and unknown browser cases', () => {
  const partial = buildReport(cases, { suites: [{ specs: [{ title: '@HOME-01', tests: [run('desktop')] }] }] })
  assert.equal(partial.rows[0].status, '浏览器未完整执行')
  const failed = buildReport(cases, { suites: [{ specs: [
    { title: '@HOME-01', tests: [run('desktop', 'failed', 'unexpected')] },
    { title: '@MISSING-01', tests: [] }
  ] }] })
  assert.equal(failed.rows[0].status, '浏览器失败或不稳定')
  assert.equal(failed.errors.length, 1)
  assert.equal(buildReport(cases, null).rows[0].status, '浏览器未完整执行')
})

test('reports scoped Node results and detects missing or failed runs', () => {
  const cases = [{ id: 'CHAT-01', title: '聊天', tests: [
    { kind: 'db', file: 'tests/integration/chat.test.cjs', scope: 'partial' }
  ] }]
  const result = { file: 'tests/integration/chat.test.cjs', name: 'check @CHAT-01', status: 'passed' }
  assert.equal(buildReport(cases, null, [result]).rows[0].status, '关联测试通过')
  assert.equal(buildReport(cases, null, []).rows[0].status, '关联测试未完整执行')
  assert.equal(buildReport(cases, null, [{ ...result, status: 'failed' }]).rows[0].status, '关联测试失败')
  assert.equal(buildReport(cases, null, [result]).rows[0].partial, true)
})
