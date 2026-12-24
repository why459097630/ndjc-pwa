const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const source = fs.readFileSync('src/features/feature-showcase-web/storage/cloudRenewalPriceCache.ts', 'utf8')
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const storage = new Map()
const exportsObject = {}
vm.runInNewContext(code, { exports: exportsObject, window: { localStorage: {
  getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value)
} } })
const { cloudRenewalPriceScope: scope, parseCloudRenewalPrices: parse,
  readCloudRenewalPrices: read, writeCloudRenewalPrices: write } = exportsObject
const quote = { currency: 'USD', periods: [
  { id: '30d', days: 30, amountCents: 3900 }, { id: '90d', days: 90, amountCents: 9900 },
  { id: '180d', days: 180, amountCents: 17900 }
], store: { store_id: 'a', service_end_at: '2099-01-01' }, token: 'secret' }

test('prices are isolated by store and merchant and only display fields are persisted', () => {
  const a = scope('a', 'merchant')
  assert.equal(scope('a', null), null)
  assert.notEqual(a, scope('b', 'merchant'))
  assert.notEqual(a, scope('a', 'other'))
  assert.equal(read(a), null)
  assert.ok(write(a, quote))
  assert.equal(read(scope('b', 'merchant')), null)
  assert.equal(read(scope('a', 'other')), null)
  const stored = JSON.parse(storage.get(a))
  assert.deepEqual(Object.keys(stored).sort(), ['currency', 'periods'])
  assert.equal(read(a).periods[0].amountCents, 3900)
})

test('invalid or partial responses cannot replace successful prices', () => {
  const a = scope('a', 'merchant')
  write(a, quote)
  for (const value of [null, {}, { ...quote, currency: 'invalid' }, { ...quote, periods: [] },
    { ...quote, periods: [quote.periods[0], quote.periods[0], quote.periods[2]] },
    { ...quote, periods: quote.periods.map(p => ({ ...p, amountCents: -1 })) }]) {
    assert.equal(parse(value), null)
    assert.equal(write(a, value), null)
    assert.equal(read(a).periods[0].amountCents, 3900)
  }
  storage.set(a, '{bad')
  assert.equal(read(a), null)
})
