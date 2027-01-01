import { getFreshShowcaseAccessToken } from './auth/showcaseAuthSessionManager'
import type { CloudRenewalPeriod } from '@/contracts/showcase-ui/cloudRenewal'

export type CloudRenewalQuote = {
  store: { store_id: string; service_end_at: string | null; delete_at: string | null; service_status: string }
  periods: Array<{ id: CloudRenewalPeriod; days: number; amountCents: number }>
  currency: string
  renewal?: { renewalFailed: boolean; lastRenewal: { appliedAt: string; days: number } | null; blockingOrder: { orderId: string; checkoutState: string; renewId?: string | null } | null }
}

function cloudRenewalWebBase(): string {
  const base = (process.env.NEXT_PUBLIC_NDJC_WEB_URL || 'https://niandongjicheng.vercel.app').replace(/\/+$/, '')
  const url = new URL(base)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) {
    throw new Error('Cloud renewal service address is invalid.')
  }
  return base
}

export function cloudRenewalApiUrl(): string {
  return cloudRenewalWebBase() + '/api/merchant-cloud-renewal'
}

export function cloudRenewalPolicyUrls(): { terms: string; refund: string } | null {
  try {
    const base = cloudRenewalWebBase()
    return { terms: base + '/terms', refund: base + '/refund' }
  } catch { return null }
}

export async function requestCloudRenewal<T>(storeId: string, action: string, extra: Record<string, string> = {}): Promise<T> {
  const token = await getFreshShowcaseAccessToken()
  if (!token) throw new Error('Please sign in again to manage cloud renewal.')
  const response = await fetch(cloudRenewalApiUrl(), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ ...extra, storeId, action }), cache: 'no-store', credentials: 'omit'
  })
  const body = await response.json().catch(() => null)
  if (!response.ok || !body?.ok) throw new Error(body?.error || 'Unable to reach the cloud renewal service.')
  return body as T
}

