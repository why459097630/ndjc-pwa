'use client'

import { useCallback, useMemo } from 'react'
import { getFreshShowcaseAuthSession } from '../auth/showcaseAuthSessionManager'
import { resolveShowcaseSupabaseAnonKey, resolveShowcaseSupabaseUrl } from '../showcaseCloudConfig'
import { StoreScopedCloudClient } from '../showcaseStoreScopedCloudClient'
import { chatStoragePath, resolveChatStorageUrl } from './showcaseChatImagePaths'

import { signShowcaseImagePaths, useScopedSignedImageUrls } from '../view-model/useScopedSignedImageUrls'

export function useShowcaseChatImageAccess(input: {
  storeId: string
  role: 'merchant' | 'user'
  identity: string
  urls: string[]
}): (url: string | null | undefined) => string | null {
  const base = resolveShowcaseSupabaseUrl()
  const { storeId, role, identity } = input
  const scope = JSON.stringify([base, storeId, role, identity])
  const paths = [...new Set(input.urls.map(url => chatStoragePath(url, base)).filter((path): path is string =>
    Boolean(path && path.split('/')[0] === storeId)
  ))].sort()
  const sign = useCallback(async (requested: string[]) => {
    const client = new StoreScopedCloudClient({ supabaseUrl: base, supabaseAnonKey: resolveShowcaseSupabaseAnonKey() })
    const merchant = role === 'merchant' ? await getFreshShowcaseAuthSession() : null
    if (role === 'merchant' && !merchant) throw new Error('Merchant session unavailable')
    return signShowcaseImagePaths({ client, base, bucket: 'chat-images', storeId,
      clientId: role === 'user' ? identity : null,
      authorization: merchant ? 'Bearer ' + merchant.accessToken : null, paths: requested })
  }, [base, storeId, role, identity])
  const signed = useScopedSignedImageUrls({ scope, pathsKey: JSON.stringify(paths), enabled: Boolean(base && identity), sign })
  return useMemo(() => (url: string | null | undefined) => resolveChatStorageUrl(url, base, signed), [base, signed])
}
