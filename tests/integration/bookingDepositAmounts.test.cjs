const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const source = fs.readFileSync('src/contracts/showcase-ui/bookingPayments.ts','utf8')
const moduleExports = {}
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  { exports: moduleExports, Number })
test('deposit amount parsing respects currency precision and bounds', () => {
  const { parseDepositAmount: parse, formatDepositAmount: format } = moduleExports
  assert.equal(parse('10.25','usd'), 1025)
  assert.equal(parse('100','jpy'), 100)
  assert.equal(parse('1.1','jpy'), null)
  for (const value of ['', '0', '-1', '1e3', '10.999', '999999999']) assert.equal(parse(value,'usd'), null)
  assert.equal(format(1025,'usd'), '10.25')
  assert.equal(format(100,'jpy'), '100')
})
