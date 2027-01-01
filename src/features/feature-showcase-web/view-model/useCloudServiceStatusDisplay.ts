import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CloudStoreServiceStatus, ShowcaseCloudRepository } from '../showcaseCloudRepository'
import { cloudServiceStatusScope, readCloudServiceStatus, writeCloudServiceStatus } from '../storage/cloudServiceStatusCache'

// Cached status is for display only. Permissions and checkout use cloud responses.
export function useCloudServiceStatusDisplay(input: {
  storeId: string; merchantId: string | null; enabled: boolean; refreshKey: string; repository: ShowcaseCloudRepository
}) {
  const { storeId, merchantId, enabled, repository } = input
  const scope = cloudServiceStatusScope(storeId, merchantId)
  const cached = useMemo(() => readCloudServiceStatus(scope, storeId), [scope, storeId])
  const [result, setResult] = useState<{ scope: string; status: CloudStoreServiceStatus | null; failed: boolean } | null>(null)
  const request = useRef(0)
  const currentScope = useRef(scope)
  const isEnabled = useRef(enabled)
  currentScope.current = scope
  isEnabled.current = enabled

  const refresh = useCallback(async (): Promise<CloudStoreServiceStatus | null> => {
    if (!enabled || !scope) return null
    const id = ++request.current
    const current = () => request.current === id && currentScope.current === scope && isEnabled.current
    setResult(previous => previous?.scope === scope ? { ...previous, failed: false } : null)
    try {
      const response = await repository.fetchStoreServiceStatus(storeId)
      if (!current()) return null
      const status = writeCloudServiceStatus(scope, storeId, response)
      setResult(previous => ({ scope, status: status || (previous?.scope === scope ? previous.status : null), failed: !status }))
      return status
    } catch {
      if (current()) setResult(previous => ({ scope, status: previous?.scope === scope ? previous.status : null, failed: true }))
      return null
    }
  }, [enabled, scope, storeId, repository])

  useEffect(() => {
    if (!enabled || !scope) return
    void refresh()
    return () => { ++request.current }
  }, [enabled, scope, refresh, input.refreshKey])

  const retry = useCallback(() => { void refresh() }, [refresh])
  const scoped = result?.scope === scope ? result : null
  return { status: scope ? scoped?.status || cached : null, failed: Boolean(scope && scoped?.failed), refresh, retry }
}
