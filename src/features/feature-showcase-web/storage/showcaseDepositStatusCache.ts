import type { BookingPaymentStatus } from '@/contracts/showcase-ui/bookingPayments'

const prefix = 'ndjc:deposit-status:v1:'

export function depositStatusScope(storeId: string, merchantId: string | null): string | null {
  return storeId && merchantId ? prefix + encodeURIComponent(storeId) + ':' + encodeURIComponent(merchantId) : null
}

export function readDepositStatus(scope: string | null): BookingPaymentStatus | null {
  if (!scope || typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(scope)
    if (!raw) return null
    const value = JSON.parse(raw) as BookingPaymentStatus
    if (typeof value.configured !== 'boolean' || typeof value.connected !== 'boolean') return null
    return value
  } catch { return null }
}

export function writeDepositStatus(scope: string | null, status: BookingPaymentStatus): void {
  if (!scope || typeof window === 'undefined') return
  try {
    // Store only display data. Never store account credentials or access tokens.
    const { configured, connected, chargesEnabled, payoutsEnabled, detailsSubmitted, mode, needsReconnect, country,
      settings, settingsVersion } = status
    window.sessionStorage.setItem(scope, JSON.stringify({ configured, connected, chargesEnabled, payoutsEnabled,
      detailsSubmitted, mode, needsReconnect, country, settings, settingsVersion }))
  } catch {}
}

export function removeDepositStatus(scope: string | null): void {
  if (!scope || typeof window === 'undefined') return
  try { window.sessionStorage.removeItem(scope) } catch {}
}
