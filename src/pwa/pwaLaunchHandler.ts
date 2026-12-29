import { recordShowcaseBootEvent } from './showcaseBootDiagnostics'

type LaunchParams = { targetURL?: string }
type LaunchWindow = Window & {
  launchQueue?: { setConsumer: (consumer: (params: LaunchParams) => void) => void }
}

// Ordinary icon launches should leave the current document and its draft intact.
// Explicit links still go through the existing push or navigation handling.
export function resolvePwaLaunchAction(
  targetInput: string | undefined, currentInput: string, isPushSearch: (params: URLSearchParams) => boolean
): { kind: 'ignore' | 'focus' | 'push' | 'navigate'; url?: string } {
  if (!targetInput) return { kind: 'ignore' }
  try {
    const current = new URL(currentInput)
    const target = new URL(targetInput, current)
    const base = current.pathname.replace(/\/$/, '')
    if (target.origin !== current.origin ||
        (target.pathname !== base && !target.pathname.startsWith(base + '/'))) return { kind: 'ignore' }
    if (target.href === current.href) return { kind: 'focus' }
    if (isPushSearch(target.searchParams)) return { kind: 'push', url: target.href }
    if (target.pathname.replace(/\/$/, '') === base && !target.search && !target.hash) return { kind: 'focus' }
    return { kind: 'navigate', url: target.href }
  } catch {
    return { kind: 'ignore' }
  }
}

export function installPwaLaunchHandler(
  isPushSearch: (params: URLSearchParams) => boolean,
  handlePush: (search: string) => void
): void {
  if (typeof window === 'undefined') return
  const queue = (window as LaunchWindow).launchQueue
  if (!queue) return
  const initialUrl = window.location.href
  let firstLaunch = true
  queue.setConsumer(({ targetURL }) => {
    recordShowcaseBootEvent('launch-queue')
    // The initial document already processes its own URL during startup.
    const initial = firstLaunch
    firstLaunch = false
    if (initial && targetURL === initialUrl) return
    const action = resolvePwaLaunchAction(targetURL, window.location.href, isPushSearch)
    if (action.kind === 'push' && action.url) handlePush(new URL(action.url).search)
    else if (action.kind === 'navigate' && action.url) window.location.assign(action.url)
  })
}
