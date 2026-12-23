// Marks contain fixed phase names only. No store, URL, account or business data is recorded.
export type BootPhase =
  | 'shell-hydrated' | 'react-ready' | 'controls-ready' | 'first-input'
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

export function formatShowcaseBootReport(longTasks: readonly number[] = []): string {
  if (typeof performance === 'undefined') return 'Startup timing unavailable.'
  const lines: string[] = ['NDJC startup timings (ms from navigation start)']
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (navigation) {
    lines.push('Navigation response start: ' + Math.round(navigation.responseStart))
    lines.push('HTML response end: ' + Math.round(navigation.responseEnd))
    lines.push('DOM content loaded: ' + Math.round(navigation.domContentLoadedEventEnd))
  }
  for (const entry of performance.getEntriesByType('paint')) {
    lines.push(entry.name + ': ' + Math.round(entry.startTime))
  }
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
