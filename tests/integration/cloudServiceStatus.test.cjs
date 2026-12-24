const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
function load(file, imports = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS }
  }).outputText
  const mod = { exports: {} }
  vm.runInNewContext(code, { module: mod, exports: mod.exports, Date, URL,
    require: name => { if (!(name in imports)) throw Error(name); return imports[name] } })
  return mod.exports
}
const domain = load('src/features/feature-showcase-web/cloudRenewalDomain.ts')
const { cloudDaysRemainingLabel, buildCloudServiceStatusCard } = load(
  'src/features/feature-showcase-web/cloudServiceStatus.ts', { './cloudRenewalDomain': domain })
const now = Date.parse('2027-01-01T12:00:00Z')
test('remaining days use elapsed 24-hour periods rounded up', () => {
  for (const [offset, expected] of [[-1, 'Expired'], [0, 'Expired'], [1, '1 day left'],
    [86400000, '1 day left'], [86400001, '2 days left'], [11.5 * 86400000, '12 days left']]) {
    assert.equal(cloudDaysRemainingLabel(new Date(now + offset).toISOString(), now), expected)
  }
  assert.equal(cloudDaysRemainingLabel(null, now), '')
  assert.equal(cloudDaysRemainingLabel('invalid', now), '')
})
test('shared card labels reflect expiry, deletion and writability', () => {
  const input = { storeId: 'store', serviceStatus: 'active', serviceEndAt: new Date(now + 1000).toISOString(), deleteAt: null }
  const active = buildCloudServiceStatusCard(input, now)
  assert.equal(active.statusLabel, 'Cloud Active')
  assert.equal(active.daysRemainingLabel, '1 day left')
  assert.equal(active.statusTone, 'active')
  assert.equal(buildCloudServiceStatusCard({ ...input, serviceEndAt: new Date(now).toISOString() }, now).statusLabel, 'Read only')
  assert.equal(buildCloudServiceStatusCard({ ...input, canWrite: false }, now).statusTone, 'warning')
  const deleted = buildCloudServiceStatusCard({ ...input, deleteAt: new Date(now).toISOString() }, now)
  assert.equal(deleted.statusLabel, 'Unavailable')
  assert.equal(deleted.daysRemainingLabel, '')
})
