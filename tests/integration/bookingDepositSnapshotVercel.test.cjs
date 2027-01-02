const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function setup({ key = 'sk_live_example', assigned = 'live', account = null, authorized = true } = {}) {
  const calls = []
  const writes = []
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
    if (url.includes('/rpc/ndjc_save_deposit_rules') || url.includes('/rpc/ndjc_save_deposit_globals')) {
      writes.push(JSON.parse(options.body))
      return json(null)
    }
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
      if (path.startsWith('../paypal-deposits/')) return {}
      throw Error('Unexpected import: ' + path)
    }, process: { env }, fetch, Request, Response, URL, URLSearchParams, console })
    return module.exports
  }
  const { stripeMerchantAction: merchantAction } = load('accounts')
  const call = (action, enabled = true) => merchantAction(new Request('https://hub.example.com/api/booking-payments', {
    method: 'POST', headers: { Authorization: 'Bearer merchant-token' }
  }), { action, enabled, currency: 'eur', cancelNoticeHours: 36, mode: 'fixed', value: 2000, expectedVersion: null }, 'store')
  return { call, calls, writes }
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

test('authorized merchants can disable without Stripe configuration or with a mode mismatch', async () => {
  for (const options of [{ key: '' }, { key: 'sk_test_example', assigned: 'live' }]) {
    const s = setup(options)
    assert.equal((await s.call('save_deposit_rules', false)).ok, true)
    assert.equal(s.writes.length, 1)
    assert.equal(s.writes[0].p_enabled, false)
    assert.equal(s.writes[0].p_store_id, 'store')
    assert.equal(s.writes[0].p_expected_version, null)
    assert.ok(!s.calls.some(url => url.includes('stripe_store_mode') || url.includes('api.stripe.com')))
    await assert.rejects(s.call('save_deposit_rules', true))
  }
})

test('disabling deposits still requires merchant authorization', async () => {
  const s = setup({ key: '', authorized: false })
  await assert.rejects(s.call('save_deposit_rules', false), error => error.code === 'store_access_denied')
  assert.equal(s.writes.length, 0)
})

test('legacy deposit settings can also be disabled without Stripe', async () => {
  const s = setup({ key: '' })
  assert.equal((await s.call('save_deposit_globals', false)).ok, true)
  assert.equal(s.writes[0].p_enabled, false)
  await assert.rejects(s.call('save_deposit_globals', true), error => error.code === 'stripe_not_configured')
})
