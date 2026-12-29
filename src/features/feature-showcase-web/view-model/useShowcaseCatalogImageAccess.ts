'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ShowcaseImageVariants, ShowcaseImageVariantUrls } from '@/contracts/showcase-ui/common'
import { getFreshShowcaseAuthSession } from '../auth/showcaseAuthSessionManager'
import { getShowcaseScopedAuthorization } from '../auth/showcaseGuestIdentity'
import { resolveShowcaseSupabaseAnonKey, resolveShowcaseSupabaseUrl } from '../showcaseCloudConfig'
import { StoreScopedCloudClient } from '../showcaseStoreScopedCloudClient'
import { imageVariantUrls } from '../showcaseImageVariantMap'

const variantFields = ['originalUrl', 'largeUrl', 'mediumUrl', 'thumbUrl', 'blurDataUrl'] as const

export function catalogImageStoragePath(value: string | null | undefined, base: string): string | null {
  if (!value || !base) return null
  try {
    const url = new URL(value)
    const prefix = '/storage/v1/object/public/dish-images/'
    if (url.origin !== new URL(base).origin || !url.pathname.startsWith(prefix)) return null
    const path = decodeURIComponent(url.pathname.slice(prefix.length))
    return path && !path.split('/').some(part => !part || part === '.' || part === '..') ? path : null
  } catch { return null }
}

export function catalogImageFieldUrls(item: {
  imageUrl?: string | null; imageUri?: string | null; imagePreviewUrl?: string | null
  imageUrls?: string[]; imageVariants?: ShowcaseImageVariants | null
  cardDisplay?: { imageUrl: string | null; imageBlurDataUrl: string | null }
}): string[] {
  return [item.imageUrl, item.imageUri, item.imagePreviewUrl, ...(item.imageUrls || []),
    item.cardDisplay?.imageUrl, item.cardDisplay?.imageBlurDataUrl, ...imageVariantUrls(item.imageVariants)]
    .filter((url): url is string => Boolean(url))
}

type ResolveImage = (url: string | null | undefined) => string | null
type SignedImage = { url: string; expiresAt: number }
const SIGNED_IMAGE_LIFETIME_MS = 600_000
const SIGNED_IMAGE_RENEW_MARGIN_MS = 120_000

function resolveVariants(variants: ShowcaseImageVariants | null | undefined, resolve: ResolveImage) {
  if (!variants) return variants
  const flat = (v: ShowcaseImageVariantUrls) => Object.fromEntries(
    variantFields.map(key => [key, resolve(v[key])])
  ) as ShowcaseImageVariantUrls
  const byUrl = Object.fromEntries(Object.entries(variants.byUrl || {}).flatMap(([url, value]) => {
    const resolved = resolve(url)
    return resolved ? [[resolved, flat(value)]] : []
  }))
  return { ...flat(variants), ...(variants.byUrl ? { byUrl } : {}) }
}

// UI copies only. Stored references remain unchanged for edits and submissions.
export function resolveCatalogImageFields<T extends {
  imageUrl?: string | null; imageUri?: string | null; imagePreviewUrl?: string | null
  imageUrls?: string[]; imageVariants?: ShowcaseImageVariants | null
  cardDisplay?: { imageUrl: string | null; imageBlurDataUrl: string | null }
}>(item: T, resolve: ResolveImage): T {
  return {
    ...item,
    ...('imageUrl' in item ? { imageUrl: resolve(item.imageUrl) } : {}),
    ...('imageUri' in item ? { imageUri: resolve(item.imageUri) } : {}),
    ...('imagePreviewUrl' in item ? { imagePreviewUrl: resolve(item.imagePreviewUrl) } : {}),
    ...(item.imageUrls ? { imageUrls: item.imageUrls.map(resolve).filter((url): url is string => Boolean(url)) } : {}),
    ...(item.imageVariants ? { imageVariants: resolveVariants(item.imageVariants, resolve) } : {}),
    ...(item.cardDisplay ? { cardDisplay: { ...item.cardDisplay, imageUrl: resolve(item.cardDisplay.imageUrl),
      imageBlurDataUrl: resolve(item.cardDisplay.imageBlurDataUrl) } } : {})
  }
}

export function useShowcaseCatalogImageAccess(input: {
  storeId: string; merchantId: string | null; clientId: string; urls: string[]
}): ResolveImage {
  const base = resolveShowcaseSupabaseUrl()
  const scope = JSON.stringify([input.storeId, input.merchantId, input.clientId])
  const paths = [...new Set(input.urls.map(url => catalogImageStoragePath(url, base))
    .filter((path): path is string => Boolean(path && path.split('/')[0] === input.storeId)))].sort()
  const pathsKey = JSON.stringify(paths)
  const [snapshot, setSnapshot] = useState<{ scope: string; urls: Map<string, string> } | null>(null)
  const signedCache = useRef<{ scope: string; entries: Map<string, SignedImage> }>({ scope, entries: new Map() })
  useEffect(() => {
    let cancelled = false
    let inFlight = false
    let retryTimer: number | undefined
    const requested = JSON.parse(pathsKey) as string[]
    if (signedCache.current.scope !== scope) {
      signedCache.current = { scope, entries: new Map() }
      setSnapshot({ scope, urls: new Map() })
    }
    const entries = signedCache.current.entries
    if (!base || !requested.length) return
    async function refresh() {
      if (cancelled || inFlight) return
      const now = Date.now()
      const needed = requested.filter(path => !entries.has(path) ||
        entries.get(path)!.expiresAt <= now + SIGNED_IMAGE_RENEW_MARGIN_MS)
      if (!needed.length) return
      inFlight = true
      try {
        const client = new StoreScopedCloudClient({ supabaseUrl: base, supabaseAnonKey: resolveShowcaseSupabaseAnonKey() })
        const merchant = input.merchantId ? await getFreshShowcaseAuthSession() : null
        if (input.merchantId && !merchant) throw new Error('Merchant session unavailable')
        const authorization = merchant ? 'Bearer ' + merchant.accessToken :
          input.clientId ? await getShowcaseScopedAuthorization(input.clientId).catch(() => null) : null
        const signed = new Map<string, SignedImage>()
        for (let i = 0; i < needed.length; i += 100) {
          const issuedAt = Date.now()
          const result = await client.request(base + '/storage/v1/object/sign/dish-images', {
            method: 'POST', scopeStoreId: input.storeId, scopeClientId: input.clientId || null, authorization,
            body: { expiresIn: SIGNED_IMAGE_LIFETIME_MS / 1000, paths: needed.slice(i, i + 100) }
          })
          if (result.code < 200 || result.code >= 300) throw new Error('Image access unavailable')
          const rows = JSON.parse(result.body || '[]') as Array<{ path?: string; signedURL?: string }>
          for (const row of rows) {
            if (!row.path || !needed.includes(row.path) || !row.signedURL?.startsWith('/object/sign/dish-images/')) continue
            signed.set(row.path, { url: encodeURI(base + '/storage/v1' + row.signedURL),
              expiresAt: issuedAt + SIGNED_IMAGE_LIFETIME_MS })
          }
        }
        if (!cancelled && signed.size) {
          signed.forEach((value, path) => entries.set(path, value))
          setSnapshot({ scope, urls: new Map(Array.from(entries, ([path, value]) => [path, value.url])) })
        }
      } catch {
        // Keep the displayed URLs on transient failures and retry while visible.
        if (!cancelled && retryTimer === undefined) retryTimer = window.setTimeout(() => {
          retryTimer = undefined
          if (document.visibilityState === 'visible') void refresh()
        }, 15000)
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
  }, [base, pathsKey, scope, input.storeId, input.merchantId, input.clientId])
  return useMemo(() => {
    const signed = snapshot?.scope === scope ? snapshot.urls : new Map<string, string>()
    return (url: string | null | undefined) => {
      if (!url) return null
      const path = catalogImageStoragePath(url, base)
      if (!path) return url
      return path.split('/')[0] === input.storeId ? signed.get(path) || null : null
    }
  }, [base, scope, snapshot, input.storeId])
}
