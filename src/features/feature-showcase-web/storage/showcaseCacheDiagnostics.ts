export const SHOWCASE_CACHE_WRITE_FAILED = 'ndjc:showcase-cache-write-failed'

let lastNoticeAt = 0

export function reportShowcaseCacheWriteFailure(): void {
  if (typeof window === 'undefined' || Date.now() - lastNoticeAt < 60_000) return
  lastNoticeAt = Date.now()
  window.dispatchEvent(new Event(SHOWCASE_CACHE_WRITE_FAILED))
}
