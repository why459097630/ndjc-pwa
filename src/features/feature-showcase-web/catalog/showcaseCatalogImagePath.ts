// Accept only URLs from the configured Supabase origin and the catalog bucket.
// Signed URLs are reduced to their storage path so they can be renewed.
export function catalogImageStoragePath(value: string | null | undefined, base: string): string | null {
  if (!value || !base) return null
  try {
    const url = new URL(value)
    const prefix = ['/storage/v1/object/public/dish-images/', '/storage/v1/object/sign/dish-images/']
      .find(candidate => url.pathname.startsWith(candidate))
    if (url.origin !== new URL(base).origin || !prefix) return null
    const path = decodeURIComponent(url.pathname.slice(prefix.length))
    return path && !path.split('/').some(part => !part || part === '.' || part === '..') ? path : null
  } catch { return null }
}
