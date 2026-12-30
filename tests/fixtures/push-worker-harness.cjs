// Run the real Edge worker with isolated RPC and Web Push provider fixtures.
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { drainPushQueue } = require('../../supabase/functions/_shared/drainPushQueue.ts')
const { pushDeliveryOutcome } = require('../../supabase/functions/_shared/pushDeliveryPolicy.ts')

exports.runPushWorker = async (name, delivery, status = 201) => {
  const sends = [], finishes = [], deletes = []
  let handler, claimed = false
  const claim = {
    activity_push_worker: 'ndjc_claim_activity_push',
    announcement_push_worker: 'ndjc_claim_announcement_push',
    booking_reminders: 'ndjc_claim_booking_reminders'
  }[name]
  const db = {
    rpc: async (rpc, args) => {
      if (rpc === claim) {
        if (claimed) return { data: [] }
        claimed = true
        return { data: [{ delivery_id: 'delivery-test', lease_id: 'lease-test' }] }
      }
      if (rpc.startsWith('ndjc_get_')) return { data: delivery ? [delivery] : [] }
      if (rpc.startsWith('ndjc_finish_')) finishes.push(args)
      return { error: null }
    },
    from: table => ({ delete: () => ({
      eq(key, value) { deletes.push([table, key, value]); return this },
      then(resolve) { resolve({ error: null }) }
    }) })
  }
  const source = fs.readFileSync('supabase/functions/' + name + '/index.ts', 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  } }).outputText
  vm.runInNewContext(code, {
    exports: {}, Response, Request,
    Deno: { env: { get: () => 'configured' }, serve: fn => { handler = fn } },
    require: path => {
      if (path.startsWith('npm:')) return { createClient: () => db }
      if (path.includes('drainPushQueue')) return { drainPushQueue }
      if (path.includes('pushDeliveryPolicy')) return { pushDeliveryOutcome }
      if (path.includes('announcementPushEndpoint')) return { isAllowedAnnouncementPushToken: token => token === 'allowed' }
      if (path.includes('webPush')) return { sendToPushDevice: async (_token, title, body, _platform, data) => {
        sends.push({ notification: { title, body }, data: { ...data, title, body } })
        return { ok: status === 201, status }
      } }
      throw Error('Unexpected worker import: ' + path)
    }
  })
  const header = name === 'booking_reminders' ? 'x-ndjc-reminder-secret' : 'x-ndjc-announcement-secret'
  const response = await handler(new Request('https://fixture.invalid', {
    method: 'POST', headers: { [header]: 'a'.repeat(72) }
  }))
  if (!response.ok) throw Error('Worker failed: ' + response.status)
  return { sends, finishes, deletes }
}
