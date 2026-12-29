const NDJC_DEV_KILL_SERVICE_WORKER = false
const NDJC_SW_VERSION = 'ndjc-pwa-1.0.0-20261224090959'
const NDJC_STATIC_CACHE = `${NDJC_SW_VERSION}-static`
const NDJC_NAVIGATION_CACHE = `${NDJC_SW_VERSION}-navigation`
const NDJC_CACHE_PREFIX = 'ndjc-pwa-'
const NDJC_OFFLINE_URL = '/offline.html'
const NDJC_NAVIGATION_CACHE_LIMIT = 30

// Local, bounded diagnostics contain no notification text, subscription or account IDs.
const NDJC_PUSH_DIAGNOSTICS_DB = 'ndjc-push-diagnostics'
const NDJC_PUSH_DIAGNOSTICS_LIMIT = 100

function ndjcRecordPushDiagnostic(record) {
  if (typeof indexedDB === 'undefined') return Promise.resolve(false)
  return new Promise(resolve => {
    let finished = false
    const finish = value => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      resolve(value)
    }
    // Diagnostics must never delay delivery indefinitely if storage is blocked.
    const timer = setTimeout(() => finish(false), 1500)
    let request
    try { request = indexedDB.open(NDJC_PUSH_DIAGNOSTICS_DB, 1) } catch { finish(false); return }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('events')) {
        request.result.createObjectStore('events', { autoIncrement: true })
      }
    }
    request.onerror = request.onblocked = () => finish(false)
    request.onsuccess = () => {
      const db = request.result
      if (finished) { db.close(); return }
      try {
        const transaction = db.transaction('events', 'readwrite')
        const events = transaction.objectStore('events')
        events.add(record)
        const count = events.count()
        count.onsuccess = () => {
          if (count.result <= NDJC_PUSH_DIAGNOSTICS_LIMIT) return
          const cursor = events.openCursor()
          let remaining = count.result - NDJC_PUSH_DIAGNOSTICS_LIMIT
          cursor.onsuccess = () => {
            if (!cursor.result || remaining <= 0) return
            cursor.result.delete()
            remaining--
            if (remaining > 0) cursor.result.continue()
          }
        }
        transaction.oncomplete = () => { db.close(); finish(true) }
        transaction.onerror = transaction.onabort = () => { db.close(); finish(false) }
      } catch { db.close(); finish(false) }
    }
  })
}

function ndjcPushDiagnosticType(payload) {
  const type = ndjcPushTypeForRoute(payload)
  return ['chat', 'chat_message', 'message', 'appointment', 'booking', 'bookings',
    'appointment_created', 'appointment_status', 'appointment_reminder', 'appointment_cancelled',
    'announcement', 'announcements'].includes(type) ? type : 'other'
}

function ndjcPushDiagnosticErrorName(error) {
  const name = error && error.name
  return ['AbortError', 'InvalidStateError', 'NotAllowedError', 'SecurityError',
    'TypeError', 'DataError', 'UnknownError'].includes(name) ? name : 'Error'
}

function ndjcPushDisplayFailureReason(error) {
  const message = String(error && error.message || '').toLowerCase()
  if ((typeof Notification !== 'undefined' && Notification.permission !== 'granted') ||
      /permission|not allowed|not granted/.test(message)) return 'notification-permission-unavailable'
  if (error && error.name === 'TypeError') return 'notification-options-or-type-error'
  return 'show-notification-rejected'
}

const NDJC_APP_SHELL_URLS = [
  NDJC_OFFLINE_URL,
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-192.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/push/chat-badge.svg',
  '/icons/push/appointment-badge.svg',
  '/icons/push/announcement-badge.svg'
]

function ndjcIsSameOriginUrl(url) {
  return url.origin === self.location.origin
}

function ndjcIsApiLikeRequest(url) {
  const pathname = url.pathname || ''

  return (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/auth/') ||
    pathname.startsWith('/rest/') ||
    pathname.startsWith('/storage/') ||
    pathname.includes('/auth/v1/') ||
    pathname.includes('/rest/v1/') ||
    pathname.includes('/storage/v1/') ||
    url.hostname.endsWith('.supabase.co')
  )
}

function ndjcIsHtmlNavigationRequest(request) {
  return request.mode === 'navigate'
}

function ndjcIsStoreManifestRequest(url) {
  const pathname = url.pathname || ''

  return pathname.startsWith('/pwa/') && pathname.endsWith('/manifest.webmanifest')
}

function ndjcIsStaticAssetRequest(url) {
  const pathname = url.pathname || ''

  return (
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/icons/') ||
    ndjcIsStoreManifestRequest(url) ||
    pathname === NDJC_OFFLINE_URL ||
    pathname === '/favicon.ico'
  )
}

function ndjcIsCacheableStaticResponse(response) {
  if (!response || response.status !== 200) {
    return false
  }

  const responseType = response.type || ''

  return responseType === 'basic' || responseType === 'cors'
}

function ndjcIsCacheableNavigationResponse(response) {
  if (!response || response.status !== 200) {
    return false
  }

  const responseType = response.type || ''
  const contentType = response.headers ? response.headers.get('content-type') || '' : ''

  return (
    (responseType === 'basic' || responseType === 'cors') &&
    contentType.toLowerCase().includes('text/html')
  )
}

async function ndjcStaleWhileRevalidate(request) {
  const cache = await caches.open(NDJC_STATIC_CACHE)
  const cachedResponse = await cache.match(request)

  const networkPromise = fetch(request)
    .then(response => {
      if (ndjcIsCacheableStaticResponse(response)) {
        cache.put(request, response.clone())
      }

      return response
    })
    .catch(error => {
      if (cachedResponse) {
        return cachedResponse
      }

      throw error
    })

  return cachedResponse || networkPromise
}

async function ndjcNetworkFirstStoreManifest(request) {
  const cache = await caches.open(NDJC_STATIC_CACHE)

  try {
    const networkResponse = await fetch(request)

    if (ndjcIsCacheableStaticResponse(networkResponse)) {
      await cache.put(request, networkResponse.clone())
    }

    return networkResponse
  } catch (error) {
    const cachedResponse = await cache.match(request)

    if (cachedResponse) {
      return cachedResponse
    }

    throw error
  }
}

async function ndjcCachedOfflinePage() {
  try {
    const staticCache = await caches.open(NDJC_STATIC_CACHE)
    const offlinePage = await staticCache.match(NDJC_OFFLINE_URL)

    if (offlinePage) return offlinePage
  } catch {}

  return new Response(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title></head><body><main style="font-family:Arial,sans-serif;padding:24px"><h1>Offline</h1><p>The app shell is not available yet. Connect to the internet and open the app once.</p></main></body></html>',
      {
        status: 503,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store'
        }
      }
  )
}

// Cache only public PWA shells. Query parameters remain available to the page.
function ndjcNavigationCacheKey(request) {
  const url = new URL(request.url)
  if (!/^\/pwa\/[^/]+\/?$/.test(url.pathname)) return null
  url.search = ''
  url.hash = ''
  return url.href
}

async function ndjcTrimNavigationCache(cache) {
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - NDJC_NAVIGATION_CACHE_LIMIT))
    .map(key => cache.delete(key)))
}

function ndjcNetworkFirstNavigation(request, event) {
  const cachePromise = caches.open(NDJC_NAVIGATION_CACHE).catch(() => null)
  const cacheKey = ndjcNavigationCacheKey(request)
  const cachedPage = cachePromise.then(cache => cacheKey ? cache?.match(cacheKey) : null).catch(() => null)
  const network = fetch(request)

  // Clone immediately, before the response body can be consumed by the page.
  const save = network.then(async response => {
    if (!cacheKey || !ndjcIsCacheableNavigationResponse(response)) return
    const copy = response.clone()
    const cache = await cachePromise
    if (cache) {
      await cache.put(cacheKey, copy)
      await ndjcTrimNavigationCache(cache)
    }
  }).catch(() => {})
  event.waitUntil(save)

  return (async () => {
    let timer
    try {
      const timeout = new Promise(resolve => {
        timer = setTimeout(() => resolve(null), 2500)
      })
      const response = await Promise.race([network, timeout])
      if (response) return response
      const cached = await cachedPage
      if (cached) return cached
      return await network
    } catch {
      return (await cachedPage) || await ndjcCachedOfflinePage()
    } finally {
      clearTimeout(timer)
    }
  })()
}

function ndjcCacheFirstNextAsset(request, event) {
  const cachePromise = caches.open(NDJC_STATIC_CACHE).catch(() => null)
  const result = (async () => {
    const cache = await cachePromise
    const cached = await cache?.match(request).catch(() => null)
    if (cached) return { response: cached, saved: Promise.resolve() }
    const response = await fetch(request)
    const copy = cache && ndjcIsCacheableStaticResponse(response) ? response.clone() : null
    const saved = copy ? cache.put(request, copy).catch(() => {}) : Promise.resolve()
    return { response, saved }
  })()
  event.waitUntil(result.then(value => value.saved).catch(() => {}))
  return result.then(value => value.response)
}

self.addEventListener('install', event => {
  if (NDJC_DEV_KILL_SERVICE_WORKER) {
    self.skipWaiting()
    return
  }

  event.waitUntil(
    caches.open(NDJC_STATIC_CACHE)
      .then(cache => cache.addAll(NDJC_APP_SHELL_URLS))
  )
})

self.addEventListener('activate', event => {
  if (NDJC_DEV_KILL_SERVICE_WORKER) {
    event.waitUntil(
      caches.keys()
        .then(keys => Promise.all(keys.map(key => caches.delete(key))))
        .then(() => self.clients.claim())
        .then(() => self.registration.unregister())
        .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
        .then(clients => {
          clients.forEach(client => {
            client.navigate(client.url)
          })
        })
    )
    return
  }

  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith(NDJC_CACHE_PREFIX) && !key.startsWith(NDJC_SW_VERSION))
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  if (NDJC_DEV_KILL_SERVICE_WORKER) {
    return
  }

  const request = event.request

  if (!request || request.method !== 'GET') {
    return
  }

  let url

  try {
    url = new URL(request.url)
  } catch (error) {
    return
  }

  if (!ndjcIsSameOriginUrl(url)) {
    return
  }

  if (ndjcIsApiLikeRequest(url)) {
    return
  }

  if (ndjcIsHtmlNavigationRequest(request)) {
    event.respondWith(ndjcNetworkFirstNavigation(request, event))
    return
  }

  if (ndjcIsStoreManifestRequest(url)) {
    event.respondWith(ndjcNetworkFirstStoreManifest(request))
    return
  }

  if (!ndjcIsStaticAssetRequest(url)) {
    return
  }

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(ndjcCacheFirstNextAsset(request, event))
    return
  }

  event.respondWith(ndjcStaleWhileRevalidate(request))
})

const NDJC_CHAT_VISIBILITY_GRACE_MS = 8000
const ndjcVisibleChatClients = new Map()

function ndjcNormalizeText(value) {
  return String(value || '').trim()
}

const NDJC_DEFAULT_NOTIFICATION_ICON = '/icons/icon-192.png'
const NDJC_DEFAULT_NOTIFICATION_BADGE = '/icons/maskable-192.png'

function ndjcNormalizeNotificationImageUrl(value) {
  const url = ndjcNormalizeText(value)

  if (!url) return ''
  if (url.startsWith('/')) return url
  if (url.startsWith('https://')) return url
  if (url.startsWith('http://')) return url

  return ''
}

function ndjcPushTypeForBadge(payload) {
  return ndjcNormalizeText(
    payload && (
      payload.push_type ||
      payload.pushType ||
      payload.type ||
      payload.ndjcPushType
    )
  ).toLowerCase()
}

function ndjcBadgeForPushType(payload) {
  const type = ndjcPushTypeForBadge(payload)

  if (type === 'chat' || type === 'message' || type === 'chat_message') {
    return '/icons/push/chat-badge.svg'
  }

  if (
    type === 'appointment' ||
    type === 'booking' ||
    type === 'appointment_created' ||
    type === 'appointment_status' ||
    type === 'appointment_reminder' ||
    type === 'appointment_cancelled'
  ) {
    return '/icons/push/appointment-badge.svg'
  }

  if (type === 'announcement' || type === 'announcements') {
    return '/icons/push/announcement-badge.svg'
  }

  return NDJC_DEFAULT_NOTIFICATION_BADGE
}

function ndjcNotificationIconForPayload(payload) {
  return ndjcNormalizeNotificationImageUrl(payload && payload.notification_icon) ||
    ndjcNormalizeNotificationImageUrl(payload && payload.notificationIcon) ||
    ndjcNormalizeNotificationImageUrl(payload && payload.icon) ||
    NDJC_DEFAULT_NOTIFICATION_ICON
}

function ndjcNotificationBadgeForPayload(payload) {
  return ndjcNormalizeNotificationImageUrl(payload && payload.notification_badge) ||
    ndjcNormalizeNotificationImageUrl(payload && payload.notificationBadge) ||
    ndjcNormalizeNotificationImageUrl(payload && payload.badge) ||
    ndjcBadgeForPushType(payload)
}

function ndjcNowMs() {
  return Date.now()
}

function ndjcRememberChatVisibility(clientId, payload) {
  const key = ndjcNormalizeText(clientId)
  if (!key) return

  const visible = Boolean(payload && payload.visible)
  const conversationId = ndjcNormalizeText(payload && (payload.conversation_id || payload.conversationId))
  const screen = ndjcNormalizeText(payload && payload.screen)
  const appClientId = ndjcNormalizeText(payload && (payload.client_id || payload.clientId))
  const chatRole = ndjcNormalizeText(payload && (payload.chat_role || payload.chatRole))
  const updatedAt = ndjcNowMs()

  if (!visible || !conversationId) {
    ndjcVisibleChatClients.delete(key)
    return
  }

  ndjcVisibleChatClients.set(key, {
    conversation_id: conversationId,
    client_id: appClientId,
    chat_role: chatRole,
    screen,
    updated_at: updatedAt
  })
}

function ndjcPruneChatVisibility() {
  const now = ndjcNowMs()
  const maxAgeMs = 5 * 60 * 1000

  ndjcVisibleChatClients.forEach((value, key) => {
    const updatedAt = Number(value && value.updated_at ? value.updated_at : 0)

    if (!updatedAt || now - updatedAt > maxAgeMs) {
      ndjcVisibleChatClients.delete(key)
    }
  })
}

function ndjcIsChatPushPayload(payload) {
  const type = ndjcNormalizeText(payload && (payload.type || payload.push_type || payload.pushType)).toLowerCase()
  return type === 'chat' || type === 'chat_message' || type === 'message'
}

function ndjcPayloadConversationId(payload) {
  return ndjcNormalizeText(payload && (payload.conversation_id || payload.conversationId))
}

function ndjcPayloadStoreId(payload) {
  return ndjcNormalizeText(payload && (payload.store_id || payload.storeId))
}

function ndjcPayloadOpenAs(payload) {
  return ndjcNormalizeText(payload && (payload.open_as || payload.openAs)).toLowerCase()
}

function ndjcVisibleChatRole(value) {
  const role = ndjcNormalizeText(value && (value.chat_role || value.chatRole)).toLowerCase()

  if (role === 'merchant') {
    return 'merchant'
  }

  if (role === 'client' || role === 'customer' || role === 'user') {
    return 'client'
  }

  return ''
}

function ndjcPushOpenAsRole(payload) {
  const openAs = ndjcPayloadOpenAs(payload)

  if (openAs === 'merchant') {
    return 'merchant'
  }

  if (openAs === 'client' || openAs === 'customer' || openAs === 'user') {
    return 'client'
  }

  return ''
}

function ndjcChatVisibilityForWindowClient(client) {
  if (!client || !client.id) {
    return null
  }

  return ndjcVisibleChatClients.get(client.id) || null
}

function ndjcWindowClientMatchesVisibleConversation(client, payload) {
  if (!ndjcIsChatPushPayload(payload)) {
    return false
  }

  const conversationId = ndjcPayloadConversationId(payload)
  if (!conversationId) {
    return false
  }

  const visibleState = ndjcChatVisibilityForWindowClient(client)
  if (!visibleState) {
    return false
  }

  const updatedAt = Number(visibleState && visibleState.updated_at ? visibleState.updated_at : 0)
  if (!updatedAt || ndjcNowMs() - updatedAt > NDJC_CHAT_VISIBILITY_GRACE_MS) {
    return false
  }

  return ndjcNormalizeText(visibleState.conversation_id) === conversationId
}

function ndjcWindowClientMatchesVisibleRole(client, payload) {
  const pushRole = ndjcPushOpenAsRole(payload)
  if (!pushRole) {
    return false
  }

  const visibleState = ndjcChatVisibilityForWindowClient(client)
  if (!visibleState) {
    return false
  }

  return ndjcVisibleChatRole(visibleState) === pushRole
}

function ndjcShouldSuppressVisibleChatNotification(payload) {
  if (!ndjcIsChatPushPayload(payload)) {
    return false
  }

  const conversationId = ndjcPayloadConversationId(payload)
  if (!conversationId) {
    return false
  }

  ndjcPruneChatVisibility()

  const now = ndjcNowMs()

  for (const value of ndjcVisibleChatClients.values()) {
    const visibleConversationId = ndjcNormalizeText(value && value.conversation_id)
    const updatedAt = Number(value && value.updated_at ? value.updated_at : 0)

    if (!updatedAt || now - updatedAt > NDJC_CHAT_VISIBILITY_GRACE_MS) {
      continue
    }

    if (visibleConversationId !== conversationId) {
      continue
    }

    const pushRole = ndjcPushOpenAsRole(payload)
    if (!pushRole || ndjcVisibleChatRole(value) !== pushRole) continue
    return true
  }

  return false
}

async function ndjcHasVisibleChatWindow(payload) {
  if (!ndjcShouldSuppressVisibleChatNotification(payload)) return false
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  return windows.some(client => client.visibilityState === 'visible' &&
    ndjcWindowClientMatchesVisibleConversation(client, payload) &&
    ndjcWindowClientMatchesVisibleRole(client, payload))
}

function ndjcBuildChatPushMessage(payload, title, body) {
  return {
    type: 'NDJC_CHAT_PUSH_RECEIVED',
    push_type: 'chat_message',
    conversation_id: ndjcPayloadConversationId(payload),
    conversationId: ndjcPayloadConversationId(payload),
    sender_role: ndjcNormalizeText(payload && (payload.sender_role || payload.senderRole)),
    sender_client_id: ndjcNormalizeText(payload && (payload.sender_client_id || payload.senderClientId)),
    target_client_id: ndjcNormalizeText(payload && (payload.target_client_id || payload.targetClientId)),
    target_audience: ndjcNormalizeText(payload && (payload.target_audience || payload.targetAudience || payload.audience)),
    open_as: ndjcNormalizeText(payload && (payload.open_as || payload.openAs)),
    store_id: ndjcPayloadStoreId(payload),
    storeId: ndjcPayloadStoreId(payload),
    title: String(title || ''),
    body: String(body || ''),
    payload
  }
}

async function ndjcBroadcastToWindowClients(message) {
  const windowClients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true
  })

  windowClients.forEach(client => {
    client.postMessage(message)
  })

  return windowClients.length
}

self.addEventListener('message', event => {
  const payload = event.data || {}

  if (!payload) {
    return
  }

  if (payload.type === 'NDJC_PUSH_DIAGNOSTICS_VERSION') {
    if (event.ports && event.ports[0]) event.ports[0].postMessage({ version: NDJC_SW_VERSION })
    return
  }

  if (payload.type === 'NDJC_SKIP_WAITING') {
    self.skipWaiting()
    return
  }

  if (payload.type !== 'NDJC_CHAT_VISIBILITY') {
    return
  }

  ndjcRememberChatVisibility(event.source && event.source.id, payload)
})

// Private merchant notifications require a local grant for the same store.
function ndjcNeedsMerchantPushAccess(payload) {
  const audience = ndjcNormalizeText(payload && (payload.target_audience || payload.targetAudience || payload.audience)).toLowerCase()
  const role = ndjcPushOpenAsRole(payload)
  if (role === 'merchant' || audience === 'chat_merchant' || audience === 'appointment_merchant') return true
  const type = ndjcPushTypeForRoute(payload)
  const privateType = ['chat', 'message', 'chat_message', 'appointment', 'booking', 'bookings',
    'appointment_created', 'appointment_status', 'appointment_reminder', 'appointment_cancelled'].includes(type)
  return privateType && !role && audience !== 'chat_client' && audience !== 'appointment_client'
}

function ndjcHasMerchantPushAccess(payload, details) {
  if (!ndjcNeedsMerchantPushAccess(payload)) return Promise.resolve(true)
  const storeId = ndjcPayloadStoreId(payload)
  const denied = reason => { if (details) details.merchant = reason; return false }
  if (!storeId) return Promise.resolve(denied('missing-store-id'))
  if (typeof indexedDB === 'undefined') return Promise.resolve(denied('merchant-storage-unavailable'))
  return new Promise(resolve => {
    let request
    try { request = indexedDB.open('ndjc-merchant-push-access', 1) } catch { resolve(denied('merchant-storage-unavailable')); return }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('stores')) request.result.createObjectStore('stores')
    }
    request.onerror = request.onblocked = () => resolve(denied('merchant-storage-unavailable'))
    request.onsuccess = () => {
      const db = request.result
      try {
        const transaction = db.transaction('stores', 'readonly')
        const read = transaction.objectStore('stores').get(storeId)
        read.onsuccess = () => resolve(read.result === true || denied('merchant-access-not-granted'))
        read.onerror = () => resolve(denied('merchant-storage-unavailable'))
        transaction.oncomplete = transaction.onerror = transaction.onabort = () => db.close()
      } catch { db.close(); resolve(denied('merchant-storage-unavailable')) }
    }
  })
}

// Local notification settings also apply while server cleanup is offline.
function ndjcHasLocalNotificationAccess(payload, details) {
  const storeId = ndjcPayloadStoreId(payload)
  if (!storeId) return Promise.resolve(true)
  const denied = reason => { if (details) details.local = reason; return false }
  if (typeof indexedDB === 'undefined') return Promise.resolve(denied('local-storage-unavailable'))
  return new Promise(resolve => {
    let request
    try { request = indexedDB.open('ndjc-notification-push-access', 1) } catch { resolve(denied('local-storage-unavailable')); return }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('stores')) request.result.createObjectStore('stores')
    }
    request.onerror = request.onblocked = () => resolve(denied('local-storage-unavailable'))
    request.onsuccess = () => {
      const db = request.result
      try {
        const transaction = db.transaction('stores', 'readonly')
        const read = transaction.objectStore('stores').get(storeId)
        read.onsuccess = () => {
          const preference = read.result || {}
          const type = ndjcPushTypeForRoute(payload)
          if (preference.enabled === false) { resolve(denied('notifications-disabled')); return }
          if (['announcement', 'announcements'].includes(type) && preference.announcements === false) {
            resolve(denied('announcements-disabled')); return
          }
          resolve(true)
        }
        read.onerror = () => resolve(denied('local-storage-unavailable'))
        transaction.oncomplete = transaction.onerror = transaction.onabort = () => db.close()
      } catch { db.close(); resolve(denied('local-storage-unavailable')) }
    }
  })
}

function ndjcHasNotificationAccess(payload) {
  return Promise.all([ndjcHasLocalNotificationAccess(payload), ndjcHasMerchantPushAccess(payload)])
    .then(([local, merchant]) => local && merchant)
}

self.addEventListener('push', event => {
  let rawData = {}
  let rawText = ''

  try {
    rawText = event.data ? event.data.text() : ''
    rawData = rawText ? JSON.parse(rawText) : {}
  } catch (error) {
    rawData = {
      title: 'NDJC',
      body: rawText || ''
    }
  }

  const notificationData =
    rawData && typeof rawData.notification === 'object' && rawData.notification !== null
      ? rawData.notification
      : {}

  const nestedData =
    rawData && typeof rawData.data === 'object' && rawData.data !== null
      ? rawData.data
      : {}

  const mergedData = {
    ...rawData,
    ...notificationData,
    ...nestedData
  }

  const fallbackNotificationTitle = String(
    mergedData.notification_app_name ||
    mergedData.notificationAppName ||
    mergedData.app_name ||
    mergedData.appName ||
    'NDJC'
  )

  const title = String(
    mergedData.title ||
    notificationData.title ||
    nestedData.title ||
    fallbackNotificationTitle
  )

  const body = String(
    mergedData.body ||
    notificationData.body ||
    nestedData.body ||
    'Open the app to view details.'
  )

  const notificationPayload = {
    ...mergedData,
    raw_push_payload: rawData
  }

  delete notificationPayload.notification
  delete notificationPayload.title
  delete notificationPayload.body

  const notificationIcon = ndjcNotificationIconForPayload(notificationPayload)
  const notificationBadge = ndjcNotificationBadgeForPayload(notificationPayload)
  const notificationPushType = String(
    notificationPayload.push_type ||
    notificationPayload.pushType ||
    notificationPayload.type ||
    'generic'
  ).trim().toLowerCase()
  const notificationConversationId = String(
    notificationPayload.conversation_id ||
    notificationPayload.conversationId ||
    ''
  ).trim()
  const notificationAppointmentId = String(
    notificationPayload.appointment_id ||
    notificationPayload.appointmentId ||
    ''
  ).trim()
  const notificationAnnouncementId = String(
    notificationPayload.announcement_id ||
    notificationPayload.announcementId ||
    ''
  ).trim()

  const notificationBaseTag = notificationConversationId
    ? `${notificationPushType}:conversation:${notificationConversationId}`
    : notificationAppointmentId
      ? `${notificationPushType}:appointment:${notificationAppointmentId}`
      : notificationAnnouncementId
        ? `${notificationPushType}:announcement:${notificationAnnouncementId}`
        : `${notificationPushType || 'generic'}:ndjc-notification`

  const notificationEventKey = String(
    notificationPayload.message_id ||
    notificationPayload.messageId ||
    notificationPayload.notification_id ||
    notificationPayload.notificationId ||
    notificationPayload.appointment_status ||
    notificationPayload.appointmentStatus ||
    notificationPayload.status ||
    notificationPayload.created_at ||
    notificationPayload.createdAt ||
    notificationPayload.updated_at ||
    notificationPayload.updatedAt ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  ).trim()

  const notificationTag = `${notificationBaseTag}:event:${notificationEventKey}`

  const shouldRenotify = true

  const options = {
    body,
    icon: notificationIcon,
    badge: notificationBadge,
    tag: notificationTag,
    renotify: shouldRenotify,
    silent: false,
    vibrate: [200, 100, 200],
    timestamp: Date.now(),
    requireInteraction: false,
    data: notificationPayload,
    actions: [
      {
        action: 'open',
        title: 'Open'
      }
    ]
  }

  const isChatPush = ndjcIsChatPushPayload(notificationPayload)
  const shouldSuppressVisibleChatNotification = ndjcShouldSuppressVisibleChatNotification(notificationPayload)
  const chatPushMessage = isChatPush
    ? ndjcBuildChatPushMessage(notificationPayload, title, body)
    : null

  // A trace identifies only this invocation, without exposing message or account IDs.
  const trace = Math.random().toString(36).slice(2) + '-' + Date.now().toString(36)
  const diagnosticStore = ndjcPayloadStoreId(notificationPayload)
  const diagnosticType = ndjcPushDiagnosticType(notificationPayload)
  const record = (phase, reason, errorName) => ndjcRecordPushDiagnostic({
    trace, time: Date.now(), storeId: diagnosticStore, type: diagnosticType,
    version: NDJC_SW_VERSION, phase, reason: reason || '', errorName: errorName || ''
  })
  const received = record('received')
  const accessDetails = {}
  let stage = 'access'

  event.waitUntil(
    Promise.all([
      ndjcHasLocalNotificationAccess(notificationPayload, accessDetails),
      ndjcHasMerchantPushAccess(notificationPayload, accessDetails)
    ])
      .then(async ([local, merchant]) => {
        if (!local || !merchant) {
          await record('skipped', !local ? (accessDetails.local || 'local-access-denied') : (accessDetails.merchant || 'merchant-access-denied'))
          return false
        }
        stage = 'broadcast'
        if (!chatPushMessage) {
          return ndjcBroadcastToWindowClients({
            type: 'NDJC_NOTIFICATION_RECEIVED',
            store_id: ndjcPayloadStoreId(notificationPayload),
            push_type: ndjcPushTypeForRoute(notificationPayload)
          })
        }

        return ndjcBroadcastToWindowClients(chatPushMessage).then(count => {
          console.log('[NDJC_SW_BROADCAST_CHAT_PUSH_TO_CLIENTS]', {
            count,
            conversation_id: chatPushMessage.conversation_id,
            sender_role: chatPushMessage.sender_role,
            sender_client_id: chatPushMessage.sender_client_id,
            target_client_id: chatPushMessage.target_client_id,
            target_audience: chatPushMessage.target_audience
          })

          return true
        })
      })
      .then(async allowed => {
        if (allowed === false) return null
        stage = 'visibility'
        if (shouldSuppressVisibleChatNotification && await ndjcHasVisibleChatWindow(notificationPayload)) {
          await record('skipped', 'visible-chat-conversation')
          console.log('[NDJC_SW_SUPPRESS_VISIBLE_CHAT_NOTIFICATION]', {
            reason: 'visible_chat_conversation',
            conversation_id: ndjcPayloadConversationId(notificationPayload),
            payload: notificationPayload
          })
          return null
        }

        stage = 'show'
        await self.registration.showNotification(title, options)
        await record('display-request-accepted')
        console.log('[NDJC_SW_SHOW_NOTIFICATION_OK]', { title, body })
        return null
      })
      .catch(async error => {
        await record(stage === 'show' ? 'display-failed' : 'processing-failed',
          stage === 'show' ? ndjcPushDisplayFailureReason(error) : stage, ndjcPushDiagnosticErrorName(error))
        console.error('[NDJC_SW_SHOW_NOTIFICATION_ERROR]', {
          name: error && error.name ? error.name : null,
          message: error && error.message ? error.message : String(error)
        })
      })
      .finally(() => received)
  )
})

function ndjcPushTypeForRoute(payload) {
  return ndjcNormalizeText(payload && (payload.push_type || payload.pushType || payload.type)).toLowerCase()
}

function ndjcPayloadStoreId(payload) {
  return ndjcNormalizeText(payload && (payload.store_id || payload.storeId))
}

function ndjcPwaBaseRouteForPushPayload(payload) {
  const storeId = ndjcPayloadStoreId(payload)

  if (!storeId) {
    return '/'
  }

  return `/pwa/${encodeURIComponent(storeId)}`
}

function ndjcContextRouteForPushPayload(payload) {
  const pushType = ndjcPushTypeForRoute(payload)

  if (pushType === 'chat' || pushType === 'message' || pushType === 'chat_message') {
    return 'chat'
  }

  if (pushType === 'announcement' || pushType === 'announcements') {
    return 'announcements'
  }

  if (
    pushType === 'appointment' ||
    pushType === 'booking' ||
    pushType === 'bookings' ||
    pushType === 'appointment_created' ||
    pushType === 'appointment_status' ||
    pushType === 'appointment_reminder' ||
    pushType === 'appointment_cancelled'
  ) {
    return 'appointments'
  }

  return pushType || 'home'
}

function ndjcIsPwaRoute(value) {
  const text = ndjcNormalizeText(value)

  if (!text) return false

  try {
    const url = new URL(text, self.location.origin)
    return url.origin === self.location.origin && url.pathname.startsWith('/pwa/')
  } catch (error) {
    return text.startsWith('/pwa/')
  }
}

function ndjcRouteForPushPayload(payloadInput) {
  const payload = payloadInput && typeof payloadInput === 'object' ? payloadInput : {}
  const explicitUrl = ndjcNormalizeText(payload.url)
  const explicitRoute = ndjcNormalizeText(payload.route)
  const baseRoute = ndjcPwaBaseRouteForPushPayload(payload)

  if (explicitUrl && ndjcIsPwaRoute(explicitUrl)) {
    return explicitUrl
  }

  if (explicitRoute && ndjcIsPwaRoute(explicitRoute)) {
    return explicitRoute
  }

  if (baseRoute !== '/') {
    return baseRoute
  }

  if (explicitUrl) {
    return explicitUrl
  }

  if (explicitRoute) {
    return explicitRoute
  }

  return '/'
}

function appendPushPayloadToRoute(routeInput, payloadInput) {
  const payload = payloadInput && typeof payloadInput === 'object' ? payloadInput : {}
  const route = routeInput || ndjcRouteForPushPayload(payload)
  const contextRoute = ndjcContextRouteForPushPayload(payload)

  let url
  try {
    url = new URL(route, self.location.origin)
  } catch (error) {
    url = new URL('/', self.location.origin)
  }

  const pushType = ndjcPushTypeForRoute(payload)
  const conversationId = payload.conversation_id || payload.conversationId
  const announcementId = payload.announcement_id || payload.announcementId
  const appointmentId = payload.appointment_id || payload.appointmentId
  const appointmentStatus = payload.appointment_status || payload.appointmentStatus || payload.status
  const openAs = payload.open_as || payload.openAs
  const storeId = payload.store_id || payload.storeId
  const targetClientId = payload.target_client_id || payload.targetClientId
  const senderClientId = payload.sender_client_id || payload.senderClientId
  const audience = payload.target_audience || payload.targetAudience || payload.audience
  const pushRouteSource = payload.push_route_source || payload.pushRouteSource || payload.source || 'notification_click'

  const mappings = [
    ['push_type', pushType],
    ['type', pushType],
    ['store_id', storeId],
    ['storeId', storeId],
    ['conversation_id', conversationId],
    ['conversationId', conversationId],
    ['announcement_id', announcementId],
    ['announcementId', announcementId],
    ['appointment_id', appointmentId],
    ['appointmentId', appointmentId],
    ['appointment_status', appointmentStatus],
    ['appointmentStatus', appointmentStatus],
    ['status', appointmentStatus],
    ['open_as', openAs],
    ['openAs', openAs],
    ['target_client_id', targetClientId],
    ['targetClientId', targetClientId],
    ['sender_client_id', senderClientId],
    ['senderClientId', senderClientId],
    ['target_audience', audience],
    ['targetAudience', audience],
    ['push_route_source', pushRouteSource],
    ['pushRouteSource', pushRouteSource],
    ['source', pushRouteSource],
    ['context_route', contextRoute],
    ['contextRoute', contextRoute],
    ['route', contextRoute]
  ]

  mappings.forEach(([key, value]) => {
    const text = String(value || '').trim()
    if (text) {
      url.searchParams.set(key, text)
    }
  })

  return `${url.pathname}${url.search}${url.hash}`
}
function ndjcStoreIdFromClientUrl(clientUrlInput) {
  try {
    const url = new URL(clientUrlInput)
    const match = url.pathname.match(/^\/pwa\/([^/?#]+)/)

    if (!match) {
      return ''
    }

    return decodeURIComponent(match[1] || '').trim()
  } catch (error) {
    return ''
  }
}

function ndjcSameOriginWindowClient(client) {
  try {
    const url = new URL(client.url)
    return url.origin === self.location.origin
  } catch (error) {
    return false
  }
}

function ndjcFindBestWindowClientForPush(clientsInput, payloadInput) {
  const payload = payloadInput && typeof payloadInput === 'object' ? payloadInput : {}
  const storeId = ndjcPayloadStoreId(payload)
  const isChatPush = ndjcIsChatPushPayload(payload)
  const pushRole = ndjcPushOpenAsRole(payload)

  const sameOriginClients = clientsInput.filter(client => {
    return client && 'focus' in client && ndjcSameOriginWindowClient(client)
  })

  if (!sameOriginClients.length) {
    return null
  }

  const sameStoreClients = storeId
    ? sameOriginClients.filter(client => ndjcStoreIdFromClientUrl(client.url) === storeId)
    : sameOriginClients

  if (!sameStoreClients.length) {
    return null
  }

  if (isChatPush) {
    if (pushRole) {
      const sameConversationAndRoleClient = sameStoreClients.find(client => {
        return ndjcWindowClientMatchesVisibleConversation(client, payload) &&
          ndjcWindowClientMatchesVisibleRole(client, payload)
      })

      if (sameConversationAndRoleClient) {
        return sameConversationAndRoleClient
      }

      const sameRoleClient = sameStoreClients.find(client => {
        return ndjcWindowClientMatchesVisibleRole(client, payload)
      })

      if (sameRoleClient) {
        return sameRoleClient
      }

      return sameStoreClients[0]
    }

    const sameConversationClient = sameStoreClients.find(client => {
      return ndjcWindowClientMatchesVisibleConversation(client, payload)
    })

    if (sameConversationClient) {
      return sameConversationClient
    }
  }

  return sameStoreClients[0]
}

function ndjcBuildPushRouteMessage(routeWithPayload, payloadInput) {
  const payload = payloadInput && typeof payloadInput === 'object' ? payloadInput : {}

  return {
    type: 'NDJC_PUSH_ROUTE',
    route: routeWithPayload,
    payload: {
      ...payload,
      route: routeWithPayload,
      push_type: payload.push_type || payload.pushType || payload.type,
      type: payload.type || payload.push_type || payload.pushType,
      push_route_source: 'notification_click',
      pushRouteSource: 'notification_click',
      source: 'notification_click',
      context_route: ndjcContextRouteForPushPayload(payload),
      contextRoute: ndjcContextRouteForPushPayload(payload)
    }
  }
}

// Fall back to navigation when the focused window cannot acknowledge the route.
function ndjcFocusAnnouncementClient(client, routeWithPayload, payload) {
  return new Promise(resolve => {
    const channel = new MessageChannel()
    const timer = setTimeout(() => {
      channel.port1.close()
      resolve(false)
    }, 1500)
    channel.port1.onmessage = event => {
      if (event.data !== 'received') return
      clearTimeout(timer)
      channel.port1.close()
      resolve(true)
    }
    try {
      client.postMessage(ndjcBuildPushRouteMessage(routeWithPayload, payload), [channel.port2])
    } catch (error) {
      clearTimeout(timer)
      channel.port1.close()
      resolve(false)
    }
  }).then(async received => {
    const target = received ? client :
      await client.navigate(new URL(routeWithPayload, self.location.origin).href)
    return target && 'focus' in target ? target.focus() : target
  })
}

self.addEventListener('notificationclick', event => {
  event.notification.close()

  if (event.action && event.action !== 'open') {
    return
  }

  const payload = event.notification.data || {}
  const route = ndjcRouteForPushPayload(payload)
  const routeWithPayload = appendPushPayloadToRoute(route, payload)

  event.waitUntil(
    ndjcHasNotificationAccess(payload).then(allowed => {
      if (!allowed) return null
      return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
        const existing = ndjcFindBestWindowClientForPush(clients, payload)

        if (existing) {
          const type = ndjcPushTypeForRoute(payload)
          if (type === 'announcement' || type === 'announcements') {
            return ndjcFocusAnnouncementClient(existing, routeWithPayload, payload)
          }
          return ndjcFocusAnnouncementClient(existing, routeWithPayload, payload)
        }

        return self.clients.openWindow(routeWithPayload)
      })
    })
  )
})
