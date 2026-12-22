import type { CloudRenewalPeriod } from '@/contracts/showcase-ui/cloudRenewal'
import type { CloudRenewalQuote } from '../cloudRenewalApi'

export type CloudRenewalPrices = Pick<CloudRenewalQuote, 'periods' | 'currency'>
const prefix = 'ndjc:cloud-renewal-prices:v1:'
const periods = new Set<CloudRenewalPeriod>(['30d', '90d', '180d'])

export function cloudRenewalPriceScope(storeId: string, merchantId: string | null): string | null {
  const store = storeId.trim(), merchant = merchantId?.trim()
  return store && merchant ? prefix + encodeURIComponent(store) + ':' + encodeURIComponent(merchant) : null
}

export function parseCloudRenewalPrices(value: unknown): CloudRenewalPrices | null {
  if (!value || typeof value !== 'object') return null
  const data = value as Partial<CloudRenewalPrices>
  if (typeof data.currency !== 'string' || !/^[A-Z]{3}$/.test(data.currency) ||
      !Array.isArray(data.periods) || data.periods.length !== periods.size) return null
  const seen = new Set<string>()
  const rows: CloudRenewalPrices['periods'] = []
  for (const row of data.periods) {
    if (!row || !periods.has(row.id) || seen.has(row.id) ||
        !Number.isSafeInteger(row.days) || row.days !== Number(row.id.slice(0, -1)) ||
        !Number.isSafeInteger(row.amountCents) || row.amountCents <= 0) return null
    seen.add(row.id)
    rows.push({ id: row.id, days: row.days, amountCents: row.amountCents })
  }
  return { currency: data.currency, periods: rows }
}

export function readCloudRenewalPrices(scope: string | null): CloudRenewalPrices | null {
  if (!scope || typeof window === 'undefined') return null
  try { return parseCloudRenewalPrices(JSON.parse(window.localStorage.getItem(scope) || 'null')) }
  catch { return null }
}

export function writeCloudRenewalPrices(scope: string | null, value: unknown): CloudRenewalPrices | null {
  const prices = parseCloudRenewalPrices(value)
  if (!scope || !prices) return null
  if (typeof window !== 'undefined') {
    try { window.localStorage.setItem(scope, JSON.stringify(prices)) } catch {}
  }
  return prices
}
