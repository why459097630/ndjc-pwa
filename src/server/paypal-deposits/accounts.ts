import { db, env, Failure, pwaOrigin, serviceKey, supabaseHeaders, url } from '../booking-payments/runtime'
import { approvalUrl, configured, paypal } from './client'

export async function isTestStore(store: string) {
  return await db('rpc/ndjc_stripe_store_mode', { p_store: store }) === 'test'
}
export async function account(store: string) {
  const rows = await db('paypal_deposit_sandbox_accounts?store_id=eq.' + encodeURIComponent(store) + '&select=*')
  return rows[0] || null
}
async function insertAccount(store: string) {
  await db('paypal_deposit_sandbox_accounts?on_conflict=store_id', { store_id: store }, serviceKey(),
    { Prefer: 'resolution=ignore-duplicates,return=minimal' })
  return await account(store)
}
async function patchAccount(store: string, tracking: string, patch: Record<string, unknown>) {
  const r = await fetch(url() + '/rest/v1/paypal_deposit_sandbox_accounts?store_id=eq.' + encodeURIComponent(store) +
    '&tracking_id=eq.' + encodeURIComponent(tracking), { method: 'PATCH',
    headers: { ...supabaseHeaders(serviceKey()), Prefer: 'return=representation' }, body: JSON.stringify(patch) })
  if (!r.ok || !(await r.json()).length) throw new Failure(409, 'account_changed')
}
export async function sellerReady(merchant: string, tracking: string) {
  const partner = env('PAYPAL_DEPOSIT_PARTNER_ID')
  if (!/^[A-Z0-9]{8,32}$/.test(partner) || !/^[A-Z0-9]{8,32}$/.test(merchant))
    throw new Failure(400, 'invalid_paypal_merchant')
  const data = await paypal('/v1/customer/partners/' + partner + '/merchant-integrations/' + merchant)
  const integrations = Array.isArray(data.oauth_integrations) ? data.oauth_integrations : []
  const scopes = integrations.filter((i: any) => i.integration_type === 'OAUTH_THIRD_PARTY' && i.integration_method === 'PAYPAL')
    .flatMap((i: any) => Array.isArray(i.oauth_third_party) ? i.oauth_third_party : [])
    .filter((i: any) => i.partner_client_id === env('PAYPAL_DEPOSIT_CLIENT_ID'))
    .flatMap((i: any) => Array.isArray(i.scopes) ? i.scopes : [])
  // PayPal reports granted permissions as OAuth scopes on the partner integration.
  const payment = scopes.includes('https://uri.paypal.com/services/payments/payment/authcapture')
  const refund = scopes.includes('https://uri.paypal.com/services/payments/refund')
  const matches = data.merchant_id === merchant && data.tracking_id === tracking
  return { matches, ready: matches && data.payments_receivable === true && data.primary_email_confirmed === true && payment && refund }
}
export async function readyAccount(store: string, verify = false) {
  if (!configured() || !await isTestStore(store)) return null
  const a = await account(store)
  if (!a?.ready || !a.merchant_id) return null
  if (verify && !(await sellerReady(a.merchant_id, a.tracking_id)).ready) {
    await patchAccount(store, a.tracking_id, { ready: false, updated_at: new Date().toISOString() })
    return null
  }
  return a
}
export async function paypalAccountAction(store: string, input: any) {
  const test = await isTestStore(store)
  if (input.action === 'paypal_account_status') {
    const a = test ? await account(store) : null
    return { configured: configured() && test, testStore: test, connected: Boolean(a?.ready),
      pending: Boolean(a && !a.ready), mode: 'sandbox' }
  }
  if (!configured() || !test) throw new Failure(503, 'paypal_sandbox_unavailable')
  if (input.action === 'paypal_account_start') {
    if (input.consent !== true) throw new Failure(400, 'paypal_consent_required')
    const a = await account(store) || await insertAccount(store)
    if (!a || a.ready) throw new Failure(409, 'account_already_connected')
    const result = await paypal('/v2/customer/partner-referrals', {
      tracking_id: a.tracking_id,
      partner_config_override: { return_url: pwaOrigin() + '/pwa/' + encodeURIComponent(store) + '?ndjc_payments=1&ndjc_paypal=1' },
      operations: [{ operation: 'API_INTEGRATION', api_integration_preference: { rest_api_integration: {
        integration_method: 'PAYPAL', integration_type: 'THIRD_PARTY',
        third_party_details: { features: ['PAYMENT','REFUND'] }
      } } }], products: ['EXPRESS_CHECKOUT'], legal_consents: [{ type: 'SHARE_DATA_CONSENT', granted: true }]
    }, 'referral-' + a.tracking_id + '-' + crypto.randomUUID())
    return { url: approvalUrl(result.links) }
  }
  if (input.action === 'paypal_account_refresh') {
    const a = await account(store)
    if (!a) throw new Failure(404, 'account_not_found')
    const merchant = typeof input.merchantId === 'string' ? input.merchantId : a.merchant_id
    if (!merchant) return { connected: false }
    const result = await sellerReady(merchant, a.tracking_id)
    if (!result.matches) throw new Failure(403, 'paypal_merchant_mismatch')
    await patchAccount(store, a.tracking_id, { merchant_id: merchant, ready: result.ready, updated_at: new Date().toISOString() })
    return { connected: result.ready }
  }
  throw new Failure(400, 'unknown_action')
}
