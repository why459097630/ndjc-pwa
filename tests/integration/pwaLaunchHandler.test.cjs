const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function loadHandler(window) {
  const source = ts.transpileModule(readFileSync('src/pwa/pwaLaunchHandler.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS }
  }).outputText
  const exports = {}
  vm.runInNewContext(source, { exports, window, URL, URLSearchParams,
    require: () => ({ recordShowcaseBootEvent() {} }) })
  return exports
}

const home = 'https://example.test/pwa/store_1'
const isPush = params => params.has('push_type')

test('icon launches retain the current document and explicit links keep their route', () => {
  const { resolvePwaLaunchAction: resolve } = loadHandler({})
  assert.equal(resolve(home, home + '?screen=Chat', isPush).kind, 'focus')
  assert.equal(resolve(home + '?push_type=chat&conversation_id=1', home, isPush).kind, 'push')
  assert.equal(resolve(home + '?payment_return=1', home, isPush).kind, 'navigate')
  assert.equal(resolve('https://evil.test/pwa/store_1', home, isPush).kind, 'ignore')
  assert.equal(resolve('https://example.test/pwa/store_12', home, isPush).kind, 'ignore')
})

test('launch queue forwards pushes and navigates only for explicit links', () => {
  let consumer
  const navigations = []
  const pushes = []
  const window = {
    location: { href: home, assign: url => navigations.push(url) },
    launchQueue: { setConsumer: fn => { consumer = fn } }
  }
  loadHandler(window).installPwaLaunchHandler(isPush, search => pushes.push(search))
  consumer({ targetURL: home })
  consumer({ targetURL: home })
  consumer({ targetURL: home + '?push_type=chat' })
  consumer({ targetURL: home + '?payment_return=1' })
  assert.deepEqual(pushes, ['?push_type=chat'])
  assert.deepEqual(navigations, [home + '?payment_return=1'])
})
