const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

test('公告 worker 的鉴权、重试和过期订阅处理 @EDITNEWS-04', async () => {
  const { isAllowedAnnouncementPushToken } = await import('../../supabase/functions/_shared/announcementPushEndpoint.ts')
  const source = fs.readFileSync('supabase/functions/announcement_push_worker/index.ts', 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  let handler, scenario, calls, deleted, sent
  const token = 'webpush:' + JSON.stringify({ endpoint: 'https://fcm.googleapis.com/send/test',
    keys: { p256dh: 'key', auth: 'auth' } })
  const db = {
    async rpc(name, args) {
      calls.push({ name, args })
      if (name === 'ndjc_claim_announcement_push') return scenario.claimError
        ? { error: { code: '42501' } } : { data: [{ delivery_id: 'delivery', lease_id: 'lease' }] }
      if (name === 'ndjc_get_announcement_push') return scenario.readError ? { error: {} }
        : { data: scenario.missing ? [] : [{ token: scenario.invalid ? 'webpush:bad' : token,
          store_id: 'store-a', announcement_id: 'announcement', device_id: 'device' }] }
      if (name === 'ndjc_finish_announcement_push') return scenario.finishError ? { error: {} } : {}
      throw new Error(name)
    },
    from(table) {
      assert.equal(table, 'push_devices')
      const chain = { delete: () => chain, eq: (key, value) => { deleted.push([key, value]); return chain } }
      return chain
    }
  }
  const { pushDeliveryOutcome } = await import('../../supabase/functions/_shared/pushDeliveryPolicy.ts')
  const modules = {
    'npm:@supabase/supabase-js@2': { createClient: () => db },
    '../_shared/announcementPushEndpoint.ts': { isAllowedAnnouncementPushToken },
    '../_shared/pushDeliveryPolicy.ts': { pushDeliveryOutcome },
    '../_shared/webPush.ts': { sendToPushDevice: async (...args) => {
      sent.push(args)
      if (scenario.throwSend) throw new Error('network')
      return { ok: scenario.status === 201, status: scenario.status }
    } }
  }
  new Function('require', 'exports', 'Deno', compiled)(
    name => { if (!(name in modules)) throw new Error(name); return modules[name] }, {},
    { serve: fn => { handler = fn }, env: { get: () => 'configured' } })
  const secret = 'a'.repeat(72)
  const request = (method = 'POST', key = secret) => new Request('https://example.test', {
    method, headers: { 'x-ndjc-announcement-secret': key }
  })
  assert.equal((await handler(request('GET'))).status, 405)
  assert.equal((await handler(request('POST', 'wrong'))).status, 403)
  for (const [input, outcome, sendCount, deleteCount] of [
    [{ status: 201 }, 'sent', 1, 0],
    [{ status: 503 }, 'retry', 1, 0],
    [{ status: 410 }, 'dead', 1, 4],
    [{ invalid: true }, 'dead', 0, 0],
    [{ missing: true }, 'cancelled', 0, 0],
    [{ throwSend: true }, 'retry', 1, 0]
  ]) {
    scenario = input; calls = []; deleted = []; sent = []
    const response = await handler(request())
    assert.deepEqual(await response.json(), { claimed: 1, sent: outcome === 'sent' ? 1 : 0 })
    assert.equal(calls.at(-1).args.p_result, outcome)
    assert.equal(sent.length, sendCount)
    assert.equal(deleted.length, deleteCount)
    if (deleteCount) assert.deepEqual(deleted, [['id', 'device'], ['store_id', 'store-a'],
      ['audience', 'announcement_subscriber'], ['token', token]])
    if (sendCount) assert.equal(sent[0][4].notification_id, 'delivery')
  }
  scenario = { readError: true }; calls = []; deleted = []; sent = []
  assert.deepEqual(await (await handler(request())).json(), { claimed: 1, sent: 0 })
  assert.equal(calls.length, 2)
  scenario = { claimError: true }; calls = []
  assert.equal((await handler(request())).status, 403)
  scenario = { status: 201, finishError: true }; calls = []; deleted = []; sent = []
  assert.deepEqual(await (await handler(request())).json(), { claimed: 1, sent: 0 })
})
