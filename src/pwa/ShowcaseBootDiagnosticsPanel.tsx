'use client'


import { NDJC_TEXT } from '../ui-packs/ui-pack-clean-neutral-web/common/showcaseTextConfig'
import { useEffect, useState } from 'react'
import { formatShowcaseBootReport } from './showcaseBootDiagnostics'
import { useBootDiagnosticsPreference } from './showcaseBootDiagnosticsPreference'

// Reports stay on this device until the user copies them.
export function ShowcaseBootDiagnostics({ storeId }: { storeId: string }) {
  const preference = useBootDiagnosticsPreference(storeId)
  const [queryEnabled, setQueryEnabled] = useState(false)
  const enabled = preference.enabled || queryEnabled
  const [expanded, setExpanded] = useState(false)
  const [report, setReport] = useState('')
  const [copyStatus, setCopyStatus] = useState('')

  useEffect(() => {
    setQueryEnabled(new URLSearchParams(window.location.search).get('ndjc_boot_debug') === '1')
  }, [])

  useEffect(() => {
    if (!enabled) return
    const tasks: number[] = []
    const update = () => setReport(formatShowcaseBootReport(tasks))
    let observer: PerformanceObserver | undefined
    if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      try {
        observer = new PerformanceObserver(list => {
          for (const entry of list.getEntries()) if (tasks.length < 100) tasks.push(entry.duration)
          update()
        })
        observer.observe({ type: 'longtask', buffered: true })
      } catch {}
    }
    update()
    window.addEventListener('ndjc:boot-mark', update)
    const timer = window.setInterval(update, 1000)
    return () => {
      observer?.disconnect()
      window.clearInterval(timer)
      window.removeEventListener('ndjc:boot-mark', update)
    }
  }, [enabled])

  if (!enabled) return null

  async function copyReport() {
    const current = formatShowcaseBootReport()
    try {
      await navigator.clipboard.writeText(report || current)
      setCopyStatus('Copied')
    } catch {
      setCopyStatus('Select and copy the report below.')
    }
  }

  return (
    <aside aria-label="Startup diagnostics" style={{
      position: 'fixed', right: 12, bottom: 90, zIndex: 2147483000,
      maxWidth: 'calc(100vw - 24px)', color: '#17212b', fontSize: NDJC_TEXT.sizes.label
    }}>
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}
        style={{ background: '#fff', color: '#17212b', border: '1px solid #aab5bd', borderRadius: 8, padding: '8px 12px' }}>
        Startup diagnostics
      </button>
      {expanded && <div style={{ marginTop: 6, padding: 12, background: '#fff', border: '1px solid #aab5bd',
        borderRadius: 8, width: 'min(350px, calc(100vw - 24px))', boxSizing: 'border-box' }}>
        <textarea readOnly aria-label="Startup timing report" value={report}
          style={{ display: 'block', width: '100%', height: 180, boxSizing: 'border-box', fontSize: NDJC_TEXT.sizes.body, fontFamily: 'inherit' }} />
        <button type="button" onClick={() => void copyReport()} style={{ marginTop: 8 }}>Copy report</button>
        <span role="status" style={{ marginLeft: 8 }}>{copyStatus}</span>
      </div>}
    </aside>
  )
}
