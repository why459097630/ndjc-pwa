import { paypalAccountAction, readyAccount, isTestStore } from '../paypal-deposits/accounts'
import { configured as paypalConfigured } from '../paypal-deposits/client'
import { env, mode, pwaOrigin, Failure, db, stripe, requireMerchant, validId, url, serviceKey, supabaseHeaders, assertStoreMode } from './runtime'

export async function accountRow(store: string) {
  const rows = await db('store_payment_accounts?store_id=eq.' + encodeURIComponent(store) + '&select=*')
  return rows[0] || null
}
// Direct charges with merchant-paid processing fees require a full Stripe Dashboard account.
export function supportsDirectCharges(account: any): boolean {
  const controller = account?.controller
  return controller?.stripe_dashboard?.type === 'full' &&
    controller?.fees?.payer === 'account' && controller?.losses?.payments === 'stripe'
}
export function accountReady(account: any): boolean {
  return supportsDirectCharges(account) && account.charges_enabled === true &&
    account.payouts_enabled === true && account.details_submitted === true
}
// Stripe can return to the platform while individual requirements are still under review.
// Only expose the resulting state, never identity fields or document contents.
function accountProgress(account: any): 'needs_information' | 'verifying' | 'ready' {
  if (accountReady(account)) return 'ready'
  const requirements = account?.requirements
  const pending: string[] = Array.isArray(requirements?.pending_verification) ? requirements.pending_verification : []
  const due: string[] = Array.isArray(requirements?.currently_due) ? requirements.currently_due : []
  const pastDue: string[] = Array.isArray(requirements?.past_due) ? requirements.past_due : []
  const errors = Array.isArray(requirements?.errors) ? requirements.errors : []
  if (errors.length || [...due, ...pastDue].some(field => !pending.includes(field))) return 'needs_information'
  if (pending.length || requirements?.disabled_reason === 'requirements.pending_verification') return 'verifying'
  return 'needs_information'
}
export async function updateAccount(store: string, accountId: string, patch: Record<string,unknown>) {
  const res = await fetch(url() + '/rest/v1/store_payment_accounts?store_id=eq.' + encodeURIComponent(store) +
    '&stripe_account_id=eq.' + encodeURIComponent(accountId), {
    method: 'PATCH', headers: { ...supabaseHeaders(serviceKey()), Prefer: 'return=representation' }, body: JSON.stringify(patch)
  })
  if (!res.ok) throw new Failure(409, 'account_update_failed')
  const rows = await res.json()
  if (!Array.isArray(rows) || !rows.length) throw new Failure(409, 'account_changed')
  return rows[0]
}
export async function syncAccount(store: string, row: any) {
  if (row.stripe_mode !== mode()) throw new Failure(409, 'stripe_mode_mismatch')
  const a = await stripe('accounts/' + encodeURIComponent(row.stripe_account_id))
  const patch = { charges_enabled: supportsDirectCharges(a) && a.charges_enabled === true, payouts_enabled: a.payouts_enabled === true,
    details_submitted: a.details_submitted === true, updated_at: new Date().toISOString() }
  const updated = await updateAccount(store, row.stripe_account_id, patch)
  return { ...updated, needs_reconnect: !supportsDirectCharges(a), country: a.country, progress: accountProgress(a) }
}
export function publicAccount(row: any) {
  return row ? { connected: true, chargesEnabled: !row.needs_reconnect && row.charges_enabled, payoutsEnabled: !row.needs_reconnect && row.payouts_enabled,
    detailsSubmitted: !row.needs_reconnect && row.details_submitted, mode: row.stripe_mode, needsReconnect: row.needs_reconnect === true,
    country: row.country } : { connected: false }
}
// Countries generally available on Stripe. Connect eligibility is also checked by Stripe.
const stripeCountries = 'AU AT BE BR BG CA HR CY CZ DK EE FI FR DE GI GR HK HU IE IT JP LV LI LT LU MY MT MX NL NZ NO PL PT RO SG SK SI ES SE CH GB US'.split(' ')
async function createDirectAccount(country: unknown, requestId: string, m: string) {
  if (typeof country !== 'string' || !stripeCountries.includes(country)) throw new Failure(400, 'invalid_country')
  const a = await stripe('accounts', new URLSearchParams({
    country, 'controller[stripe_dashboard][type]': 'full', 'controller[fees][payer]': 'account',
    'controller[losses][payments]': 'stripe',
    'capabilities[card_payments][requested]': 'true', 'capabilities[transfers][requested]': 'true',
    'metadata[ndjc_account_request]': requestId
  }), undefined, 'ndjc-connect-account-' + m + '-' + requestId)
  if (!a.id || !supportsDirectCharges(a)) throw new Failure(409, 'unsupported_stripe_account')
  return a
}
async function accountRequest(store: string, id: string) {
  if (!validId(id)) throw new Failure(400, 'invalid_request')
  const rows = await db('store_stripe_account_requests?store_id=eq.' + encodeURIComponent(store) + '&id=eq.' + id + '&select=*')
  if (!rows[0] || rows[0].stripe_mode !== mode()) throw new Failure(404, 'account_request_not_found')
  return rows[0]
}
async function ensureRequestedAccount(store: string, r: any) {
  if (r.state === 'cancelled' || r.state === 'retired') throw new Failure(409, 'account_request_closed')
  if (r.stripe_account_id) return r
  const a = await createDirectAccount(r.country, r.id, r.stripe_mode)
  const attached = await db('rpc/ndjc_attach_stripe_account', {
    p_store: store, p_request: r.id, p_account: a.id, p_charges: a.charges_enabled === true,
    p_payouts: a.payouts_enabled === true, p_details: a.details_submitted === true
  })
  if (attached.state === 'cancelled') throw new Failure(409, 'account_request_closed')
  return attached
}
export async function onboardingLink(store: string, accountId: string) {
  const base = pwaOrigin() + '/pwa/' + encodeURIComponent(store) + '?ndjc_payments=1'
  const link = await stripe('account_links', new URLSearchParams({
    account: accountId, type: 'account_onboarding', refresh_url: base, return_url: base
  }))
  return { url: link.url }
}
export async function beginAccount(store: string, country: unknown, replace: boolean, expected: unknown, expectedRequest?: string) {
  const m = mode()
  pwaOrigin()
  if (typeof country !== 'string' || !stripeCountries.includes(country) ||
    (expected !== null && typeof expected !== 'string')) throw new Failure(400, 'invalid_account_request')
  if (expectedRequest && (!validId(expectedRequest) || replace !== Boolean(expected))) {
    throw new Failure(400, 'invalid_account_request')
  }
  const r = expectedRequest
    ? await db('rpc/ndjc_replace_pending_stripe_request', {
      p_store: store, p_mode: m, p_country: country, p_expected: expected, p_request: expectedRequest
    })
    : await db('rpc/ndjc_begin_stripe_account', {
      p_store: store, p_mode: m, p_country: country, p_replace: replace, p_expected: expected
    })
  return await ensureRequestedAccount(store, r)
}
async function paymentAccountAction(input: any, store: string, current: any) {
  if (input.action === 'payment_accounts_status') {
    const configured = /^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY')) &&
      Boolean(env('STRIPE_CONNECT_WEBHOOK_SECRET')) && Boolean(env('NDJC_PWA_ORIGIN'))
    if (current && configured) current = await syncAccount(store, current)
    const rows = await db('store_stripe_account_requests?store_id=eq.' + encodeURIComponent(store) +
      '&state=in.(creating,pending)&select=*')
    let pending = rows[0] || null
    if (pending && configured && pending.stripe_mode === mode() && pending.stripe_account_id) {
      const a = await stripe('accounts/' + encodeURIComponent(pending.stripe_account_id))
      pending = { ...pending, country: a.country, progress: accountProgress(a), ready: accountReady(a) }
    }
    return { configured, current: current ? { ...publicAccount(current), id: current.stripe_account_id,
      progress: current.progress ?? (current.charges_enabled && current.payouts_enabled && current.details_submitted ? 'ready' : 'needs_information'),
      ready: !current.needs_reconnect && current.charges_enabled && current.payouts_enabled && current.details_submitted } : null,
      pending: pending ? { id: pending.id, country: pending.country, state: pending.state,
        ready: pending.ready === true, progress: pending.progress ?? 'needs_information', mode: pending.stripe_mode } : null, countries: stripeCountries }
  }
  if (input.action === 'create_stripe_account') {
    if (typeof input.replace !== 'boolean' || !Object.prototype.hasOwnProperty.call(input, 'expectedAccountId')) throw new Failure(400, 'invalid_account_request')
    if (Object.prototype.hasOwnProperty.call(input, 'expectedRequestId') &&
      (typeof input.expectedRequestId !== 'string' || !validId(input.expectedRequestId))) {
      throw new Failure(400, 'invalid_account_request')
    }
    const r = await beginAccount(store, input.country, input.replace, input.expectedAccountId, input.expectedRequestId)
    return await onboardingLink(store, r.stripe_account_id)
  }
  if (input.action === 'resume_stripe_account') {
    const r = await accountRequest(store, input.requestId)
    if (!['creating','pending'].includes(r.state)) throw new Failure(409, 'account_request_closed')
    const attached = await ensureRequestedAccount(store, r)
    return await onboardingLink(store, attached.stripe_account_id)
  }
  if (input.action === 'activate_stripe_account' || input.action === 'cancel_stripe_account') {
    const r = await accountRequest(store, input.requestId)
    if (!Object.prototype.hasOwnProperty.call(input, 'expectedAccountId') ||
      !(typeof input.expectedAccountId === 'string' || input.expectedAccountId === null))
      throw new Failure(400, 'invalid_account_request')
    if (input.action === 'cancel_stripe_account') {
      await db('rpc/ndjc_cancel_stripe_account', { p_store: store, p_request: r.id,
        p_expected: input.expectedAccountId, p_mode: mode() })
    } else {
      if (r.state !== 'pending' || !r.stripe_account_id) throw new Failure(409, 'account_not_ready')
      const a = await stripe('accounts/' + encodeURIComponent(r.stripe_account_id))
      if (!accountReady(a)) throw new Failure(409, 'account_not_ready')
      await db('rpc/ndjc_finish_stripe_account', { p_store: store, p_request: r.id,
        p_expected: input.expectedAccountId, p_mode: mode(), p_activate: true })
    }
    return { ok: true }
  }
  throw new Failure(400, 'unknown_action')
}
export async function merchantAction(req: Request, input: any, store: string) {
  await requireMerchant(req, store, ['status', 'deposit_status', 'deposit_snapshot', 'deposit_items', 'retry_refund', 'payment_accounts_status', 'paypal_account_status'].includes(input.action))
  if (['paypal_account_status','paypal_account_start','paypal_account_refresh'].includes(input.action))
    return await paypalAccountAction(store, input)
  if (['deposit_snapshot','deposit_status'].includes(input.action)) {
    const configured = paypalConfigured() && await isTestStore(store)
    const a = configured ? await readyAccount(store, input.action === 'deposit_status') : null
    const settings = await db('booking_deposit_settings?store_id=eq.' + encodeURIComponent(store) + '&select=*')
    return { configured, connected: Boolean(a), chargesEnabled: Boolean(a), payoutsEnabled: Boolean(a),
      detailsSubmitted: Boolean(a), mode: 'test', settings: settings[0] || null,
      settingsVersion: settings[0]?.updated_at ?? null }
  }
  if (['save_deposit_rules','save_deposit_globals'].includes(input.action)) {
    if (input.enabled && !await readyAccount(store, true)) throw new Failure(409, 'account_not_ready')
    if (!Object.prototype.hasOwnProperty.call(input, 'expectedVersion')) throw new Failure(400, 'settings_version_required')
    if (input.action === 'save_deposit_rules') {
      if (!['fixed','percent'].includes(input.mode) || !Number.isSafeInteger(input.value)) throw new Failure(400, 'invalid_rule')
      await db('rpc/ndjc_save_deposit_rules', { p_store_id: store, p_enabled: input.enabled, p_currency: input.currency,
        p_notice: input.cancelNoticeHours, p_mode: input.mode, p_value: input.value, p_expected_version: input.expectedVersion })
    } else {
      await db('rpc/ndjc_save_deposit_globals', { p_store_id: store, p_enabled: input.enabled, p_currency: input.currency,
        p_notice: input.cancelNoticeHours, p_expected_version: input.expectedVersion })
    }
    return { ok: true }
  }
  if (input.action === 'deposit_items') {
    const offset = Number(input.offset ?? 0)
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000 || typeof input.search !== 'string' || input.search.length > 100)
      throw new Failure(400, 'invalid_page')
    return { items: await db('rpc/ndjc_deposit_items', { p_store_id: store, p_search: input.search, p_offset: offset, p_limit: 51 }) }
  }
  if (input.action === 'save_deposit_amount') {
    if (!validId(input.dishId) || (input.amountMinor !== null && !Number.isSafeInteger(input.amountMinor)) ||
      !Object.prototype.hasOwnProperty.call(input, 'expectedVersion')) throw new Failure(400, 'invalid_amount')
    await db('rpc/ndjc_save_deposit_amount', { p_store_id: store, p_dish_id: input.dishId,
      p_amount: input.amountMinor, p_expected_version: input.expectedVersion })
    return { ok: true }
  }
  if (input.action === 'retry_refund') {
    if (!validId(input.bookingId)) throw new Failure(400, 'invalid_booking')
    if (!await db('rpc/ndjc_retry_deposit_refund', { p_store: store, p_id: input.bookingId }))
      throw new Failure(409, 'refund_not_retryable')
    return { ok: true }
  }
  return await stripeMerchantAction(req, input, store)
}

export async function stripeMerchantAction(req: Request, input: any, store: string) {
  await requireMerchant(req, store, ['status', 'deposit_status', 'deposit_snapshot', 'deposit_items', 'retry_refund', 'payment_accounts_status'].includes(input.action))
  // Reading saved settings must work before Stripe is configured for this store.
  // Disabling deposits does not use Stripe. Keep authorization and the database
  // version check, while allowing merchants to turn off an unavailable service.
  const disablingDeposits = ['save_deposit_rules', 'save_deposit_globals'].includes(input.action) && input.enabled === false
  if (input.action !== 'deposit_snapshot' && !disablingDeposits) await assertStoreMode(store)
  let account = await accountRow(store)
  if (['payment_accounts_status','create_stripe_account','resume_stripe_account','activate_stripe_account','cancel_stripe_account'].includes(input.action))
    return await paymentAccountAction(input, store, account)
  if (input.action === 'status') {
    const configured = /^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY')) && Boolean(env('STRIPE_CONNECT_WEBHOOK_SECRET')) && Boolean(env('NDJC_PWA_ORIGIN'))
    if (account && configured) account = await syncAccount(store, account)
    const settings = await db('booking_deposit_settings?store_id=eq.' + encodeURIComponent(store) + '&select=*')
    const services = await db('booking_deposit_services?store_id=eq.' + encodeURIComponent(store) + '&select=*')
    const dishes = await db('dishes?store_id=eq.' + encodeURIComponent(store) + '&select=id,name&order=name.asc,id.asc&limit=501')
    return { configured, ...publicAccount(account), settings: settings[0] || null, services,
      settingsVersion: settings[0]?.updated_at ?? null, dishes: dishes.slice(0, 500), tooManyDishes: dishes.length > 500 }
  }
  if (input.action === 'deposit_status' || input.action === 'deposit_snapshot') {
    let configured = /^(sk_test_|sk_live_)/.test(env('STRIPE_SECRET_KEY')) && Boolean(env('STRIPE_CONNECT_WEBHOOK_SECRET')) && Boolean(env('NDJC_PWA_ORIGIN'))
    if (input.action === 'deposit_snapshot' && configured) {
      try {
        await assertStoreMode(store)
        if (account && account.stripe_mode !== mode()) configured = false
      } catch (error) {
        if (error instanceof Failure && error.code === 'stripe_mode_mismatch') configured = false
        else throw error
      }
    }
    if (input.action === 'deposit_status' && account && configured) account = await syncAccount(store, account)
    const settings = await db('booking_deposit_settings?store_id=eq.' + encodeURIComponent(store) + '&select=*')
    return { configured, ...publicAccount(account), settings: settings[0] || null, settingsVersion: settings[0]?.updated_at ?? null }
  }
  if (input.action === 'deposit_items') {
    const offset = Number(input.offset ?? 0)
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000 || typeof input.search !== 'string' || input.search.length > 100)
      throw new Failure(400, 'invalid_page')
    return { items: await db('rpc/ndjc_deposit_items', { p_store_id: store, p_search: input.search, p_offset: offset, p_limit: 51 }) }
  }
  if (input.action === 'save_deposit_rules') {
    if (input.enabled) {
      pwaOrigin()
      if (!env('STRIPE_CONNECT_WEBHOOK_SECRET') || !account || account.stripe_mode !== mode()) throw new Failure(409, 'account_not_ready')
      account = await syncAccount(store, account)
      if (account.needs_reconnect || !account.charges_enabled || !account.payouts_enabled || !account.details_submitted)
        throw new Failure(409, 'account_not_ready')
    }
    if (!Object.prototype.hasOwnProperty.call(input, 'expectedVersion') ||
      !['fixed','percent'].includes(input.mode) || !Number.isSafeInteger(input.value)) throw new Failure(400, 'invalid_rule')
    await db('rpc/ndjc_save_deposit_rules', { p_store_id: store, p_enabled: input.enabled, p_currency: input.currency,
      p_notice: input.cancelNoticeHours, p_mode: input.mode, p_value: input.value, p_expected_version: input.expectedVersion })
    return { ok: true }
  }
  if (input.action === 'save_deposit_globals') {
    if (input.enabled) {
      pwaOrigin()
      if (!env('STRIPE_CONNECT_WEBHOOK_SECRET') || !account || account.stripe_mode !== mode()) throw new Failure(409, 'account_not_ready')
      account = await syncAccount(store, account)
      if (account.needs_reconnect || !account.charges_enabled || !account.payouts_enabled || !account.details_submitted)
        throw new Failure(409, 'account_not_ready')
    }
    if (!Object.prototype.hasOwnProperty.call(input, 'expectedVersion')) throw new Failure(409, 'settings_version_required')
    await db('rpc/ndjc_save_deposit_globals', { p_store_id: store, p_enabled: input.enabled, p_currency: input.currency,
      p_notice: input.cancelNoticeHours, p_expected_version: input.expectedVersion })
    return { ok: true }
  }
  if (input.action === 'save_deposit_amount') {
    if (!validId(input.dishId) || (input.amountMinor !== null && !Number.isSafeInteger(input.amountMinor)) ||
        !Object.prototype.hasOwnProperty.call(input, 'expectedVersion')) throw new Failure(400, 'invalid_amount')
    await db('rpc/ndjc_save_deposit_amount', { p_store_id: store, p_dish_id: input.dishId,
      p_amount: input.amountMinor, p_expected_version: input.expectedVersion })
    return { ok: true }
  }
  if (input.action === 'connect' || input.action === 'reconnect') {
    const m = mode()
    if (account && account.stripe_mode !== m) throw new Failure(409, 'stripe_mode_mismatch')
    if (!account || input.action === 'reconnect') {
      if (!account && input.action === 'reconnect') throw new Failure(409, 'account_not_connected')
      const r = await beginAccount(store, input.country, Boolean(account), account?.stripe_account_id ?? null)
      return await onboardingLink(store, r.stripe_account_id)
    }
    const current = await stripe('accounts/' + encodeURIComponent(account.stripe_account_id))
    if (!supportsDirectCharges(current)) throw new Failure(409, 'account_reconnect_required')
    return await onboardingLink(store, account.stripe_account_id)
  }
  if (input.action === 'manage') {
    if (!account || account.stripe_mode !== mode()) throw new Failure(409, 'account_not_connected')
    const current = await stripe('accounts/' + encodeURIComponent(account.stripe_account_id))
    if (supportsDirectCharges(current)) return { url: 'https://dashboard.stripe.com/' }
    const link = await stripe('accounts/' + encodeURIComponent(account.stripe_account_id) + '/login_links', new URLSearchParams())
    return { url: link.url }
  }
  if (input.action === 'save_settings') throw new Failure(409, 'update_app_required')
  if (input.action === 'retry_refund') {
    if (!validId(input.bookingId)) throw new Failure(400, 'invalid_booking')
    const ok = await db('rpc/ndjc_retry_deposit_refund', { p_store: store, p_id: input.bookingId })
    if (!ok) throw new Failure(409, 'refund_not_retryable')
    return { ok: true }
  }
  throw new Failure(400, 'unknown_action')
}
