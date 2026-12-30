const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function createWorker(status, current = true) {
  const calls = [], sends = [], deletes = []
  let handler
  const db = {
    rpc: async (name, args) => {
      calls.push([name, args])
      if (name === 'ndjc_claim_booking_reminders') return { data: [{ delivery_id: 'delivery', lease_id: 'lease' }] }
      if (name === 'ndjc_get_booking_reminder') return { data: current ? [{
        token: 'old-token', store_id: 'store', booking_id: 'booking',
        starts_at: '2030-01-01T10:00:00Z', lead_minutes: 60
      }] : [] }
      return { error: null }
    },
    from: table => ({ delete: () => ({
      eq(column, value) {
        deletes.push([table, column, value])
        return this
      },
      then(resolve) { resolve({ error: null }) }
    }) })
  }
  const source = fs.readFileSync('supabase/functions/booking_reminders/index.ts', 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(code, {
    exports: {}, Response, Request,
    Deno: { env: { get: () => 'configured' }, serve: fn => { handler = fn } },
    require: name => name.startsWith('npm:') ? { createClient: () => db } :
      name.includes('drainPushQueue') ? require('../../supabase/functions/_shared/drainPushQueue.ts') :
      name.includes('pushDeliveryPolicy') ? require('../../supabase/functions/_shared/pushDeliveryPolicy.ts') : {
      sendToPushDevice: async (...args) => { sends.push(args); return { ok: status === 201, status } }
    }
  })
  return { handler, calls, sends, deletes }
}

test('reminder worker sends only current bookings and removes only expired subscriptions', async () => {
  for (const [status, outcome] of [[201, 'sent'], [503, 'retry'], [404, 'dead'], [410, 'dead'], [400, 'dead']]) {
    const { handler, calls, sends, deletes } = createWorker(status)
    assert.equal((await handler(new Request('https://test', { method: 'POST' }))).status, 403)
    const response = await handler(new Request('https://test', {
      method: 'POST', headers: { 'x-ndjc-reminder-secret': 'a'.repeat(72) }
    }))
    assert.equal(response.status, 200)
    assert.equal(sends.length, 1)
    assert.equal(sends[0][4].appointment_id, 'booking')
    assert.equal(calls.find(([name]) => name === 'ndjc_finish_booking_reminder_status')[1].p_result, outcome)
    assert.deepEqual(deletes, [404, 410].includes(status) ? [
      ['push_devices', 'store_id', 'store'], ['push_devices', 'audience', 'appointment_client'],
      ['push_devices', 'token', 'old-token']
    ] : [])
  }
  const { handler, sends } = createWorker(201, false)
  await handler(new Request('https://test', {
    method: 'POST', headers: { 'x-ndjc-reminder-secret': 'a'.repeat(72) }
  }))
  assert.equal(sends.length, 0)
})
