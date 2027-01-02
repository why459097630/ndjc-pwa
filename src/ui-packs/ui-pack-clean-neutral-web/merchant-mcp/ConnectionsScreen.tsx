'use client'
import { useState } from 'react'
import { NdjcUnifiedBackground, NdjcControlPillButton, EditItemHeaderText, EditItemSectionCard,
  EditItemErrorText, NDJC_GLOBAL_UI_TOKENS } from '../showcaseCommonComponents'
import type { useMerchantConnections } from '@/features/merchant-mcp/useMerchantConnections'
export function ConnectionsScreen({ state }: { state: ReturnType<typeof useMerchantConnections> }) {
  const [confirm, setConfirm] = useState<string | null>(null)
  return <NdjcUnifiedBackground><main style={{ maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
    margin: '0 auto', padding: 16, display: 'grid', gap: 16 }}>
    <EditItemHeaderText title="AI connections" subtitle="Review and revoke access to your store." />
    {state.rows === null ? <form onSubmit={e => { e.preventDefault(); void state.load() }} style={{ display: 'grid', gap: 12 }}>
      <label>Email<input required type="email" value={state.email} onChange={e => state.setEmail(e.target.value)} /></label>
      <label>Password<input required type="password" value={state.password} onChange={e => state.setPassword(e.target.value)} /></label>
      <NdjcControlPillButton tone="adminAction" disabled={state.busy} onClick={() => void state.load()}>Sign in</NdjcControlPillButton>
    </form> : state.rows.length === 0 ? <p>No active connections.</p> : state.rows.map(row =>
      <EditItemSectionCard key={row.id}><div style={{ display: 'grid', gap: 8 }}>
        <span>Client {row.client_id.slice(0, 12)}</span><span>Connected {new Date(row.created_at).toLocaleDateString()}</span>
        {confirm === row.id ? <>
          <NdjcControlPillButton tone="adminAction" disabled={state.busy} onClick={() => { void state.revoke(row.id); setConfirm(null) }}>Confirm revoke</NdjcControlPillButton>
          <NdjcControlPillButton tone="adminSecondary" onClick={() => setConfirm(null)}>Cancel</NdjcControlPillButton>
        </> : <NdjcControlPillButton tone="adminSecondary" onClick={() => setConfirm(row.id)}>Revoke</NdjcControlPillButton>}
      </div></EditItemSectionCard>)}
    {state.error && <div role="alert"><EditItemErrorText>{state.error}</EditItemErrorText></div>}
  </main></NdjcUnifiedBackground>
}
