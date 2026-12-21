import { createHash } from 'node:crypto'

export type StoreIconVariant = 'any-192' | 'any-512' | 'maskable-192' | 'maskable-512'

export function isStoreIconSourceAllowed(source: string): boolean {
  if (source === '/icons/icon-512.png') return true
  const base = process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL || process.env.APP_CLOUD_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || ''
  try {
    const url = new URL(source)
    return Boolean(base) && url.origin === new URL(base).origin && !url.username && !url.password &&
      url.pathname.startsWith('/storage/v1/object/public/') && (url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  } catch { return false }
}

export function roundedStoreIconUrl(storeId: string, variant: StoreIconVariant, source: string, background: string) {
  const version = createHash('sha256').update(source + '\n' + background + '\nrounded-v1').digest('hex').slice(0, 16)
  return '/pwa/' + encodeURIComponent(storeId) + '/rounded-icon/' + variant + '?v=' + version
}
