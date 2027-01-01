// Merchant status choices are based on the saved booking, not the draft.
export const MERCHANT_NO_SHOW_GRACE_MS = 10 * 60 * 1000

export function merchantBookingStatusPolicy(status: string, start: number | null | undefined, now: number) {
  const active = status === 'Pending' || status === 'Confirmed'
  const known = typeof start === 'number' && Number.isFinite(start)
  const started = known && now >= start
  const allowed: string[] = []
  if (active) {
    if (known && !started) allowed.push('Pending', 'Confirmed')
    if (started) allowed.push('Completed')
    if (known && now >= start + MERCHANT_NO_SHOW_GRACE_MS) allowed.push('No-show')
    allowed.push('Cancelled')
  }
  return { allowed, started, canEditSchedule: active && known && !started,
    nextBoundary: !active || !known ? null : now < start ? start :
      now < start + MERCHANT_NO_SHOW_GRACE_MS ? start + MERCHANT_NO_SHOW_GRACE_MS : null }
}
