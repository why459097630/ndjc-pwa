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
const { isPayPalApprovalUrl, estimateRenewalEnd, renewalTimeState, bestValueRenewalPeriod } = moduleObject.exports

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


test('renewal copy uses actual time and the lowest daily rate', () => {
  const now = Date.parse('2026-12-18T00:00:00Z')
  assert.equal(renewalTimeState(null, now).daysLeft, null)
  assert.equal(renewalTimeState('2026-12-17T00:00:00Z', now).startsFromNow, true)
  assert.equal(renewalTimeState('2026-12-18T01:00:00Z', now).daysLeft, 1)
  assert.equal(renewalTimeState('2026-12-20T00:00:00Z', now).daysLeft, 2)
  assert.equal(bestValueRenewalPeriod([{ id: 'a', days: 30, amountCents: 4900 },
    { id: 'b', days: 90, amountCents: 13900 }, { id: 'c', days: 180, amountCents: 26900 }]), 'c')
  assert.equal(bestValueRenewalPeriod([{ id: 'a', days: 30, amountCents: 3000 },
    { id: 'b', days: 60, amountCents: 6000 }]), null)
})

test('only explicit paid failure may show renewal failure; legacy review status is unverified', () => {
  const { renewalCheckoutState, renewalCheckoutMessage } = moduleObject.exports
  assert.equal(renewalCheckoutState({ status: 'manual_review_required' }), 'verification_pending')
  assert.match(renewalCheckoutMessage('verification_pending'), /not been verified/)
  assert.equal(renewalCheckoutState({ status: 'manual_review_required', checkoutState: 'closed_unpaid' }), 'closed_unpaid')
  assert.equal(renewalCheckoutMessage('closed_unpaid'), null)
  assert.match(renewalCheckoutMessage(renewalCheckoutState({status:'manual_review_required', checkoutState:'renewal_failed'})), /Renewal failed/)
})
