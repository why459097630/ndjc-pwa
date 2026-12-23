import type { StripeAccountSettingsStatus } from '@/contracts/showcase-ui/stripeAccountSettings'

const prefix = 'ndjc:stripe-account-status:v2:'
const maxAge = 5 * 60 * 1000

function key(scope: string) { return prefix + encodeURIComponent(scope) }

export function readStripeAccountStatus(scope: string | null): StripeAccountSettingsStatus | null {
  if (!scope || typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(key(scope))
    if (!raw) return null
    const { at, status } = JSON.parse(raw) as { at: number; status: StripeAccountSettingsStatus }
    if (!Number.isFinite(at) || Date.now() - at < 0 || Date.now() - at > maxAge ||
      typeof status?.configured !== 'boolean' || !Array.isArray(status.countries) ||
      !status.countries.every(code => typeof code === 'string') ||
      (status.current !== null && (typeof status.current?.id !== 'string' || typeof status.current.ready !== 'boolean')) ||
      (status.pending !== null && (typeof status.pending?.id !== 'string' || typeof status.pending.ready !== 'boolean'))) return null
    return status
  } catch { return null }
}

export function writeStripeAccountStatus(scope: string | null, status: StripeAccountSettingsStatus): void {
  if (!scope || typeof window === 'undefined') return
  try {
    const { configured, countries, current, pending } = status
    window.sessionStorage.setItem(key(scope), JSON.stringify({ at: Date.now(), status: {
      configured, countries,
      current: current && { id: current.id, country: current.country, mode: current.mode, ready: current.ready, progress: current.progress,
        detailsSubmitted: current.detailsSubmitted, needsReconnect: current.needsReconnect },
      pending: pending && { id: pending.id, country: pending.country, state: pending.state, ready: pending.ready, progress: pending.progress, mode: pending.mode }
    } }))
  } catch {}
}
