const EVENT = 'ndjc-notification-device-preference'
const key = (store: string) => 'ndjc_notification_device:' + encodeURIComponent(store)

type DevicePreference = { enabled?: boolean; cleanup?: boolean; announcementCleanup?: boolean; merchantId?: string }

function read(store: string): DevicePreference {
  if (typeof window === 'undefined') return {}
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key(store)) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value as DevicePreference : {}
  } catch { return {} }
}

export function readNotificationDevicePreference(store: string): DevicePreference {
  return read(store)
}

export function updateNotificationDevicePreference(store: string, patch: Partial<DevicePreference>): void {
  if (typeof window === 'undefined') return
  const next = { ...read(store), ...patch }
  if (JSON.stringify(next) === JSON.stringify(read(store))) return
  window.localStorage.setItem(key(store), JSON.stringify(next))
  window.dispatchEvent(new CustomEvent(EVENT, { detail: store }))
}

export function subscribeNotificationDevicePreference(store: string, update: (external?: boolean) => void): () => void {
  const local = (e: Event) => { if ((e as CustomEvent<string>).detail === store) update(false) }
  const storage = (e: StorageEvent) => { if (e.key === key(store)) update(true) }
  window.addEventListener(EVENT, local)
  window.addEventListener('storage', storage)
  return () => {
    window.removeEventListener(EVENT, local)
    window.removeEventListener('storage', storage)
  }
}

export function notificationDeviceAllowsPush(store: string): boolean {
  return read(store).enabled !== false
}
