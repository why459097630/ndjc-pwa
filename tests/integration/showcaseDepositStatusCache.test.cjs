const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

test('deposit cache is scoped by store and merchant and excludes credentials', () => {
  const data = new Map()
  const window = { sessionStorage: { getItem: k => data.get(k), setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) } }
  const exports = {}
  const source = fs.readFileSync('src/features/feature-showcase-web/storage/showcaseDepositStatusCache.ts', 'utf8')
  vm.runInNewContext(ts.transpile(source, { module: ts.ModuleKind.CommonJS }), { exports, window })
  const scope = exports.depositStatusScope('store-a', 'user-a')
  assert.notEqual(scope, exports.depositStatusScope('store-b', 'user-a'))
  assert.notEqual(scope, exports.depositStatusScope('store-a', 'user-b'))
  assert.equal(exports.depositStatusScope('store-a', null), null)
  exports.writeDepositStatus(scope, { configured: true, connected: true, access_token: 'secret',
    settings: { enabled: true, currency: 'usd', cancel_notice_hours: 24 } })
  assert.equal(data.get(scope).includes('secret'), false)
  assert.equal(exports.readDepositStatus(scope).settings.enabled, true)
  assert.equal(exports.readDepositStatus(exports.depositStatusScope('store-a', 'user-b')), null)
  exports.removeDepositStatus(scope)
  assert.equal(exports.readDepositStatus(scope), null)
})
