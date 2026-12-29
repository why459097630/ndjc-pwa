type PushIconProfile = {
  source_icon_url?: unknown
  notification_icon_url?: unknown
  icon_192_url?: unknown
  icon_512_url?: unknown
}

function httpsImageUrl(value: unknown): string {
  if (typeof value !== "string") return ""
  try {
    const url = new URL(value.trim())
    return url.protocol === "https:" && !url.username && !url.password ? url.href : ""
  } catch {
    return ""
  }
}

export function selectPushNotificationIcon(profile: PushIconProfile | null): string {
  if (!profile) return ""
  return httpsImageUrl(profile.source_icon_url) ||
    httpsImageUrl(profile.notification_icon_url) ||
    httpsImageUrl(profile.icon_192_url) ||
    httpsImageUrl(profile.icon_512_url)
}

const iconCache = new Map<string, { url: string; expires: number }>()
const pendingIcons = new Map<string, Promise<string>>()
const CACHE_MS = 60_000

export async function loadStorePushNotificationIcon(
  storeId: string,
  supabaseUrl: string,
  serviceKey: string,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(storeId) || !supabaseUrl || !serviceKey) return ""
  const cacheKey = supabaseUrl + ":" + storeId
  const cached = iconCache.get(cacheKey)
  if (cached && cached.expires > Date.now()) return cached.url
  const pending = pendingIcons.get(cacheKey)
  if (pending) return pending

  const request = (async () => {
    try {
      const url = new URL("/rest/v1/store_pwa_profiles", supabaseUrl)
      url.searchParams.set("select", "source_icon_url,notification_icon_url,icon_192_url,icon_512_url")
      url.searchParams.set("store_id", "eq." + storeId)
      url.searchParams.set("limit", "1")
      const response = await fetcher(url, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        signal: AbortSignal.timeout(3000),
      })
      if (!response.ok) return ""
      const rows: unknown = await response.json()
      if (!Array.isArray(rows)) return ""
      const icon = selectPushNotificationIcon(rows[0] ?? null)
      if (iconCache.size >= 256) iconCache.delete(iconCache.keys().next().value!)
      iconCache.set(cacheKey, { url: icon, expires: Date.now() + CACHE_MS })
      return icon
    } catch {
      return ""
    }
  })()
  pendingIcons.set(cacheKey, request)
  try {
    return await request
  } finally {
    pendingIcons.delete(cacheKey)
  }
}
