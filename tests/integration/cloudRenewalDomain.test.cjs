const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const file = 'src/features/feature-showcase-web/cloudRenewalDomain.ts'
const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS }
}).outputText
const moduleObject = { exports: {} }
vm.runInNewContext(code, { module: moduleObject, exports: moduleObject.exports, URL, Date })
const { isPayPalApprovalUrl, estimateRenewalEnd } = moduleObject.exports

test('renewal estimates use the later of expiry and now @CLOUD-02', () => {
  const now = Date.parse('2026-12-18T00:00:00Z')
  assert.equal(estimateRenewalEnd(null, 30, now), '2027-01-17T00:00:00.000Z')
  assert.equal(estimateRenewalEnd('2026-12-17T00:00:00Z', 30, now), '2027-01-17T00:00:00.000Z')
  assert.equal(estimateRenewalEnd('2026-12-28T00:00:00Z', 30, now), '2027-01-27T00:00:00.000Z')
})
test('only HTTPS PayPal approval links are accepted', () => {
  assert.equal(isPayPalApprovalUrl('https://www.sandbox.paypal.com/checkout'), true)
  for (const url of ['http://paypal.com', 'https://paypal.com.evil.test', 'https://paypal.com@evil.test', 'invalid']) {
    assert.equal(isPayPalApprovalUrl(url), false)
  }
})
