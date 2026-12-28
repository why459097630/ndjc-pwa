const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function compile(file, globals = {}) {
  const exports = {}
  const source = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS }
  }).outputText
  vm.runInNewContext(source, { exports, ...globals })
  return exports
}

test('each document tracks its own background duration and reconnect state', () => {
  let now = 1000
  const events = []
  const globals = () => ({
    Date: { now: () => now },
    window: { dispatchEvent: event => events.push(event) },
    document: { visibilityState: 'visible' },
    navigator: { onLine: true },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail } }
  })
  const a = compile('src/pwa/showcaseAppLifecycle.ts', globals())
  const b = compile('src/pwa/showcaseAppLifecycle.ts', globals())
  a.dispatchShowcaseAppLifecycleEvent('app-start')
  a.dispatchShowcaseAppLifecycleEvent('background')
  now += 20_000
  b.dispatchShowcaseAppLifecycleEvent('app-start')
  b.dispatchShowcaseAppLifecycleEvent('foreground')
  a.dispatchShowcaseAppLifecycleEvent('background')
  now += 40_000
  const resumed = a.dispatchShowcaseAppLifecycleEvent('foreground')
  assert.equal(resumed.backgroundDurationMs, 60_000)
  assert.equal(resumed.shouldRecoverFromBackground, true)
  assert.equal(b.readShowcaseAppLifecycleSnapshot().lastPhase, 'foreground')
  assert.equal(a.dispatchShowcaseAppLifecycleEvent('foreground').shouldRecoverFromBackground, false)
  a.recordShowcaseOnlineState(false)
  assert.equal(a.readShowcaseAppLifecycleSnapshot().lastOfflineAt, now)
  assert.ok(events.length > 0)
})

test('resume policy distinguishes lists, chat-owned refresh and draft screens', () => {
  const p = compile('src/features/feature-showcase-web/view-model/showcaseRefreshPolicy.ts')
  assert.equal(p.shouldRefreshShowcaseOnResume('Home', 59_999), false)
  assert.equal(p.shouldRefreshShowcaseOnResume('Home', 60_000), true)
  assert.equal(p.shouldRefreshShowcaseOnResume('AdminAppointmentManager', 30_000), true)
  assert.equal(p.shouldRefreshShowcaseOnResume('Chat', 600_000), false)
  assert.equal(p.shouldRefreshShowcaseOnResume('AdminBookingSettings', 59_999), false)
  assert.equal(p.shouldRefreshShowcaseOnResume('AdminBookingSettings', 60_000), true)
  assert.equal(p.shouldRefreshShowcaseOnResume('AdminEmployeeManager', 60_000), true)
  assert.equal(p.shouldRefreshShowcaseOnResume('Home', NaN), false)
})
