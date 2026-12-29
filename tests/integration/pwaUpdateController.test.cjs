const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

test('service worker takeover reloads only after this tab requests activation', async () => {
  const handlers = new Map()
  let reloads = 0
  const serviceWorker = {
    addEventListener: (name, fn) => handlers.set(name, fn),
    removeEventListener: name => handlers.delete(name)
  }
  const storage = new Map()
  const window = {
    location: { reload: () => reloads++ },
    sessionStorage: { setItem: (k,v) => storage.set(k,v), getItem: k => storage.get(k), removeItem: k => storage.delete(k) },
    setTimeout: () => 1, clearTimeout: () => {}
  }
  let update
  const worker = { waiting: {} }
  const exports = {}
  const source = ts.transpileModule(readFileSync('src/pwa/pwaUpdateController.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS }
  }).outputText
  vm.runInNewContext(source, {
    exports, window, navigator: { serviceWorker }, Date, console,
    require: name => name === './showcaseBootDiagnostics' ? { recordShowcaseBootEvent() {} } : ({
      registerServiceWorker: async options => { update = options.onUpdateAvailable; return worker },
      checkServiceWorkerForUpdate: async () => worker,
      activateWaitingServiceWorker: () => true
    })
  })
  const controller = exports.createPwaUpdateController()
  controller.onAppStart()
  await Promise.resolve()
  handlers.get('controllerchange')()
  assert.equal(reloads, 0)
  update(worker)
  controller.activate()
  handlers.get('controllerchange')()
  assert.equal(reloads, 1)
  handlers.get('controllerchange')()
  assert.equal(reloads, 1)
  controller.dispose()
})
