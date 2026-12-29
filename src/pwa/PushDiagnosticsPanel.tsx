'use client'

import { useEffect, useState } from 'react'
import { NDJC_TEXT } from '../ui-packs/ui-pack-clean-neutral-web/common/showcaseTextConfig'
import { formatPushDiagnostics } from './pushDiagnostics'

export function PushDiagnosticsPanel({ storeId }: { storeId: string }) {
  const [enabled, setEnabled] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const [report, setReport] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    setEnabled(new URLSearchParams(window.location.search).get('ndjc_push_debug') === '1')
  }, [])

  useEffect(() => {
    if (!enabled || !expanded) return
    let current = true
    void formatPushDiagnostics(storeId).then(value => { if (current) setReport(value) })
      .catch(() => { if (current) setStatus('Unable to read diagnostics.') })
    return () => { current = false }
  }, [enabled, expanded, storeId])

  if (!enabled) return null

  async function refresh() {
    setStatus('')
    try { setReport(await formatPushDiagnostics(storeId)) }
    catch { setStatus('Unable to read diagnostics.') }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(report)
      setStatus('Copied')
    } catch { setStatus('Select and copy the report below.') }
  }

  return (
    <aside aria-label="Push diagnostics" style={{ position: 'fixed', left: 12, bottom: 90,
      zIndex: 2147483001, maxWidth: 'calc(100vw - 24px)', color: '#17212b', fontSize: NDJC_TEXT.sizes.label }}>
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}
        style={{ background: '#fff', color: '#17212b', border: '1px solid #aab5bd', borderRadius: 12, padding: '8px 12px' }}>
        Push diagnostics
      </button>
      {expanded && <div style={{ position: 'absolute', bottom: 'calc(100% + 6px)', left: 0,
        padding: 12, background: '#fff', border: '1px solid #aab5bd',
        borderRadius: 12, width: 'min(350px, calc(100vw - 48px))', boxSizing: 'border-box' }}>
        <textarea readOnly aria-label="Push diagnostic report" value={report}
          style={{ display: 'block', width: '100%', height: 'min(220px, 35vh)', boxSizing: 'border-box',
            fontSize: NDJC_TEXT.sizes.body, fontFamily: 'inherit' }} />
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => void refresh()}>Refresh</button>
          <button type="button" disabled={!report} onClick={() => void copy()}>Copy report</button>
        </div>
        <span role="status">{status}</span>
      </div>}
    </aside>
  )
}
