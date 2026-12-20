'use client'

import { useEffect, useMemo, useState } from 'react'
import { getFreshShowcaseAuthSession } from '../auth/showcaseAuthSessionManager'
import { resolveShowcaseSupabaseAnonKey, resolveShowcaseSupabaseUrl } from '../showcaseCloudConfig'
import { StoreScopedCloudClient } from '../showcaseStoreScopedCloudClient'
import type { ShowcaseAnnouncementCard } from '../showcaseUiContract'

export function announcementStoragePath(value: string | null | undefined, base: string): string | null {
  if (!value || !base) return null
  try {
    const url = new URL(value)
    const prefix = '/storage/v1/object/public/announcement-images/'
    if (url.origin !== new URL(base).origin || !url.pathname.startsWith(prefix)) return null
    const path = decodeURIComponent(url.pathname.slice(prefix.length))
    if (!path || path.split('/').some(part => !part || part === '.' || part === '..')) return null
    return path
  } catch {
    return null
  }
}

export function useShowcaseAnnouncementImageAccess(input: {
  storeId: string
  merchantId: string | null
  urls: Array<string | null | undefined>
}): (url: string | null | undefined) => string | null {
  const base = resolveShowcaseSupabaseUrl()
  const scope = JSON.stringify([input.storeId, input.merchantId])
  const paths = [...new Set(input.urls.map(url => announcementStoragePath(url, base))
    .filter((path): path is string => Boolean(path && path.split('/')[0] === input.storeId)))].sort()
  const pathsKey = JSON.stringify(paths)
  const [snapshot, setSnapshot] = useState<{ scope: string; urls: Map<string, string> } | null>(null)

  useEffect(() => {
    let cancelled = false
    const requested = JSON.parse(pathsKey) as string[]
    if (!base || !requested.length) return
    async function refresh(): Promise<void> {
      try {
        const client = new StoreScopedCloudClient({ supabaseUrl: base, supabaseAnonKey: resolveShowcaseSupabaseAnonKey() })
        const merchant = input.merchantId ? await getFreshShowcaseAuthSession() : null
        if (input.merchantId && !merchant) throw new Error('Merchant session unavailable')
        const signed = new Map<string, string>()
        for (let i = 0; i < requested.length; i += 100) {
          const result = await client.request(base + '/storage/v1/object/sign/announcement-images', {
            method: 'POST', scopeStoreId: input.storeId,
            authorization: merchant ? 'Bearer ' + merchant.accessToken : null,
            body: { expiresIn: 600, paths: requested.slice(i, i + 100) }
          })
          if (result.code < 200 || result.code >= 300) throw new Error('Image access unavailable')
          const rows = JSON.parse(result.body || '[]') as Array<{ path?: string; signedURL?: string }>
          for (const row of rows) {
            if (!row.path || !requested.includes(row.path) ||
                !row.signedURL?.startsWith('/object/sign/announcement-images/')) continue
            signed.set(row.path, encodeURI(base + '/storage/v1' + row.signedURL))
          }
        }
        if (!cancelled) setSnapshot({ scope, urls: signed })
      } catch {
        // Keep a still-valid snapshot while a temporary network failure is retried.
      }
    }
    void refresh()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, 240000)
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [base, pathsKey, scope, input.storeId, input.merchantId])

  return useMemo(() => {
    const signed = snapshot?.scope === scope ? snapshot.urls : new Map<string, string>()
    return (url: string | null | undefined) => {
      if (!url) return null
      const path = announcementStoragePath(url, base)
      return path ? signed.get(path) || null : url
    }
  }, [base, scope, snapshot])
}

export function resolveAnnouncementCardImages(
  card: ShowcaseAnnouncementCard,
  resolve: (url: string | null | undefined) => string | null
): ShowcaseAnnouncementCard {
  return {
    ...card, coverUrl: resolve(card.coverUrl),
    cardCoverUrl: resolve(card.cardCoverUrl), feedCoverUrl: resolve(card.feedCoverUrl)
  }
}
