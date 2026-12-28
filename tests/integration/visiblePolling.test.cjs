const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

test('visible polling stops in background, resumes and detaches on disposal', () => {
  const handlers = new Map()
  const document = {
    visibilityState: 'visible',
    addEventListener: (name, fn) => handlers.set(name, fn),
    removeEventListener: name => handlers.delete(name)
  }
  const exports = {}
  const source = ts.transpileModule(readFileSync('src/features/feature-showcase-web/view-model/showcaseStartupTasks.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS }
  }).outputText
  vm.runInNewContext(source, { exports, document })
  const calls = []
  const dispose = exports.installShowcaseVisiblePolling({
    refresh: () => calls.push('refresh'), start: () => calls.push('start'), stop: () => calls.push('stop')
  })
  document.visibilityState = 'hidden'
  handlers.get('visibilitychange')()
  document.visibilityState = 'visible'
  handlers.get('visibilitychange')()
  dispose()
  assert.deepEqual(calls, ['refresh', 'start', 'stop', 'refresh', 'start', 'stop'])
  assert.equal(handlers.size, 0)
})
