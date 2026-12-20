'use client'

import React from 'react'
import type { BookingPaymentStatus, PaymentSettingsActions } from '@/contracts/showcase-ui/bookingPayments'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcPillButton,
  EditItemSectionCard, EditItemSectionTitle } from '../showcaseCommonComponents'

export function openStripePage(value: unknown) {
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') throw new Error('Invalid link')
  const url = new URL(value.url)
  if (url.protocol !== 'https:' || !(url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com'))) throw new Error('Invalid link')
  window.location.assign(url.toString())
}

export function ShowcaseAdminPaymentSettings({ actions }: { actions: PaymentSettingsActions }) {
  const [status, setStatus] = React.useState<BookingPaymentStatus | null>(null)
  const [country, setCountry] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState('')
  React.useEffect(() => {
    let active = true
    void actions.paymentAction('status').then(v => { if (active) {
      const next = v as BookingPaymentStatus
      setStatus(next)
      if (next.country) setCountry(next.country)
    } },
      () => { if (active) setMessage('Unable to load payment settings. Please reopen this page.') })
    return () => { active = false }
  }, [actions.paymentAction])
  async function open(action: 'connect' | 'reconnect' | 'manage') {
    if (actions.readOnly) return
    setBusy(true); setMessage('')
    try { openStripePage(await actions.paymentAction(action, { country: country.trim().toUpperCase() })) }
    catch { setMessage('Unable to open Stripe. Check your account and platform configuration.') }
    finally { setBusy(false) }
  }
  const ready = !status?.needsReconnect && status?.chargesEnabled && status.payoutsEnabled && status.detailsSubmitted
  return <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
    <section style={{ height: '100%', minHeight: 0, overflowY: 'auto',
      padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${APK_EDIT_ITEM_UI.screenPadding}px` }}>
      <section style={{ maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth, margin: '0 auto', display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
        <h1 style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong, fontSize: APK_EDIT_ITEM_UI.titleFontSize }}>Payment settings</h1>
        <EditItemSectionCard>
          <section style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
            <EditItemSectionTitle title="Stripe account" subtitle="Receive booking deposits in your own connected account." />
            {!status && !message && <p role="status">Loading…</p>}
            {status && !status.configured && <p>Stripe is not configured for this platform yet.</p>}
            {status?.configured && <>
              <p role="status">{status.needsReconnect ? 'Reconnect Stripe to receive deposits directly' : status.connected ? (ready ? 'Ready to receive payments' : 'Setup or verification required') : 'Not connected'}</p>
              {status.mode && <p>Mode · {status.mode}</p>}
              {(!status.connected || status.needsReconnect) && <label>Business country code
                <input value={country} disabled={actions.readOnly} maxLength={2} placeholder="US" onChange={e => setCountry(e.target.value.toUpperCase())}
                  style={{ display: 'block', width: '100%', padding: 10, borderRadius: APK_EDIT_ITEM_UI.fieldRadius }} />
              </label>}
              {status.needsReconnect ? <NdjcPillButton disabled={busy || actions.readOnly || !/^[A-Z]{2}$/.test(country)}
                onClick={() => void open('reconnect')}>Reconnect Stripe account</NdjcPillButton> : !ready &&
                <NdjcPillButton disabled={busy || actions.readOnly || (!status.connected && !/^[A-Z]{2}$/.test(country))}
                  onClick={() => void open('connect')}>{status.connected ? 'Continue Stripe setup' : 'Connect Stripe'}</NdjcPillButton>}
              {status.connected && <NdjcPillButton disabled={busy || actions.readOnly} onClick={() => void open('manage')}>Manage account and payments in Stripe</NdjcPillButton>}
            </>}
            {message && <p role="alert">{message}</p>}
          </section>
        </EditItemSectionCard>
      </section>
    </section>
  </NdjcUnifiedBackground>
}
