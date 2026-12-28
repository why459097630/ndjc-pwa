export type ShowcaseAppLifecyclePhase = 'app-start' | 'foreground' | 'background'

export type ShowcaseAppLifecycleDetail = {
  phase: ShowcaseAppLifecyclePhase
  happenedAt: number
  visibilityState: DocumentVisibilityState | 'unknown'
  online: boolean
  lastPhase: ShowcaseAppLifecyclePhase | ''
  lastPhaseAt: number
  backgroundDurationMs: number
  shouldRecoverFromBackground: boolean
}

export type ShowcaseAppLifecycleSnapshot = {
  lastPhase: ShowcaseAppLifecyclePhase | ''
  lastPhaseAt: number
  lastBackgroundAt: number
  lastForegroundAt: number
  lastAppStartAt: number
  lastOnlineAt: number
  lastOfflineAt: number
}

export const NDJC_SHOWCASE_APP_LIFECYCLE_EVENT = 'ndjc:showcase-app-lifecycle'

// Each document owns its lifecycle. Shared localStorage cannot identify a window.
let snapshot: ShowcaseAppLifecycleSnapshot = {
  lastPhase: '', lastPhaseAt: 0, lastBackgroundAt: 0, lastForegroundAt: 0,
  lastAppStartAt: 0, lastOnlineAt: 0, lastOfflineAt: 0
}

export function readShowcaseAppLifecycleSnapshot(): ShowcaseAppLifecycleSnapshot {
  return { ...snapshot }
}

export function recordShowcaseOnlineState(online: boolean): void {
  if (typeof window === 'undefined') return
  snapshot = { ...snapshot, [online ? 'lastOnlineAt' : 'lastOfflineAt']: Date.now() }
}

export function dispatchShowcaseAppLifecycleEvent(phase: ShowcaseAppLifecyclePhase): ShowcaseAppLifecycleDetail {
  const happenedAt = Date.now()
  const previous = readShowcaseAppLifecycleSnapshot()
  const backgroundDurationMs = phase === 'foreground' && previous.lastPhase === 'background'
    ? Math.max(0, happenedAt - previous.lastBackgroundAt) : 0
  const detail: ShowcaseAppLifecycleDetail = {
    phase, happenedAt,
    visibilityState: typeof document === 'undefined' ? 'unknown' : document.visibilityState,
    online: typeof navigator === 'undefined' || navigator.onLine,
    lastPhase: previous.lastPhase,
    lastPhaseAt: previous.lastPhaseAt,
    backgroundDurationMs,
    shouldRecoverFromBackground: phase === 'app-start' ||
      (phase === 'foreground' && previous.lastPhase === 'background')
  }
  if (typeof window !== 'undefined') {
    snapshot = {
      ...previous, lastPhase: phase, lastPhaseAt: happenedAt,
      ...(phase === 'background' && previous.lastPhase !== 'background' ? { lastBackgroundAt: happenedAt } : {}),
      ...(phase === 'foreground' ? { lastForegroundAt: happenedAt } : {}),
      ...(phase === 'app-start' ? { lastAppStartAt: happenedAt } : {})
    }
    window.dispatchEvent(new CustomEvent<ShowcaseAppLifecycleDetail>(NDJC_SHOWCASE_APP_LIFECYCLE_EVENT, { detail }))
  }
  return detail
}
