const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function worker(deliveries, sendResult) {
  const calls = []
  const sends = []
  let handler
  const db = {
    rpc: async (name, args) => {
      calls.push([name, args])
      if (name === 'ndjc_claim_activity_push') return { data: deliveries.map((_, i) => ({ delivery_id: String(i), lease_id: 'lease' })) }
      if (name === 'ndjc_get_activity_push') return { data: deliveries[Number(args.p_id)] ? [deliveries[Number(args.p_id)]] : [] }
      return { data: null }
    },
    from: () => ({ delete: () => ({ eq() { return this }, then(resolve) { resolve({}) } }) })
  }
  const source = fs.readFileSync('supabase/functions/activity_push_worker/index.ts', 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const context = {
    exports: {}, Response, Request,
    Deno: { env: { get: () => 'configured' }, serve: fn => { handler = fn } },
    require: name => name.startsWith('npm:') ? { createClient: () => db } :
      name.includes('drainPushQueue') ? require('../../supabase/functions/_shared/drainPushQueue.ts') :
      name.includes('pushDeliveryPolicy') ? require('../../supabase/functions/_shared/pushDeliveryPolicy.ts') :
      name.includes('webPush') ? { sendToPushDevice: async (...args) => { sends.push(args); return sendResult } } :
      { isAllowedAnnouncementPushToken: token => token === 'allowed' }
  }
  vm.runInNewContext(code, context)
  return { handler, calls, sends }
}

test('reschedule notification includes the new time and saved refund deadline', async () => {
  const payload = { type: 'appointment_status', event_type: 'appointment_rescheduled', preferred_date: '2030-01-04',
    preferred_time: '11:00', booking_time_zone: 'Asia/Shanghai', refund_deadline_local: '2030-01-03 11:00' }
  const delivery = { token: 'allowed', store_id: 's', device_id: 'd', audience: 'appointment_client', payload }
  const { handler, sends } = worker([delivery, { ...delivery, payload: { ...payload, refund_deadline_local: undefined } }],
    { ok: true, status: 201 })
  await handler(new Request('https://test', { method: 'POST', headers: { 'x-ndjc-announcement-secret': 'a'.repeat(72) } }))
  assert.equal(sends[0][1], 'Booking rescheduled')
  assert.match(sends[0][2], /2030-01-04 11:00 \(Asia\/Shanghai\).*2030-01-03 11:00/)
  assert.doesNotMatch(sends[1][2], /Full refund/)
})
test('worker rejects unauthenticated requests and records retry, dead and sent outcomes', async () => {
  const delivery = token => ({ token, store_id: 's', device_id: 'd', audience: 'chat_client', payload: { type: 'chat_message' } })
  const secret = 'a'.repeat(72)
  for (const [status, outcome] of [[503, 'retry'], [410, 'dead'], [201, 'sent']]) {
    const { handler, calls } = worker([delivery('allowed'), delivery('unsafe'), null], { ok: status === 201, status })
    assert.equal((await handler(new Request('https://test', { method: 'POST' }))).status, 403)
    const response = await handler(new Request('https://test', { method: 'POST', headers: { 'x-ndjc-announcement-secret': secret } }))
    assert.equal(response.status, 200)
    const finishes = calls.filter(([name]) => name === 'ndjc_finish_activity_push').map(([, args]) => args.p_result)
    assert.deepEqual(finishes.sort(), [outcome, 'dead', 'cancelled'].sort())
  }
})
