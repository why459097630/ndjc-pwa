import type { CloudStoreServiceStatus } from '../showcaseCloudRepository'

export function cloudServiceStatusScope(storeId: string, merchantId: string | null): string | null {
  const store = storeId.trim(), merchant = merchantId?.trim()
  return store && merchant ? 'ndjc:cloud-service-status:v1:' + encodeURIComponent(store) + ':' + encodeURIComponent(merchant) : null
}

export function parseCloudServiceStatus(value: unknown, storeId: string): CloudStoreServiceStatus | null {
  if (!value || typeof value !== 'object') return null
  const status = value as Partial<CloudStoreServiceStatus>
  const validDate = (date: unknown): date is string | null => date === null ||
    (typeof date === 'string' && Number.isFinite(Date.parse(date)))
  if (status.storeId !== storeId || typeof status.planType !== 'string' ||
      typeof status.serviceStatus !== 'string' || !status.serviceStatus.trim() ||
      !validDate(status.serviceEndAt) || !validDate(status.deleteAt) || typeof status.isWriteAllowed !== 'boolean') return null
  return { storeId, planType: status.planType, serviceStatus: status.serviceStatus,
    serviceEndAt: status.serviceEndAt, deleteAt: status.deleteAt, isWriteAllowed: status.isWriteAllowed }
}

export function readCloudServiceStatus(scope: string | null, storeId: string): CloudStoreServiceStatus | null {
  if (!scope || typeof window === 'undefined') return null
  try { return parseCloudServiceStatus(JSON.parse(window.localStorage.getItem(scope) || 'null'), storeId) }
  catch { return null }
}

export function writeCloudServiceStatus(scope: string | null, storeId: string, value: unknown): CloudStoreServiceStatus | null {
  const status = parseCloudServiceStatus(value, storeId)
  if (!scope || !status) return null
  if (typeof window !== 'undefined') {
    try { window.localStorage.setItem(scope, JSON.stringify(status)) } catch {}
  }
  return status
}
