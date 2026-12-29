'use client'

import { useCallback, useMemo } from 'react'
import { getFreshShowcaseAuthSession } from '../auth/showcaseAuthSessionManager'
import { resolveShowcaseSupabaseAnonKey, resolveShowcaseSupabaseUrl } from '../showcaseCloudConfig'
import { StoreScopedCloudClient } from '../showcaseStoreScopedCloudClient'
import type { ShowcaseAnnouncementCard } from '../showcaseUiContract'
import { signShowcaseImagePaths, useScopedSignedImageUrls } from './useScopedSignedImageUrls'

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
  const { storeId, merchantId } = input
  const scope = JSON.stringify([base, storeId, merchantId])
  const paths = [...new Set(input.urls.map(url => announcementStoragePath(url, base))
    .filter((path): path is string => Boolean(path && path.split('/')[0] === storeId)))].sort()
  const sign = useCallback(async (requested: string[]) => {
    const client = new StoreScopedCloudClient({ supabaseUrl: base, supabaseAnonKey: resolveShowcaseSupabaseAnonKey() })
    const merchant = merchantId ? await getFreshShowcaseAuthSession() : null
    if (merchantId && !merchant) throw new Error('Merchant session unavailable')
    return signShowcaseImagePaths({ client, base, bucket: 'announcement-images', storeId,
      authorization: merchant ? 'Bearer ' + merchant.accessToken : null, paths: requested })
  }, [base, storeId, merchantId])
  const signed = useScopedSignedImageUrls({ scope, pathsKey: JSON.stringify(paths), enabled: Boolean(base), sign })
  return useMemo(() => (url: string | null | undefined) => {
    if (!url) return null
    const path = announcementStoragePath(url, base)
    return path ? signed.get(path) || null : url
  }, [base, signed])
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
