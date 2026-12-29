const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function setup({ key = 'sk_live_example', assigned = 'live', account = null, authorized = true } = {}) {
  const calls = []
  const env = { STRIPE_SECRET_KEY: key, STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_example',
    NDJC_PWA_ORIGIN: 'https://hub.example.com', NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL: 'https://example.supabase.co',
    APP_CLOUD_SUPABASE_SERVICE_ROLE_KEY: 'service', NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY: 'anon' }
  const json = value => Response.json(value)
  const fetch = async (url, options = {}) => {
    calls.push(url)
    if (url.endsWith('/auth/v1/user')) return json({ id: 'merchant' })
    if (url.includes('/rpc/can_manage_store')) return json(authorized)
    if (url.includes('/rpc/can_write_store')) return json(true)
    if (url.includes('/rpc/ndjc_stripe_store_mode')) return json(assigned)
    if (url.includes('/store_payment_accounts?')) return json(account ? [account] : [])
    if (url.includes('/booking_deposit_settings?')) return json([{ enabled: false, currency: 'eur', cancel_notice_hours: 36 }])
    throw Error('Unexpected request: ' + url)
  }
  const modules = {}
  function load(name) {
    if (modules[name]) return modules[name].exports
    const module = { exports: {} }
    modules[name] = module
    const source = fs.readFileSync('src/server/booking-payments/' + name + '.ts', 'utf8')
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022 } }).outputText
    vm.runInNewContext(js, { module, exports: module.exports, require: path => {
      if (path === './runtime') return load('runtime')
      throw Error('Unexpected import: ' + path)
    }, process: { env }, fetch, Request, Response, URL, URLSearchParams, console })
    return module.exports
  }
  const { merchantAction } = load('accounts')
  const call = action => merchantAction(new Request('https://hub.example.com/api/booking-payments', {
    method: 'POST', headers: { Authorization: 'Bearer merchant-token' }
  }), { action, enabled: true }, 'store')
  return { call, calls }
}

test('snapshot remains readable without Stripe configuration', async () => {
  const s = setup({ key: '' })
  const result = await s.call('deposit_snapshot')
  assert.equal(result.configured, false)
  assert.equal(result.connected, false)
  assert.equal(result.settings.currency, 'eur')
  assert.ok(!s.calls.some(url => url.includes('api.stripe.com')))
  await assert.rejects(s.call('save_deposit_rules'), error => error.code === 'stripe_not_configured')
})

test('mode mismatch disables readiness without hiding saved settings', async () => {
  const s = setup({ key: 'sk_test_example', assigned: 'live' })
  const result = await s.call('deposit_snapshot')
  assert.equal(result.configured, false)
  assert.equal(result.settings.cancel_notice_hours, 36)
  await assert.rejects(s.call('save_deposit_rules'), error => error.code === 'stripe_mode_mismatch')
})

test('a connected account in another mode cannot enable the UI', async () => {
  const s = setup({ account: { stripe_mode: 'test', charges_enabled: true, payouts_enabled: true, details_submitted: true } })
  assert.equal((await s.call('deposit_snapshot')).configured, false)
})

test('snapshot preserves authorization and ready state', async () => {
  await assert.rejects(setup({ authorized: false }).call('deposit_snapshot'), error => error.code === 'store_access_denied')
  const s = setup({ account: { stripe_mode: 'live', charges_enabled: true, payouts_enabled: true, details_submitted: true } })
  const result = await s.call('deposit_snapshot')
  assert.equal(result.configured, true)
  assert.equal(result.connected, true)
  assert.ok(!s.calls.some(url => url.includes('api.stripe.com')))
})
