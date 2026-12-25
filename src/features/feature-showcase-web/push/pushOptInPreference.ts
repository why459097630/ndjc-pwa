import { notificationDeviceAllowsPush, readNotificationDevicePreference } from './notificationDevicePreference'

export type PushAudience = 'customer' | 'merchant'

function key(storeId: string, audience: PushAudience, merchantId?: string | null): string {
  return ['ndjc_push_opt_in', encodeURIComponent(storeId), audience,
    ...(audience === 'merchant' ? [encodeURIComponent(merchantId || '')] : [])].join(':')
}

export function hasPushOptIn(storeId: string, audience: PushAudience, merchantId?: string | null): boolean {
  if (typeof window === 'undefined' || !storeId || !notificationDeviceAllowsPush(storeId) || (audience === 'merchant' && !merchantId)) return false
  if (readNotificationDevicePreference(storeId).enabled === true) return true
  try { return window.localStorage.getItem(key(storeId, audience, merchantId)) === '1' } catch { return false }
}

export function savePushOptIn(storeId: string, audience: PushAudience, merchantId?: string | null): void {
  if (typeof window === 'undefined' || !storeId || !notificationDeviceAllowsPush(storeId) || (audience === 'merchant' && !merchantId)) return
  try { window.localStorage.setItem(key(storeId, audience, merchantId), '1') } catch { /* Storage may be unavailable. */ }
}
