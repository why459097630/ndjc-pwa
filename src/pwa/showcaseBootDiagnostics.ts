// Marks contain fixed phase names only. No store, URL, account or business data is recorded.
export type BootPhase =
  | 'composition-module-evaluated' | 'shell-hydrated' | 'react-ready' | 'controls-ready' | 'first-input'
  | 'local-cache-start' | 'local-cache-ready' | 'local-cache-empty'
  | 'indexed-cache-start' | 'indexed-cache-ready' | 'indexed-cache-failed'
  | 'home-cloud-start' | 'home-cloud-applied' | 'home-cloud-failed' | 'home-cloud-finished'

export const BOOT_MARK_PREFIX = 'ndjc.boot.'

export function markShowcaseBoot(phase: BootPhase): void {
  if (typeof window === 'undefined' || typeof performance === 'undefined' || !performance.mark) return
  const name = BOOT_MARK_PREFIX + phase
  try {
    if (performance.getEntriesByName(name, 'mark').length) return
    const entry = performance.mark(name)
    window.dispatchEvent(new CustomEvent('ndjc:boot-mark'))
    if (new URLSearchParams(window.location.search).get('ndjc_boot_debug') === '1') {
      console.info('[NDJC boot]', phase, Math.round(entry.startTime) + 'ms')
    }
  } catch {
    // Diagnostics must never interrupt startup.
  }
}

type EarlyBootState = {
  events: Array<{ name: string; time: number }>
  previous?: Array<{ name: string; time: number }>
  record?: (name: 'launch-queue' | 'app-update-reload') => void
  scriptErrors: number
}

const earlyEventNames = new Set([
  'html-script', 'initial-visible', 'initial-hidden', 'visible', 'hidden',
  'pageshow', 'pageshow-restored', 'pagehide', 'launch-queue', 'app-update-reload'
])

export function recordShowcaseBootEvent(name: 'launch-queue' | 'app-update-reload'): void {
  if (typeof window === 'undefined') return
  try {
    const state = (window as Window & { __ndjcBootEarly?: EarlyBootState }).__ndjcBootEarly
    state?.record?.(name)
  } catch {
    // Diagnostics must never interrupt navigation or updates.
  }
}

function appendEarlyBootDetails(lines: string[]): void {
  // Resource timing measures fetches, including cache hits. It cannot measure JS execution.
  const scripts = performance.getEntriesByType('resource').filter(entry => {
    try {
      const url = new URL(entry.name)
      return url.pathname.startsWith('/_next/static/') && /\.m?js$/.test(url.pathname)
    } catch {
      return false
    }
  }) as PerformanceResourceTiming[]
  if (scripts.length) {
    lines.push('Next JS resources: ' + scripts.length)
    lines.push('Next JS last response end: ' + Math.round(Math.max(...scripts.map(entry => entry.responseEnd))))
    lines.push('Next JS longest fetch: ' + Math.round(Math.max(...scripts.map(entry => entry.duration))))
    lines.push('Next JS transfer bytes: ' + scripts.reduce((total, entry) => total + (entry.transferSize || 0), 0))
  } else {
    lines.push('Next JS resources: unavailable')
  }

  const state = typeof window === 'undefined' ? undefined :
    (window as Window & { __ndjcBootEarly?: EarlyBootState }).__ndjcBootEarly
  if (!state) {
    lines.push('Early lifecycle: unavailable (enable diagnostics before reopening)')
    return
  }
  lines.push('Script load errors: ' + state.scriptErrors)
  for (const event of state.events) {
    if (earlyEventNames.has(event.name) && Number.isFinite(event.time)) {
      lines.push('Early ' + event.name + ': ' + Math.round(event.time))
    }
  }
  for (const event of Array.isArray(state.previous) ? state.previous : []) {
    if (event && earlyEventNames.has(event.name) && Number.isFinite(event.time)) {
      lines.push('Previous document ' + event.name + ': ' + Math.round(event.time))
    }
  }
}

export function formatShowcaseBootReport(longTasks: readonly number[] = []): string {
  if (typeof performance === 'undefined') return 'Startup timing unavailable.'
  const lines: string[] = ['NDJC startup timings (ms from navigation start)']
  if (typeof document !== 'undefined') {
    const discarded = (document as Document & { wasDiscarded?: boolean }).wasDiscarded
    lines.push('Document was discarded: ' + (typeof discarded === 'boolean' ? (discarded ? 'yes' : 'no') : 'unavailable'))
  }
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (navigation) {
    lines.push('Navigation type: ' + navigation.type)
    lines.push('Navigation response start: ' + Math.round(navigation.responseStart))
    lines.push('HTML response end: ' + Math.round(navigation.responseEnd))
    lines.push('DOM content loaded: ' + Math.round(navigation.domContentLoadedEventEnd))
  }
  for (const entry of performance.getEntriesByType('paint')) {
    lines.push(entry.name + ': ' + Math.round(entry.startTime))
  }
  appendEarlyBootDetails(lines)
  const marks = performance.getEntriesByType('mark')
    .filter(entry => entry.name.startsWith(BOOT_MARK_PREFIX))
    .sort((a, b) => a.startTime - b.startTime)
  for (const entry of marks) {
    lines.push(entry.name.slice(BOOT_MARK_PREFIX.length) + ': ' + Math.round(entry.startTime))
  }
  if (longTasks.length) {
    lines.push('Long tasks: ' + longTasks.length + ', longest: ' + Math.round(Math.max(...longTasks)))
  }
  return lines.join('\n')
}
