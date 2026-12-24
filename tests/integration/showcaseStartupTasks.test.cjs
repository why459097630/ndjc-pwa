const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function environment(withIdle = true) {
  let next = 0
  const frames = new Map(), idle = new Map(), timers = new Map()
  const listeners = new Set()
  const window = {
    requestAnimationFrame: fn => { frames.set(++next, fn); return next },
    cancelAnimationFrame: id => frames.delete(id),
    setTimeout: fn => { timers.set(++next, fn); return next },
    clearTimeout: id => timers.delete(id)
  }
  if (withIdle) {
    window.requestIdleCallback = fn => { idle.set(++next, fn); return next }
    window.cancelIdleCallback = id => idle.delete(id)
  }
  const document = {
    visibilityState: 'visible',
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn)
  }
  const source = fs.readFileSync('src/features/feature-showcase-web/view-model/showcaseStartupTasks.ts', 'utf8')
  const exports = {}
  vm.runInNewContext(ts.transpile(source, { module: ts.ModuleKind.CommonJS }), { exports, window, document })
  const flush = map => { const callbacks = [...map.values()]; map.clear(); callbacks.forEach(fn => fn()) }
  return { exports, frames, idle, timers, document, listeners, flush }
}

test('maintenance waits for paint and idle and can be cancelled', () => {
  const env = environment()
  let count = 0
  const cancel = env.exports.scheduleShowcaseStartupMaintenance(() => count++)
  assert.equal(count, 0)
  env.flush(env.frames)
  assert.equal(env.idle.size, 0)
  env.flush(env.frames)
  assert.equal(env.idle.size, 1)
  cancel()
  env.flush(env.idle)
  assert.equal(count, 0)
})

test('maintenance falls back to a timer without idle support', () => {
  const env = environment(false)
  let count = 0
  env.exports.scheduleShowcaseStartupMaintenance(() => count++)
  env.flush(env.frames)
  env.flush(env.frames)
  assert.equal(count, 0)
  env.flush(env.timers)
  assert.equal(count, 1)
})

test('polling stops while hidden, resumes on visibility and cleans up', () => {
  const env = environment()
  const calls = []
  const dispose = env.exports.installShowcaseVisiblePolling({
    refresh: () => calls.push('refresh'), start: () => calls.push('start'), stop: () => calls.push('stop')
  })
  env.document.visibilityState = 'hidden'
  env.listeners.forEach(fn => fn())
  env.document.visibilityState = 'visible'
  env.listeners.forEach(fn => fn())
  dispose()
  assert.deepEqual(calls, ['refresh', 'start', 'stop', 'refresh', 'start', 'stop'])
  assert.equal(env.listeners.size, 0)
})
