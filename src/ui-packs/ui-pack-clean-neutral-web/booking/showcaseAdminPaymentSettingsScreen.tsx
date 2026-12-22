'use client'

import React from 'react'
import type { PaymentSettingsActions } from '@/contracts/showcase-ui/bookingPayments'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcControlPillButton,
  EditItemHeaderText, EditItemSectionCard, EditItemSectionTitle, NdjcSelectField, EditItemBodySmallText,
  EditItemErrorText, NdjcLoadingStatus, SectionDivider, NdjcBaseDialog } from '../showcaseCommonComponents'

function countryName(code?: string) {
  if (!code) return 'Unknown'
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code } catch { return code }
}

export function ShowcaseAdminPaymentSettings({ actions }: { actions: PaymentSettingsActions }) {
  const accounts = actions.accounts
  const { status, busy, refreshing, verified, message } = accounts
  const current = status?.current
  const pending = status?.pending
  const [replacing, setReplacing] = React.useState(false)
  const [country, setCountry] = React.useState('')
  const [dialog, setDialog] = React.useState<'create' | 'activate' | 'cancel' | null>(null)
  const showCreate = Boolean(status?.configured && !pending && (!current || replacing))
  const locked = Boolean(busy || refreshing || !verified || actions.readOnly)

  function closeDialog() { if (!busy) setDialog(null) }
  function confirm() {
    if (locked) return
    if (dialog === 'create' && country) {
      setDialog(null); setReplacing(false); setCountry(''); accounts.create(country)
    } else if (dialog === 'activate' && pending) {
      setDialog(null); accounts.activate(pending.id)
    } else if (dialog === 'cancel' && pending) {
      setDialog(null); accounts.cancel(pending.id)
    }
  }

  return <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
    <section style={{ height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
      padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${APK_EDIT_ITEM_UI.screenPadding}px + env(safe-area-inset-bottom))` }}>
      <section aria-busy={busy || refreshing} style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth, margin: '0 auto',
        display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.titleToFirstSection }}>
        <EditItemHeaderText title="Payment settings" subtitle="Connect Stripe to receive booking deposits directly." />
        {!status && !message && <NdjcLoadingStatus />}
        {status && !status.configured && <EditItemBodySmallText>Stripe is currently unavailable on this platform.</EditItemBodySmallText>}
        {status?.configured && <>
          <EditItemSectionCard>
            <section style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent }}>
              <EditItemSectionTitle title="Stripe account" />
              {current ? <>
                <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
                  <EditItemBodySmallText>Account status</EditItemBodySmallText>
                  <p role="status" style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong, fontWeight: 600 }}>
                    {current.needsReconnect ? 'Replacement required' : current.ready ? 'Ready to receive payments'
                      : current.detailsSubmitted ? 'Not ready to receive payments' : 'Setup incomplete'}
                  </p>
                  <EditItemBodySmallText>Country · {countryName(current.country)}</EditItemBodySmallText>
                  {current.mode && <EditItemBodySmallText>{current.mode === 'test' ? 'Test mode · No real payments are collected.' : 'Live mode'}</EditItemBodySmallText>}
                </div>
                {!replacing && !pending && <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.sm }}>
                  {!current.ready && !current.needsReconnect && <NdjcControlPillButton tone="adminAction" fullWidth active={!locked} disabled={locked}
                    onClick={accounts.continueCurrent}>Continue setup</NdjcControlPillButton>}
                  {!current.needsReconnect && <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked} onClick={accounts.manage}>Manage Stripe account</NdjcControlPillButton>}
                  <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked} onClick={() => { setCountry(''); setReplacing(true) }}>Replace Stripe account</NdjcControlPillButton>
                </div>}
              </> : <EditItemBodySmallText>No Stripe account has been created.</EditItemBodySmallText>}
              {showCreate && <>
                <SectionDivider />
                <NdjcSelectField label="Business country or region" value={country} disabled={locked} onChange={setCountry}>
                  <option value="">Select a country</option>
                  {status.countries.map(code => <option key={code} value={code}>{countryName(code)}</option>)}
                </NdjcSelectField>
                <EditItemBodySmallText>Choose the country where your business is registered.</EditItemBodySmallText>
                <NdjcControlPillButton tone="adminAction" fullWidth active={!locked && Boolean(country)} disabled={locked || !country} onClick={() => setDialog('create')}>Create Stripe account</NdjcControlPillButton>
                {replacing && <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked} onClick={() => { setReplacing(false); setCountry('') }}>Cancel</NdjcControlPillButton>}
              </>}
            </section>
          </EditItemSectionCard>
          {pending && <EditItemSectionCard>
            <section style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent }}>
              <EditItemSectionTitle title="Account in progress" />
              <EditItemBodySmallText>Country · {countryName(pending.country)}</EditItemBodySmallText>
              <p role="status" style={{ margin: 0, fontWeight: 600 }}>{pending.ready ? 'Ready to switch' : 'Setup incomplete'}</p>
              {current && <EditItemBodySmallText>Your current account remains in use until you confirm the switch.</EditItemBodySmallText>}
              {pending.ready
                ? <NdjcControlPillButton tone="adminAction" fullWidth active={!locked} disabled={locked} onClick={() => setDialog('activate')}>Switch receiving account</NdjcControlPillButton>
                : <NdjcControlPillButton tone="adminAction" fullWidth active={!locked} disabled={locked} onClick={() => accounts.resume(pending.id)}>Continue setup</NdjcControlPillButton>}
              <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked} onClick={accounts.reload}>Check status</NdjcControlPillButton>
              <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked} onClick={() => setDialog('cancel')}>Cancel account request</NdjcControlPillButton>
            </section>
          </EditItemSectionCard>}
          {actions.readOnly && <EditItemBodySmallText>Payment settings are read-only.</EditItemBodySmallText>}
        </>}
        {message && <div role="alert"><EditItemErrorText>{message}</EditItemErrorText></div>}
        {message && <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={busy || refreshing} onClick={accounts.reload}>Reload settings</NdjcControlPillButton>}
      </section>
    </section>
    {dialog && <NdjcBaseDialog
      title={dialog === 'create' ? 'Confirm business country' : dialog === 'activate' ? 'Switch receiving account?' : 'Cancel account request?'}
      message={dialog === 'create'
        ? `Create a Stripe account for ${countryName(country)}? The country usually cannot be changed after creation.`
        : dialog === 'activate'
          ? 'New booking deposits will go to the new account. Existing payments, refunds and disputes remain with the original account.'
          : 'The current receiving account will remain unchanged. The Stripe account, if created, will not be deleted.'}
      confirmText={dialog === 'create' ? 'Create account' : dialog === 'activate' ? 'Confirm switch' : 'Cancel request'}
      cancelText="Go back" confirmEnabled={!locked} onConfirmClick={confirm}
      onDismissRequest={closeDialog} onDismissClick={closeDialog} />}
  </NdjcUnifiedBackground>
}
