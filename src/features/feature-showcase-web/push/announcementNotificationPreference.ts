import { setLocalNotificationPushAccess } from './notificationPushAccess'
import { notificationDeviceAllowsPush } from './notificationDevicePreference'

const NDJC_NOTIFICATION_OPT_IN_ENABLED_STORAGE_KEY = 'ndjc_notification_opt_in_enabled'

const ANNOUNCEMENT_PREFERENCE_EVENT = 'ndjc-announcement-preference'
export function announcementPreferenceKey(storeId: string): string {
  return 'ndjc_announcement_notifications:' + encodeURIComponent(storeId)
}

export function readAnnouncementNotificationPreference(storeId: string): boolean | null {
  if (typeof window === 'undefined') return false
  try {
    const value = window.localStorage.getItem(announcementPreferenceKey(storeId))
    if (value === '1') return true
    if (value === '0') return false
    // A legacy global preference does not identify the stores previously enabled.
    return window.localStorage.getItem(NDJC_NOTIFICATION_OPT_IN_ENABLED_STORAGE_KEY) === '1' ? null : false
  } catch { return false }
}

export function saveAnnouncementNotificationPreference(storeId: string, enabled: boolean): Promise<boolean> {
  if (enabled && !notificationDeviceAllowsPush(storeId)) return Promise.resolve(false)
  window.localStorage.setItem(announcementPreferenceKey(storeId), enabled ? '1' : '0')
  window.dispatchEvent(new CustomEvent(ANNOUNCEMENT_PREFERENCE_EVENT, { detail: storeId }))
  return setLocalNotificationPushAccess(storeId, { announcements: enabled })
}

export function subscribeAnnouncementNotificationPreference(storeId: string, update: () => void): () => void {
  const listener = (event: Event) => {
    if ((event as CustomEvent<string>).detail === storeId) update()
  }
  const storageListener = (event: StorageEvent) => {
    if (event.key === announcementPreferenceKey(storeId) ||
        event.key === NDJC_NOTIFICATION_OPT_IN_ENABLED_STORAGE_KEY) update()
  }
  window.addEventListener(ANNOUNCEMENT_PREFERENCE_EVENT, listener)
  window.addEventListener('storage', storageListener)
  return () => {
    window.removeEventListener(ANNOUNCEMENT_PREFERENCE_EVENT, listener)
    window.removeEventListener('storage', storageListener)
  }
}

