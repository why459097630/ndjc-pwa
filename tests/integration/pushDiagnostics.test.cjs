const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

function setup(overrides = {}) {
  const listeners = new Map(), records = [], shown = []
  const self = {
    location: { origin: 'https://app.example' },
    clients: { matchAll: async () => [] },
    registration: { showNotification: async (...args) => { shown.push(args) } },
    addEventListener: (name, fn) => listeners.set(name, fn)
  }
  const context = vm.createContext({ self, URL, setTimeout, clearTimeout,
    console: { log() {}, error() {}, warn() {} } })
  vm.runInContext(fs.readFileSync('public/sw.js', 'utf8'), context)
  context.ndjcRecordPushDiagnostic = async record => { records.push(record); return true }
  context.ndjcHasLocalNotificationAccess = async () => true
  context.ndjcHasMerchantPushAccess = async () => true
  context.ndjcShouldSuppressVisibleChatNotification = () => false
  Object.assign(context, overrides)
  async function push(data = {}) {
    let work
    listeners.get('push')({
      data: { text: () => JSON.stringify({ title: 'private title', body: 'private body',
        data: { store_id: 'store-a', push_type: 'chat_message', message_id: 'private-id', ...data } }) },
      waitUntil(promise) { work = promise }
    })
    await work
  }
  return { context, self, records, shown, listeners, push }
}

test('records receipt and accepted display without notification content or identifiers', async () => {
  const w = setup()
  await w.push()
  assert.deepEqual(w.records.map(r => r.phase), ['received', 'display-request-accepted'])
  assert.equal(w.records[0].trace, w.records[1].trace)
  assert.ok(w.records.every(r => r.version && r.storeId === 'store-a'))
  const report = JSON.stringify(w.records)
  for (const secret of ['private title', 'private body', 'private-id']) assert.ok(!report.includes(secret))
  assert.equal(w.shown.length, 1)
})

test('records each skip reason without displaying', async () => {
  for (const [overrides, reason] of [
    [{ ndjcHasLocalNotificationAccess: async (_, details) => { details.local = 'notifications-disabled'; return false } }, 'notifications-disabled'],
    [{ ndjcHasMerchantPushAccess: async (_, details) => { details.merchant = 'merchant-access-not-granted'; return false } }, 'merchant-access-not-granted'],
    [{ ndjcShouldSuppressVisibleChatNotification: () => true,
      ndjcHasVisibleChatWindow: async () => true }, 'visible-chat-conversation']
  ]) {
    const w = setup(overrides)
    await w.push()
    assert.equal(w.records.at(-1).phase, 'skipped')
    assert.equal(w.records.at(-1).reason, reason)
    assert.equal(w.shown.length, 0)
  }
})

test('distinguishes display failure from processing failure without saving error text', async () => {
  const w = setup()
  w.self.registration.showNotification = async () => { throw new TypeError('private error') }
  await w.push()
  assert.equal(w.records.at(-1).phase, 'display-failed')
  assert.equal(w.records.at(-1).errorName, 'TypeError')
  assert.equal(w.records.at(-1).reason, 'notification-options-or-type-error')
  assert.ok(!JSON.stringify(w.records).includes('private error'))
  const other = setup({ ndjcBroadcastToWindowClients: async () => { throw new Error('private error') } })
  await other.push()
  assert.equal(other.records.at(-1).phase, 'processing-failed')
  assert.equal(other.records.at(-1).reason, 'broadcast')
})

test('worker returns its active version over a message port', () => {
  const w = setup()
  let result
  w.listeners.get('message')({ data: { type: 'NDJC_PUSH_DIAGNOSTICS_VERSION' },
    ports: [{ postMessage(value) { result = value } }] })
  assert.equal(result.version, vm.runInContext('NDJC_SW_VERSION', w.context))
})

test('unavailable diagnostic storage never prevents notification display', async () => {
  const w = setup()
  delete w.context.ndjcRecordPushDiagnostic
  vm.runInContext('ndjcRecordPushDiagnostic = () => Promise.resolve(false)', w.context)
  await w.push()
  assert.equal(w.shown.length, 1)
})
