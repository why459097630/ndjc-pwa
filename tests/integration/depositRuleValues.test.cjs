const { test } = require('node:test')
const assert = require('node:assert/strict')

test('deposit input respects currency precision and percentage bounds', async () => {
  const { parseDepositRuleValue, previewDepositMinor } = await import('../../src/contracts/showcase-ui/bookingPayments.ts')
  assert.equal(parseDepositRuleValue('20.50', 'fixed', 'usd'), 2050)
  assert.equal(parseDepositRuleValue('20.50', 'fixed', 'jpy'), null)
  assert.equal(parseDepositRuleValue('100', 'percent', 'usd'), 100)
  for (const value of ['0', '101', '1.5', '', '-1']) assert.equal(parseDepositRuleValue(value, 'percent', 'usd'), null)
  assert.equal(previewDepositMinor(80, 'percent', 25, 'usd'), 2000)
  assert.equal(previewDepositMinor(99, 'percent', 50, 'jpy'), 50)
  assert.equal(previewDepositMinor(10, 'fixed', 1500, 'usd'), null)
})
