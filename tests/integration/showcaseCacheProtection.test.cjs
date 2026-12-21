const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

test('maintenance preserves pending records in expired and over-limit stores', () => {
  const source = fs.readFileSync('src/features/feature-showcase-web/storage/showcaseLocalCacheMaintenance.ts', 'utf8')
  const values = new Map()
  const window = { localStorage: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
    key: index => [...values.keys()][index] ?? null,
    get length() { return values.size }
  } }
  const exports = {}
  vm.runInNewContext(ts.transpile(source, { module: ts.ModuleKind.CommonJS }), { exports, window })
  const old = Date.now() - 100 * 86400000
  const recent = Array.from({ length: 55 }, (_, i) => ({ storeId: 's' + i, updatedAt: Date.now() - i, value: [] }))
  for (const [key, state] of [['ndjc_showcase_models_dishes', 'Pending'], ['ndjc_showcase_models_appointments', 'pending']]) {
    values.set(key, JSON.stringify([...recent, { storeId: 'protected', updatedAt: old,
      value: [{ id: 'draft', dirty: true, syncState: state, updatedAt: old, createdAt: old }] }]))
  }
  exports.runShowcaseLocalCacheMaintenance('protected', { force: true })
  for (const key of ['ndjc_showcase_models_dishes', 'ndjc_showcase_models_appointments']) {
    const rows = JSON.parse(values.get(key))
    assert.equal(rows.length, 50)
    assert.equal(rows.find(row => row.storeId === 'protected').value[0].id, 'draft')
  }
})
