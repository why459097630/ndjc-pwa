export function chatStoragePath(value: string | null | undefined, baseUrl: string): string | null {
  if (!value || !baseUrl) return null
  try {
    const url = new URL(value)
    const base = new URL(baseUrl)
    if (url.origin !== base.origin) return null
    const prefixes = ['/storage/v1/object/public/chat-images/', '/storage/v1/object/sign/chat-images/']
    const prefix = prefixes.find(item => url.pathname.startsWith(item))
    if (!prefix) return null
    const path = decodeURIComponent(url.pathname.slice(prefix.length))
    if (!path || path.split('/').some(part => !part || part === '.' || part === '..')) return null
    return path
  } catch {
    return null
  }
}

export function resolveChatStorageUrl(value: string | null | undefined, baseUrl: string, signed: ReadonlyMap<string, string>): string | null {
  if (!value) return null
  const path = chatStoragePath(value, baseUrl)
  return path ? signed.get(path) || null : value
}
