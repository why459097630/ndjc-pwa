const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function loadDiagnostics(browser) {
  const source = fs.readFileSync('src/pwa/showcaseBootDiagnostics.ts', 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const marks = []
  const performance = {
    mark(name) { const entry = { name, startTime: marks.length + 10 }; marks.push(entry); return entry },
    getEntriesByName(name) { return marks.filter(entry => entry.name === name) },
    getEntriesByType(type) {
      if (type === 'mark') return marks
      if (type === 'paint') return [{ name: 'first-contentful-paint', startTime: 42 }]
      if (type === 'navigation') return [{ responseStart: 10, responseEnd: 20, domContentLoadedEventEnd: 30 }]
      return []
    }
  }
  const exports = {}
  const window = browser ? { location: { search: '' }, dispatchEvent() {} } : undefined
  vm.runInNewContext(code, { exports, window, performance, URLSearchParams, CustomEvent: class {} })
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
  assert.match(report, /Long tasks: 2, longest: 120/)
  assert.doesNotMatch(report, /https?:|store_id|token/)
})
