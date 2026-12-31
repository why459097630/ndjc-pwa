export function isPayPalApprovalUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password &&
      (url.hostname === 'paypal.com' || url.hostname.endsWith('.paypal.com'))
  } catch { return false }
}

export function estimateRenewalEnd(end: string | null, days: number, now: number): string {
  const parsed = end ? Date.parse(end) : NaN
  return new Date(Math.max(Number.isFinite(parsed) ? parsed : now, now) + days * 86400000).toISOString()
}

export function renewalTimeState(end: string | null, now: number): {
  daysLeft: number | null
  startsFromNow: boolean
} {
  const parsed = end ? Date.parse(end) : NaN
  if (!Number.isFinite(parsed)) return { daysLeft: null, startsFromNow: true }
  return { daysLeft: Math.max(0, Math.ceil((parsed - now) / 86400000)), startsFromNow: parsed <= now }
}

export function bestValueRenewalPeriod(periods: Array<{ id: string; days: number; amountCents: number }>): string | null {
  const valid = periods.filter(p => Number.isFinite(p.days) && p.days > 0 &&
    Number.isFinite(p.amountCents) && p.amountCents >= 0)
  if (valid.length < 2) return null
  const rate = Math.min(...valid.map(p => p.amountCents / p.days))
  const cheapest = valid.filter(p => p.amountCents / p.days === rate)
  return cheapest.length === 1 ? cheapest[0].id : null
}

export type RenewalAvailability = 'scheduled' | 'payment' | 'unavailable' | 'unknown'

export function renewalAvailability(status: string | null | undefined, end: string | null | undefined,
  deleteAt: string | null | undefined, now: number): RenewalAvailability {
  const deletion = deleteAt ? Date.parse(deleteAt) : NaN
  if (status === 'deleted' || (Number.isFinite(deletion) && deletion <= now)) return 'unavailable'
  if (status !== 'active' && status !== 'read_only') return 'unknown'
  const expiry = end ? Date.parse(end) : NaN
  return Number.isFinite(expiry) && expiry > now ? 'scheduled' : 'payment'
}


// A legacy server status alone cannot establish payment or fulfillment.
export function renewalCheckoutState(result: { status: string; checkoutState?: string }): string {
  const known = ['processed', 'refunded', 'reversed', 'refund_pending', 'renewal_failed', 'closed_unpaid', 'checkout_created', 'processing', 'verification_pending']
  if (result.checkoutState && known.includes(result.checkoutState)) return result.checkoutState
  if (['processed', 'refunded', 'refund_pending', 'checkout_created'].includes(result.status)) return result.status
  if (result.status === 'checkout_unavailable') return 'closed_unpaid'
  if (result.status === 'paid' || result.status === 'processing') return 'processing'
  return 'verification_pending'
}
export function renewalCheckoutMessage(state: string): string | null {
  switch (state) {
    case 'processed': return 'Cloud renewal completed.'
    case 'refunded': return 'Payment was refunded.'
    case 'reversed': return 'Payment was reversed.'
    case 'refund_pending': return 'Refund is being verified. Check again later.'
    case 'renewal_failed': return 'Renewal failed. Please contact support via the website chat before paying again.'
    case 'closed_unpaid': return null
    case 'checkout_created': return 'Payment has not been confirmed. Resume checkout or check again.'
    case 'processing': return 'Payment is processing. Check again shortly.'
    default: return 'Payment has not been verified. Check again or contact support before paying.'
  }
}
