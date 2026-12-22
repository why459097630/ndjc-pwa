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
