const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

test('appointment cache separates identities and retains complete booking fields', () => {
  const source = fs.readFileSync('src/features/feature-showcase-web/view-model/showcaseViewModelUtils.ts', 'utf8')
  const fragment = source.slice(source.indexOf('export function appointmentsStorageKey('),
    source.indexOf('export function appointmentStatusAlertSeenStorageKey('))
  const values = new Map(), exports = {}
  vm.runInNewContext(ts.transpile(fragment, { module: ts.ModuleKind.CommonJS }), {
    exports, normalizeStoreId: x => x,
    readJson: (key, fallback) => values.get(key) ?? fallback,
    writeJson: (key, value) => values.set(key, value)
  })
  const booking = { id: 'a', storeId: 's', clientId: 'c', employeeId: 'e', bookingDurationMinutes: 60, deposit: { amount: 10 } }
  exports.saveAppointmentsToStorage('s', [booking], 'merchant:m')
  assert.equal(exports.loadAppointmentsFromStorage('s', 'client:c').length, 0)
  exports.saveAppointmentsToStorage('s', [booking], 'client:c')
  assert.equal(exports.loadAppointmentsFromStorage('s', 'client:c')[0].employeeId, 'e')
  assert.equal(exports.loadAppointmentsFromStorage('s', 'client:other').length, 0)
  assert.equal(exports.loadAppointmentsFromStorage('s', 'merchant:other').length, 0)
  assert.equal(exports.loadAppointmentsFromStorage('s', null).length, 0)
})

test('merchant cache refreshes legacy assignments without employee names', () => {
  const source = fs.readFileSync('src/features/feature-showcase-web/view-model/showcaseViewModelUtils.ts', 'utf8')
  const fragment = source.slice(source.indexOf('export function appointmentsStorageKey('),
    source.indexOf('export function appointmentStatusAlertSeenStorageKey('))
  const values = new Map(), exports = {}
  vm.runInNewContext(ts.transpile(fragment, { module: ts.ModuleKind.CommonJS }), {
    exports, normalizeStoreId: x => x,
    readJson: (key, fallback) => values.get(key) ?? fallback,
    writeJson: (key, value) => values.set(key, value)
  })
  const booking = { id: 'a', storeId: 's', clientId: 'c', employeeId: 'e' }
  exports.saveAppointmentsToStorage('s', [booking], 'merchant:m')
  assert.equal(exports.loadAppointmentsFromStorage('s', 'merchant:m').length, 0)
  exports.saveAppointmentsToStorage('s', [{ ...booking, employeeName: 'Max' }], 'merchant:m')
  assert.equal(exports.loadAppointmentsFromStorage('s', 'merchant:m')[0].employeeName, 'Max')
})
