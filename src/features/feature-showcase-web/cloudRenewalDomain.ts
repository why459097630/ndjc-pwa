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
