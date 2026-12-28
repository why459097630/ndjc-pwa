// The service worker cannot read localStorage. Store device preferences in IndexedDB.
const DATABASE = 'ndjc-notification-push-access'
const STORE = 'stores'

export function setLocalNotificationPushAccess(
  storeId: string, patch: { enabled?: boolean; announcements?: boolean }
): Promise<boolean> {
  if (!storeId || typeof indexedDB === 'undefined') return Promise.resolve(false)
  return new Promise(resolve => {
    let request: IDBOpenDBRequest
    try { request = indexedDB.open(DATABASE, 1) } catch { resolve(false); return }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    }
    request.onerror = request.onblocked = () => resolve(false)
    request.onsuccess = () => {
      const db = request.result
      try {
        const transaction = db.transaction(STORE, 'readwrite')
        const table = transaction.objectStore(STORE)
        const read = table.get(storeId)
        read.onsuccess = () => table.put({ ...(read.result || {}), ...patch }, storeId)
        transaction.oncomplete = () => { db.close(); resolve(true) }
        transaction.onerror = transaction.onabort = () => { db.close(); resolve(false) }
      } catch { db.close(); resolve(false) }
    }
  })
}

export async function closeLocalPushNotifications(storeId: string, announcementsOnly = false): Promise<void> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    const registration = await navigator.serviceWorker.getRegistration()
    for (const notification of await registration?.getNotifications() || []) {
      const data = notification.data as Record<string, unknown> | undefined
      const type = String(data?.push_type || data?.type || '')
      if (String(data?.store_id || data?.storeId || '') === storeId &&
          (!announcementsOnly || type === 'announcement' || type === 'announcements')) notification.close()
    }
  } catch { /* The local preference still applies to new notifications. */ }
}
