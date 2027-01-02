'use client'
import { NdjcUnifiedBackground, NdjcControlPillButton, EditItemHeaderText, EditItemSectionCard,
  EditItemBodySmallText, EditItemErrorText, NDJC_GLOBAL_UI_TOKENS } from '../showcaseCommonComponents'
import type { useMerchantAuthorization } from '@/features/merchant-mcp/useMerchantAuthorization'

export function AuthorizationScreen({ state }: { state: ReturnType<typeof useMerchantAuthorization> }) {
  const { spacing, layout } = NDJC_GLOBAL_UI_TOKENS
  return <NdjcUnifiedBackground>
    <main style={{ maxWidth: layout.contentMaxWidth, margin: '0 auto', padding: layout.contentPaddingX,
      display: 'grid', gap: spacing.lg }}>
      <EditItemHeaderText title="Connect NDJC" subtitle="Authorize an AI client to manage your store." />
      {state.details && <EditItemSectionCard>
        <div style={{ display: 'grid', gap: spacing.sm }}>
          <strong>{state.details.client_name}</strong>
          <EditItemBodySmallText>Connection destination: {state.details.redirect_host}</EditItemBodySmallText>
          <EditItemBodySmallText>This client can request access to your store operations. Review changes before approving them in the conversation. You can revoke the connection in NDJC.</EditItemBodySmallText>
          {!state.signedIn && <form onSubmit={e => { e.preventDefault(); void state.signIn() }}
            style={{ display: 'grid', gap: spacing.sm }}>
            <label>Email<input required type="email" autoComplete="username" value={state.email}
              onChange={e => state.setEmail(e.target.value)} /></label>
            <label>Password<input required type="password" autoComplete="current-password" value={state.password}
              onChange={e => state.setPassword(e.target.value)} /></label>
            <NdjcControlPillButton tone="adminAction" disabled={state.busy} onClick={() => void state.signIn()}>Sign in</NdjcControlPillButton>
          </form>}
          {state.signedIn && <NdjcControlPillButton tone="adminAction" disabled={state.busy}
            onClick={() => void state.decide(true)}>Allow access</NdjcControlPillButton>}
          <NdjcControlPillButton tone="adminSecondary" disabled={state.busy}
            onClick={() => void state.decide(false)}>Deny</NdjcControlPillButton>
        </div>
      </EditItemSectionCard>}
      {state.error && <div role="alert"><EditItemErrorText>{state.error}</EditItemErrorText></div>}
    </main>
  </NdjcUnifiedBackground>
}
