const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function loadDiagnostics(browser, resources = []) {
  const source = fs.readFileSync('src/pwa/showcaseBootDiagnostics.ts', 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const marks = []
  const performance = {
    mark(name) { const entry = { name, startTime: marks.length + 10 }; marks.push(entry); return entry },
    getEntriesByName(name) { return marks.filter(entry => entry.name === name) },
    getEntriesByType(type) {
      if (type === 'resource') return resources
      if (type === 'mark') return marks
      if (type === 'paint') return [{ name: 'first-contentful-paint', startTime: 42 }]
      if (type === 'navigation') return [{ type: 'reload', responseStart: 10, responseEnd: 20, domContentLoadedEventEnd: 30 }]
      return []
    }
  }
  const exports = {}
  const window = browser ? { location: { search: '' }, dispatchEvent() {} } : undefined
  vm.runInNewContext(code, { exports, window, performance, URL, URLSearchParams, CustomEvent: class {} })
  return exports
}

test('startup marks are safe on the server and deduplicated in the browser', () => {
  const server = loadDiagnostics(false)
  assert.doesNotThrow(() => server.markShowcaseBoot('react-ready'))
  const diagnostics = loadDiagnostics(true)
  diagnostics.markShowcaseBoot('react-ready')
  diagnostics.markShowcaseBoot('react-ready')
  diagnostics.markShowcaseBoot('controls-ready')
  const report = diagnostics.formatShowcaseBootReport([75, 120])
  assert.equal((report.match(/react-ready:/g) || []).length, 1)
  assert.match(report, /first-contentful-paint: 42/)
  assert.match(report, /Navigation type: reload/)
  assert.match(report, /Long tasks: 2, longest: 120/)
  assert.doesNotMatch(report, /https?:|store_id|token/)
})

function runEarlyScript({ search = '', pathname = '/pwa/store_123', saved = false, storageFails = false, trace = new Map() } = {}) {
  const source = fs.readFileSync('src/pwa/showcaseBootEarlyScript.ts', 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports })
  const events = {}
  const marks = []
  const storageKeys = []
  const document = { visibilityState: 'visible', addEventListener(name, fn) { events['document:' + name] = fn } }
  const window = { addEventListener(name, fn) { events[name] = fn } }
  const performance = { mark(name) { marks.push(name) }, now() { return 123 }, setResourceTimingBufferSize() {} }
  const localStorage = { getItem(key) {
    if (storageFails) throw new Error('blocked')
    storageKeys.push(key)
    return saved ? '1' : null
  } }
  vm.runInNewContext(exports.showcaseBootEarlyScript, {
    window, document, performance, localStorage, URLSearchParams, location: { search, pathname },
    sessionStorage: { getItem: key => trace.get(key), setItem: (key, value) => trace.set(key, value), removeItem: key => trace.delete(key) }
  })
  return { window, document, events, marks, storageKeys }
}

test('early startup tracing is opt-in and survives blocked storage', () => {
  const disabled = runEarlyScript()
  assert.deepEqual(disabled.marks, ['ndjc.boot.html-parsed'])
  assert.equal(disabled.window.__ndjcBootEarly, undefined)
  const blocked = runEarlyScript({ storageFails: true })
  assert.equal(blocked.window.__ndjcBootEarly, undefined)
  const query = runEarlyScript({ search: '?ndjc_boot_debug=1', storageFails: true })
  assert.equal(query.window.__ndjcBootEarly.events[0].name, 'html-script')
  const saved = runEarlyScript({ saved: true })
  assert.deepEqual(saved.storageKeys, ['ndjc:boot-diagnostics:store_123'])
  assert.equal(saved.window.__ndjcBootEarly.events[1].name, 'initial-visible')
})

test('early startup tracing leaves non-store routes untouched', () => {
  for (const pathname of ['/', '/privacy/store_123', '/pwa/store_123/manifest.webmanifest']) {
    const boot = runEarlyScript({ pathname, search: '?ndjc_boot_debug=1', saved: true })
    assert.deepEqual(boot.marks, [])
    assert.deepEqual(boot.storageKeys, [])
    assert.equal(boot.window.__ndjcBootEarly, undefined)
  }
})

test('opt-in tracing distinguishes app reloads from previous document lifecycle', () => {
  const trace = new Map()
  const first = runEarlyScript({ saved: true, trace })
  first.window.__ndjcBootEarly.record('launch-queue')
  first.window.__ndjcBootEarly.record('app-update-reload')
  first.events.pagehide()
  const next = runEarlyScript({ saved: true, trace })
  const names = Array.from(next.window.__ndjcBootEarly.previous, event => event.name)
  assert.ok(names.includes('launch-queue'))
  assert.ok(names.includes('app-update-reload'))
  assert.ok(names.includes('pagehide'))
  assert.equal(trace.size, 0)
})

test('early tracing records visibility and script failures without URLs', () => {
  const boot = runEarlyScript({ search: '?ndjc_boot_debug=1' })
  boot.document.visibilityState = 'hidden'
  boot.events['document:visibilitychange']()
  boot.events.pageshow({ persisted: true })
  boot.events.error({ target: { tagName: 'SCRIPT', src: 'https://example.test/private.js' } })
  boot.events.error({ target: { tagName: 'IMG' } })
  const state = boot.window.__ndjcBootEarly
  assert.equal(state.scriptErrors, 1)
  assert.equal(state.events[2].name, 'hidden')
  assert.equal(state.events[3].name, 'pageshow-restored')
  assert.doesNotMatch(JSON.stringify(state), /example|private|store_123/)
})

test('report summarizes Next script timings without exposing resource URLs', () => {
  const diagnostics = loadDiagnostics(true, [
    { name: 'https://example.test/_next/static/chunks/private.js?token=secret', responseEnd: 31000, duration: 29000, transferSize: 1234 },
    { name: 'https://example.test/_next/static/chunks/other.js', responseEnd: 4000, duration: 500, transferSize: 0 },
    { name: 'https://example.test/api/private', responseEnd: 99000, duration: 99000, transferSize: 9999 }
  ])
  const report = diagnostics.formatShowcaseBootReport()
  assert.match(report, /Next JS resources: 2/)
  assert.match(report, /Next JS last response end: 31000/)
  assert.match(report, /Next JS longest fetch: 29000/)
  assert.match(report, /Next JS transfer bytes: 1234/)
  assert.doesNotMatch(report, /example|private|secret|https|token/)
})
