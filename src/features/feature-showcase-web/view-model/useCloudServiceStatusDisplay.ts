import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CloudStoreServiceStatus, ShowcaseCloudRepository } from '../showcaseCloudRepository'
import { cloudServiceStatusScope, readCloudServiceStatus, writeCloudServiceStatus } from '../storage/cloudServiceStatusCache'

// The cached value is for display only. Permissions and checkout use cloud responses.
export function useCloudServiceStatusDisplay(input: {
  storeId: string; merchantId: string | null; enabled: boolean; refreshKey: string; repository: ShowcaseCloudRepository
}) {
  const { storeId, merchantId, enabled, repository } = input
  const scope = cloudServiceStatusScope(storeId, merchantId)
  const cached = useMemo(() => readCloudServiceStatus(scope, storeId), [scope, storeId])
  const [result, setResult] = useState<{ scope: string; status: CloudStoreServiceStatus | null; failed: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt(n => n + 1), [])

  useEffect(() => {
    if (!enabled || !scope) return
    let current = true
    setResult(previous => previous?.scope === scope ? { ...previous, failed: false } : null)
    void (async () => {
      try {
        const response = await repository.fetchStoreServiceStatus(storeId)
        if (!current) return
        const status = writeCloudServiceStatus(scope, storeId, response)
        setResult(previous => ({ scope, status: status || (previous?.scope === scope ? previous.status : null), failed: !status }))
      } catch {
        if (current) setResult(previous => ({ scope, status: previous?.scope === scope ? previous.status : null, failed: true }))
      }
    })()
    return () => { current = false }
  }, [enabled, scope, storeId, repository, attempt, input.refreshKey])

  const scoped = result?.scope === scope ? result : null
  return { status: scope ? scoped?.status || cached : null, failed: Boolean(scope && scoped?.failed), retry }
}
