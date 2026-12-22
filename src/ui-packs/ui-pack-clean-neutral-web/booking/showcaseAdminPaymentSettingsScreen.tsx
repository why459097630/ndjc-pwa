'use client'

import React from 'react'
import type { PaymentSettingsActions } from '@/contracts/showcase-ui/bookingPayments'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcPillButton,
  EditItemSectionCard, EditItemSectionTitle, NdjcTextField, EditItemBodySmallText, NdjcLoadingStatus } from '../showcaseCommonComponents'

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
    catch { setMessage('Unable to open Stripe. Check your account and platform configuration.') }
    finally { setBusy(false) }
  }
  return <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
    <section style={{ height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
      padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${APK_EDIT_ITEM_UI.screenPadding}px + env(safe-area-inset-bottom))` }}>
      <section style={{ maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth, margin: '0 auto', display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
        <h1 style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong, fontSize: APK_EDIT_ITEM_UI.titleFontSize,
          lineHeight: APK_EDIT_ITEM_UI.titleLineHeight }}>Payment settings</h1>
        <EditItemSectionCard>
          <section style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
            <EditItemSectionTitle title="Stripe account" subtitle="Receive booking deposits in your own connected account." />
            {!status && !settings.message && <NdjcLoadingStatus />}
            {status && !status.configured && <EditItemBodySmallText>Stripe is not configured for this platform yet.</EditItemBodySmallText>}
            {status?.configured && <>
              <p role="status" style={{ margin: 0 }}>{status.needsReconnect ? 'Reconnect Stripe to receive deposits directly' :
                status.connected ? (settings.ready ? 'Ready to receive payments' : 'Setup or verification required') : 'Not connected'}</p>
              {status.mode && <EditItemBodySmallText>Mode · {status.mode}</EditItemBodySmallText>}
              {(!status.connected || status.needsReconnect) && <NdjcTextField label="Business country code" value={country}
                disabled={actions.readOnly} maxLength={2} placeholder="US" onChange={value => setCountry(value.toUpperCase())} />}
              {status.needsReconnect ? <NdjcPillButton disabled={busy || actions.readOnly || !/^[A-Z]{2}$/.test(country)}
                onClick={() => void open('reconnect')}>Reconnect Stripe account</NdjcPillButton> : !settings.ready &&
                <NdjcPillButton disabled={busy || actions.readOnly || (!status.connected && !/^[A-Z]{2}$/.test(country))}
                  onClick={() => void open('connect')}>{status.connected ? 'Continue Stripe setup' : 'Connect Stripe'}</NdjcPillButton>}
              {status.connected && <NdjcPillButton disabled={busy || actions.readOnly} onClick={() => void open('manage')}>Manage account and payments in Stripe</NdjcPillButton>}
            </>}
            {message && <p role="alert">{message}</p>}
          </section>
        </EditItemSectionCard>
        <EditItemSectionCard>
          <section style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
            <EditItemSectionTitle title="Service deposit amounts" subtitle="Set an amount for each service that requires a booking deposit." />
            {status && !status.settings?.enabled && <EditItemBodySmallText>Enable deposits in Booking settings first.</EditItemBodySmallText>}
            {status && <>
              <NdjcTextField label="Search services" placeholder="Search by name" value={settings.search} onChange={settings.setSearch} />
              {!settings.items.length && <EditItemBodySmallText>No matching deposit services.</EditItemBodySmallText>}
              {settings.items.map(item => <section key={item.id} style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
                <NdjcTextField label={item.name + ' · ' + (status.settings?.currency ?? 'usd').toUpperCase()}
                  inputMode="decimal" placeholder="Deposit amount" value={settings.amounts[item.id] ?? ''}
                  disabled={settings.busy || actions.readOnly} onChange={value => settings.setAmount(item.id, value)} />
                {!item.required && <EditItemBodySmallText>Deposit off · Saved amount</EditItemBodySmallText>}
                {item.required && item.amount_minor == null && <EditItemBodySmallText>Deposit amount needed</EditItemBodySmallText>}
                <NdjcPillButton disabled={settings.busy || actions.readOnly || !item.required} onClick={() => settings.saveAmount(item.id)}>Save amount</NdjcPillButton>
                {item.amount_minor != null && <NdjcPillButton disabled={settings.busy || actions.readOnly}
                  onClick={() => settings.saveAmount(item.id, true)}>Clear amount</NdjcPillButton>}
              </section>)}
              {settings.hasMore && <NdjcPillButton disabled={settings.busy} onClick={settings.loadMore}>Load more</NdjcPillButton>}
            </>}
          </section>
        </EditItemSectionCard>
        {settings.message && <p role="status">{settings.message}</p>}
        {settings.message && <NdjcPillButton disabled={settings.busy} onClick={settings.reload}>Reload settings</NdjcPillButton>}
      </section>
    </section>
  </NdjcUnifiedBackground>
}
