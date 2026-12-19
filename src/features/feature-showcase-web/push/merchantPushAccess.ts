// The worker cannot read localStorage. Keep only the local notification permission here.
const DATABASE = 'ndjc-merchant-push-access'
const STORE = 'stores'

export async function setMerchantPushAccess(
  storeId: string,
  mode: 'initialize' | 'enable' | 'disable'
): Promise<boolean> {
  if (!storeId || typeof indexedDB === 'undefined') return false
  return new Promise(resolve => {
    let request: IDBOpenDBRequest
    try { request = indexedDB.open(DATABASE, 1) } catch { resolve(false); return }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    }
    request.onerror = () => resolve(false)
    request.onblocked = () => resolve(false)
    request.onsuccess = () => {
      const db = request.result
      try {
        const transaction = db.transaction(STORE, 'readwrite')
        const table = transaction.objectStore(STORE)
        if (mode === 'initialize') {
          const read = table.get(storeId)
          read.onsuccess = () => { if (read.result === undefined) table.put(true, storeId) }
        } else {
          table.put(mode === 'enable', storeId)
        }
        transaction.oncomplete = () => { db.close(); resolve(true) }
        transaction.onerror = transaction.onabort = () => { db.close(); resolve(false) }
      } catch { db.close(); resolve(false) }
    }
  })
}

export async function disableMerchantPushAccess(storeId: string): Promise<void> {
  await setMerchantPushAccess(storeId, 'disable')
  // Remove already displayed private notifications for this store when supported.
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    const registration = await navigator.serviceWorker.getRegistration()
    const notifications = await registration?.getNotifications()
    for (const notification of notifications || []) {
      const data = notification.data as Record<string, unknown> | undefined
      const audience = String(data?.target_audience || data?.targetAudience || data?.audience || '')
      const role = String(data?.open_as || data?.openAs || '')
      if (String(data?.store_id || data?.storeId || '') === storeId &&
          (role === 'merchant' || audience === 'chat_merchant' || audience === 'appointment_merchant')) {
        notification.close()
      }
    }
  } catch { /* Local authorization is still revoked. */ }
}
