'use client'

import { useEffect, useMemo, useState } from 'react'
import { getFreshShowcaseAuthSession } from '../auth/showcaseAuthSessionManager'
import { resolveShowcaseSupabaseAnonKey, resolveShowcaseSupabaseUrl } from '../showcaseCloudConfig'
import { StoreScopedCloudClient } from '../showcaseStoreScopedCloudClient'
import { chatStoragePath, resolveChatStorageUrl } from './showcaseChatImagePaths'

const SIGNED_URL_SECONDS = 600

export function useShowcaseChatImageAccess(input: {
  storeId: string
  role: 'merchant' | 'user'
  identity: string
  urls: string[]
}): (url: string | null | undefined) => string | null {
  const base = resolveShowcaseSupabaseUrl()
  const scope = JSON.stringify([input.storeId, input.role, input.identity])
  const paths = [...new Set(input.urls.map(url => chatStoragePath(url, base)).filter((path): path is string =>
    Boolean(path && path.split('/')[0] === input.storeId)
  ))].sort()
  const pathsKey = JSON.stringify(paths)
  const [snapshot, setSnapshot] = useState<{ scope: string; urls: Map<string, string> } | null>(null)

  useEffect(() => {
    let cancelled = false
    const requested = JSON.parse(pathsKey) as string[]
    if (!base || !input.identity || !requested.length) return
    async function refresh(): Promise<void> {
      try {
        const client = new StoreScopedCloudClient({ supabaseUrl: base, supabaseAnonKey: resolveShowcaseSupabaseAnonKey() })
        const merchant = input.role === 'merchant' ? await getFreshShowcaseAuthSession() : null
        if (input.role === 'merchant' && !merchant) throw new Error('Merchant session unavailable')
        const signed = new Map<string, string>()
        for (let i = 0; i < requested.length; i += 100) {
          const result = await client.request(base + '/storage/v1/object/sign/chat-images', {
            method: 'POST',
            scopeStoreId: input.storeId,
            scopeClientId: input.role === 'user' ? input.identity : null,
            authorization: merchant ? 'Bearer ' + merchant.accessToken : null,
            body: { expiresIn: SIGNED_URL_SECONDS, paths: requested.slice(i, i + 100) }
          })
          if (result.code < 200 || result.code >= 300) throw new Error('Image access unavailable')
          const rows = JSON.parse(result.body || '[]') as Array<{ path?: string; signedURL?: string }>
          for (const row of rows) {
            if (!row.path || !requested.includes(row.path) || !row.signedURL?.startsWith('/object/sign/chat-images/')) continue
            signed.set(row.path, encodeURI(base + '/storage/v1' + row.signedURL))
          }
        }
        if (!cancelled) setSnapshot({ scope, urls: signed })
      } catch {
        if (!cancelled) setSnapshot({ scope, urls: new Map() })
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
  }, [base, pathsKey, scope, input.storeId, input.role, input.identity])

  return useMemo(() => {
    const signed = snapshot?.scope === scope ? snapshot.urls : new Map<string, string>()
    return (url: string | null | undefined) => resolveChatStorageUrl(url, base, signed)
  }, [base, scope, snapshot])
}
