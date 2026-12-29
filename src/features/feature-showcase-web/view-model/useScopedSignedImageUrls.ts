'use client'

import { useEffect, useRef, useState } from 'react'
import type { StoreScopedCloudClient } from '../showcaseStoreScopedCloudClient'

type SignedImage = { url: string; expiresAt: number }
type ImageBucket = 'dish-images' | 'chat-images' | 'announcement-images'
const LIFETIME_MS = 600_000
const RENEW_MARGIN_MS = 120_000
const EMPTY_URLS: ReadonlyMap<string, string> = new Map()

// Each caller supplies its own authorization and scope. Never share signed URLs across scopes.
export async function signShowcaseImagePaths(input: {
  client: StoreScopedCloudClient; base: string; bucket: ImageBucket; storeId: string
  clientId?: string | null; authorization: string | null; paths: string[]
}): Promise<Map<string, SignedImage>> {
  const signed = new Map<string, SignedImage>()
  for (let i = 0; i < input.paths.length; i += 100) {
    const paths = input.paths.slice(i, i + 100)
    const issuedAt = Date.now()
    const result = await input.client.request(input.base + '/storage/v1/object/sign/' + input.bucket, {
      method: 'POST', scopeStoreId: input.storeId, scopeClientId: input.clientId || null,
      authorization: input.authorization, body: { expiresIn: LIFETIME_MS / 1000, paths }
    })
    if (result.code < 200 || result.code >= 300) throw new Error('Image access unavailable')
    const rows = JSON.parse(result.body || '[]') as Array<{ path?: string; signedURL?: string }>
    for (const row of rows) {
      if (!row.path || !paths.includes(row.path) || !row.signedURL?.startsWith('/object/sign/' + input.bucket + '/')) continue
      signed.set(row.path, { url: encodeURI(input.base + '/storage/v1' + row.signedURL), expiresAt: issuedAt + LIFETIME_MS })
    }
  }
  return signed
}

export function useScopedSignedImageUrls(input: {
  scope: string; pathsKey: string; enabled: boolean
  sign: (paths: string[]) => Promise<Map<string, SignedImage>>
}): ReadonlyMap<string, string> {
  const { scope, pathsKey, enabled, sign } = input
  const cache = useRef<{ scope: string; entries: Map<string, SignedImage> }>({ scope, entries: new Map() })
  const [snapshot, setSnapshot] = useState<{ scope: string; urls: Map<string, string> } | null>(null)
  useEffect(() => {
    let cancelled = false
    let inFlight = false
    let retryTimer: number | undefined
    const paths = JSON.parse(pathsKey) as string[]
    if (cache.current.scope !== scope) {
      cache.current = { scope, entries: new Map() }
      setSnapshot({ scope, urls: new Map() })
    }
    const entries = cache.current.entries
    const requested = new Set(paths)
    let removed = false
    for (const path of entries.keys()) {
      if (!requested.has(path)) {
        entries.delete(path)
        removed = true
      }
    }
    if (removed) setSnapshot({ scope, urls: new Map(Array.from(entries, ([path, value]) => [path, value.url])) })
    if (!enabled || !paths.length) return
    function retryLater() {
      if (cancelled || retryTimer !== undefined) return
      retryTimer = window.setTimeout(() => {
        retryTimer = undefined
        if (document.visibilityState === 'visible') void refresh()
      }, 15000)
    }
    async function refresh(): Promise<void> {
      if (cancelled || inFlight) return
      const now = Date.now()
      const needed = paths.filter(path => !entries.has(path) || entries.get(path)!.expiresAt <= now + RENEW_MARGIN_MS)
      if (!needed.length) return
      inFlight = true
      try {
        const signed = await sign(needed)
        if (!cancelled && signed.size) {
          signed.forEach((value, path) => { if (needed.includes(path)) entries.set(path, value) })
          setSnapshot({ scope, urls: new Map(Array.from(entries, ([path, value]) => [path, value.url])) })
        }
        if (signed.size < needed.length) retryLater()
      } catch {
        // A failed renewal must leave the last displayed URL intact.
        retryLater()
      } finally {
        inFlight = false
      }
    }
    void refresh()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, 240000)
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [scope, pathsKey, enabled, sign])
  return snapshot?.scope === scope ? snapshot.urls : EMPTY_URLS
}
