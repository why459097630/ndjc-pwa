'use client'

import React from 'react'
import type { PaymentSettingsActions } from '@/contracts/showcase-ui/bookingPayments'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcPillButton, NdjcPrimaryActionButton,
  EditItemHeaderText, EditItemSectionCard, EditItemSectionTitle, NdjcTextField, EditItemBodySmallText,
  EditItemErrorText, NdjcLoadingStatus, SectionDivider } from '../showcaseCommonComponents'

export function openStripePage(value: unknown) {
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') throw new Error('Invalid link')
  const url = new URL(value.url)
  if (url.protocol !== 'https:' || !(url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com'))) throw new Error('Invalid link')
  window.location.assign(url.toString())
}

export function ShowcaseAdminPaymentSettings({ actions }: { actions: PaymentSettingsActions }) {
  const settings = actions.depositSettings
  const status = settings.status
  const [country, setCountry] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState('')
  React.useEffect(() => { if (status?.country) setCountry(status.country) }, [status?.country])
  async function open(action: 'connect' | 'reconnect' | 'manage') {
    if (actions.readOnly) return
    setBusy(true); setMessage('')
    try { openStripePage(await actions.paymentAction(action, { country: country.trim().toUpperCase() })) }
    catch { setMessage('Could not open Stripe. Please try again.') }
    finally { setBusy(false) }
  }
  return <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
    <section style={{ height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
      padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${APK_EDIT_ITEM_UI.screenPadding}px + env(safe-area-inset-bottom))` }}>
      <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth, margin: '0 auto',
        display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.titleToFirstSection }}>
        <EditItemHeaderText title="Payment settings" subtitle="Connect Stripe to receive booking deposits directly." />
        <EditItemSectionCard>
          <section style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent }}>
            <EditItemSectionTitle title="Stripe account" />
            {!status && !settings.message && <NdjcLoadingStatus />}
            {status && !status.configured && <EditItemBodySmallText>Stripe is currently unavailable on this platform.</EditItemBodySmallText>}
            {status?.configured && <>
              <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
                <EditItemBodySmallText>Account status</EditItemBodySmallText>
                <p role="status" style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
                  fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize, lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight, fontWeight: 600 }}>
                  {status.needsReconnect ? 'Reconnect required' :
                    status.connected ? (settings.ready ? 'Ready to receive payments' : 'Setup or verification required') : 'Not connected'}
                </p>
                {status.mode && <EditItemBodySmallText>{status.mode === 'test' ? 'Test mode · No real payments are collected.' : 'Live mode'}</EditItemBodySmallText>}
              </div>
              {(!status.connected || status.needsReconnect) && <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToHelper }}>
                <NdjcTextField label="Business country code" value={country}
                  disabled={actions.readOnly || busy} maxLength={2} placeholder="US" onChange={value => setCountry(value.toUpperCase())} />
                <EditItemBodySmallText>Enter the two-letter country or region code for your business.</EditItemBodySmallText>
              </div>}
              <SectionDivider />
              <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.sm }}>
                {status.needsReconnect ? <NdjcPrimaryActionButton disabled={actions.readOnly || !/^[A-Z]{2}$/.test(country)}
                  isLoading={busy} onClick={() => void open('reconnect')}>Reconnect Stripe account</NdjcPrimaryActionButton> : !settings.ready &&
                  <NdjcPrimaryActionButton disabled={actions.readOnly || (!status.connected && !/^[A-Z]{2}$/.test(country))}
                    isLoading={busy} onClick={() => void open('connect')}>{status.connected ? 'Continue Stripe setup' : 'Connect Stripe'}</NdjcPrimaryActionButton>}
                {status.connected && (settings.ready && !status.needsReconnect
                  ? <NdjcPrimaryActionButton disabled={actions.readOnly} isLoading={busy} onClick={() => void open('manage')}>Manage Stripe account</NdjcPrimaryActionButton>
                  : <NdjcPillButton disabled={busy || actions.readOnly} onClick={() => void open('manage')}>Manage Stripe account</NdjcPillButton>)}
              </div>
              {actions.readOnly && <EditItemBodySmallText>Payment settings are read-only.</EditItemBodySmallText>}
            </>}
            {message && <div role="alert"><EditItemErrorText>{message}</EditItemErrorText></div>}
          </section>
        </EditItemSectionCard>
        {settings.message && <div role="status"><EditItemBodySmallText>{settings.message}</EditItemBodySmallText></div>}
        {settings.message && <NdjcPillButton disabled={settings.busy} onClick={settings.reload}>Reload settings</NdjcPillButton>}
      </section>
    </section>
  </NdjcUnifiedBackground>
}
