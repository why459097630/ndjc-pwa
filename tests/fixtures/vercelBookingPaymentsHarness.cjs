const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

function createPaymentHarness(fetch, overrides = {}, storeMode = "test") {
  const env = {
    NODE_ENV: 'test', STRIPE_SECRET_KEY: 'sk_test_fixture',
    STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_fixture', NDJC_PWA_ORIGIN: 'https://pwa.example',
    APP_CLOUD_SUPABASE_URL: 'https://cloud.example',
    APP_CLOUD_SUPABASE_SERVICE_ROLE_KEY: 'service.fixture.jwt',
    NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY: 'anon-fixture', ...overrides
  }
  const guardedFetch = (url, ...args) => String(url).endsWith('/rpc/ndjc_stripe_store_mode')
    ? Promise.resolve(Response.json(storeMode)) : fetch(url, ...args)
  const cache = new Map()
  function load(name) {
    const file = path.isAbsolute(name) ? name : path.resolve('src/server/booking-payments', name + '.ts')
    if (cache.has(file)) return cache.get(file).exports
    const module = { exports: {} }
    cache.set(file, module)
    const source = fs.readFileSync(file, 'utf8')
    const js = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
    } }).outputText
    const resolve = id => id.startsWith('.') ? load(path.resolve(path.dirname(file), id + '.ts')) : require(id)
    new Function('require', 'module', 'exports', 'process', 'fetch', js)(
      resolve, module, module.exports, { env }, guardedFetch
    )
    return module.exports
  }
  return { load, env }
}
const json = value => Response.json(value)
module.exports = { createPaymentHarness, json }
