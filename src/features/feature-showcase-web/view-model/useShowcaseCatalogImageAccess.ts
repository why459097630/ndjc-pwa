'use client'

import { useCallback, useMemo } from 'react'
import type { ShowcaseImageVariants, ShowcaseImageVariantUrls } from '@/contracts/showcase-ui/common'
import { getFreshShowcaseAuthSession } from '../auth/showcaseAuthSessionManager'
import { getShowcaseScopedAuthorization } from '../auth/showcaseGuestIdentity'
import { resolveShowcaseSupabaseAnonKey, resolveShowcaseSupabaseUrl } from '../showcaseCloudConfig'
import { StoreScopedCloudClient } from '../showcaseStoreScopedCloudClient'
import { imageVariantUrls } from '../showcaseImageVariantMap'
import { signShowcaseImagePaths, useScopedSignedImageUrls } from './useScopedSignedImageUrls'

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
  const { storeId, merchantId, clientId } = input
  const scope = JSON.stringify([base, storeId, merchantId, clientId])
  const paths = [...new Set(input.urls.map(url => catalogImageStoragePath(url, base))
    .filter((path): path is string => Boolean(path && path.split('/')[0] === storeId)))].sort()
  const sign = useCallback(async (requested: string[]) => {
    const client = new StoreScopedCloudClient({ supabaseUrl: base, supabaseAnonKey: resolveShowcaseSupabaseAnonKey() })
    const merchant = merchantId ? await getFreshShowcaseAuthSession() : null
    if (merchantId && !merchant) throw new Error('Merchant session unavailable')
    const authorization = merchant ? 'Bearer ' + merchant.accessToken :
      clientId ? await getShowcaseScopedAuthorization(clientId).catch(() => null) : null
    return signShowcaseImagePaths({ client, base, bucket: 'dish-images', storeId, clientId, authorization, paths: requested })
  }, [base, storeId, merchantId, clientId])
  const signed = useScopedSignedImageUrls({ scope, pathsKey: JSON.stringify(paths), enabled: Boolean(base), sign })
  return useMemo(() => (url: string | null | undefined) => {
    if (!url) return null
    const path = catalogImageStoragePath(url, base)
    if (!path) return url
    return path.split('/')[0] === storeId ? signed.get(path) || null : null
  }, [base, storeId, signed])
}
