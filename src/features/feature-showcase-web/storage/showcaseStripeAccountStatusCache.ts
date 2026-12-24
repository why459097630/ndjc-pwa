import type { StripeAccountSettingsStatus } from '@/contracts/showcase-ui/stripeAccountSettings'

const prefix = 'ndjc:stripe-account-status:v2:'
// Cached details are for display only. Account actions require a fresh server response.
const displayMaxAge = 24 * 60 * 60 * 1000
const legacySessionMaxAge = 5 * 60 * 1000

export function stripeAccountStatusScope(storeId: string, merchantId: string | null): string | null {
  return storeId && merchantId ? storeId + ':' + merchantId : null
}

function key(scope: string) { return prefix + encodeURIComponent(scope) }

function parseStatus(raw: string | null, maxAge: number): StripeAccountSettingsStatus | null {
  if (!raw) return null
  try {
    const { at, status } = JSON.parse(raw) as { at: number; status: StripeAccountSettingsStatus }
    if (!Number.isFinite(at) || Date.now() - at < 0 || Date.now() - at > maxAge ||
      typeof status?.configured !== 'boolean' || !Array.isArray(status.countries) ||
      !status.countries.every(code => typeof code === 'string') ||
      (status.current !== null && (typeof status.current?.id !== 'string' || typeof status.current.ready !== 'boolean')) ||
      (status.pending !== null && (typeof status.pending?.id !== 'string' || typeof status.pending.ready !== 'boolean'))) return null
    return status
  } catch { return null }
}

export function readStripeAccountStatus(scope: string | null): StripeAccountSettingsStatus | null {
  if (!scope || typeof window === 'undefined') return null
  try {
    const storageKey = key(scope)
    const raw = window.localStorage.getItem(storageKey)
    const status = parseStatus(raw, displayMaxAge)
    if (status) return status
    if (raw) window.localStorage.removeItem(storageKey)
    const sessionRaw = window.sessionStorage.getItem(storageKey)
    const sessionStatus = parseStatus(sessionRaw, legacySessionMaxAge)
    if (sessionStatus && sessionRaw) {
      window.localStorage.setItem(storageKey, sessionRaw)
      window.sessionStorage.removeItem(storageKey)
    }
    return sessionStatus
  } catch { return null }
}

export function writeStripeAccountStatus(scope: string | null, status: StripeAccountSettingsStatus): void {
  if (!scope || typeof window === 'undefined') return
  try {
    const { configured, countries, current, pending } = status
    // Never persist credentials, identity documents or Stripe links.
    window.localStorage.setItem(key(scope), JSON.stringify({ at: Date.now(), status: {
      configured, countries,
      current: current && { id: current.id, country: current.country, mode: current.mode, ready: current.ready, progress: current.progress,
        detailsSubmitted: current.detailsSubmitted, needsReconnect: current.needsReconnect },
      pending: pending && { id: pending.id, country: pending.country, state: pending.state, ready: pending.ready, progress: pending.progress, mode: pending.mode }
    } }))
  } catch {}
}

export function removeStripeAccountStatus(scope: string | null): void {
  if (!scope || typeof window === 'undefined') return
  try { window.localStorage.removeItem(key(scope)) } catch {}
  try { window.sessionStorage.removeItem(key(scope)) } catch {}
}
