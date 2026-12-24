export function resolveCurrentPushAppOrigin(): string {
  if (typeof window === 'undefined') return ''

  return String(window.location.origin || '').trim()
}

export function resolvePushEnvironmentFromOrigin(originInput: string): string {
  const origin = String(originInput || '').trim()

  if (!origin) return ''

  try {
    const hostname = new URL(origin).hostname.toLowerCase()

    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0'
    ) {
      return 'development'
    }

    if (hostname.endsWith('.vercel.app')) {
      return 'preview'
    }

    return 'production'
  } catch {
    return ''
  }
}

