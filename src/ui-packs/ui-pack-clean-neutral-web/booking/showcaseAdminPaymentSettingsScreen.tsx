'use client'

import { NDJC_TEXT } from '../common/showcaseTextConfig'
import React from 'react'
import type { PaymentSettingsActions } from '@/contracts/showcase-ui/bookingPayments'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcControlPillButton,
  EditItemHeaderText, EditItemSectionCard, EditItemSectionTitle, NdjcSelectField, EditItemBodySmallText,
  EditItemErrorText, SectionDivider, NdjcBaseDialog, NdjcStatusBadge } from '../showcaseCommonComponents'

function countryName(code?: string) {
  if (!code) return 'Unknown'
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code } catch { return code }
}

function AccountStatusDetails({ country, tone, children }: {
  country?: string
  tone: 'positive' | 'warning' | 'neutral'
  children: React.ReactNode
}) {
  const { colors, spacing, typography } = NDJC_GLOBAL_UI_TOKENS
  return <div style={{ display: 'grid', justifyItems: 'start', gap: spacing.xxs }}>
    <div role="status" style={{ display: 'flex' }}>
      <NdjcStatusBadge tone={tone} filled={tone === 'neutral'}>{children}</NdjcStatusBadge>
    </div>
    <span style={{ minWidth: 0, overflowWrap: 'anywhere', color: colors.textMuted,
      fontSize: typography.bodyMedium.fontSize, lineHeight: typography.bodyMedium.lineHeight, fontWeight: NDJC_TEXT.weights.regular }}>
      Country · {countryName(country)}
    </span>
  </div>
}

export function LegacyShowcaseAdminPaymentSettings({ actions }: { actions: PaymentSettingsActions }) {
  const accounts = actions.accounts
  const { status, busy, refreshing, verified, message } = accounts
  const current = status?.current
  const pending = status?.pending
  const ready = Boolean(current?.ready && !current.needsReconnect)
  const showDraft = Boolean(pending || (current && !ready))
  const reviewing = (pending ? pending.progress : current?.progress) === 'verifying' && !pending?.ready
  const [choosingCountry, setChoosingCountry] = React.useState<'configured' | 'draft' | 'initial' | null>(null)
  const [country, setCountry] = React.useState('')
  const [dialog, setDialog] = React.useState<'create' | 'activate' | 'cancel' | null>(null)
  const locked = Boolean(busy || !verified || actions.readOnly)
  const sectionStyle = { display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent }
  const buttonStyle = { display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.sm }
  const actionListStyle = { display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.lg }
  const actionStyle = { display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }

  function closeDialog() { if (!busy) setDialog(null) }
  function chooseCountry(target: 'configured' | 'draft' | 'initial') { setCountry(''); setChoosingCountry(target) }
  function cancelChoice() { setCountry(''); setChoosingCountry(null) }
  function confirm() {
    if (locked || (dialog === 'create' && choosingCountry === 'configured' && pending)) return
    if (dialog === 'create' && country) {
      setDialog(null); cancelChoice(); accounts.create(country)
    } else if (dialog === 'activate' && pending) {
      setDialog(null); accounts.activate(pending.id)
    } else if (dialog === 'cancel' && pending) {
      setDialog(null); accounts.cancel(pending.id)
    }
  }

  const countryForm = choosingCountry && status && <section style={sectionStyle}>
    <SectionDivider />
    <NdjcSelectField label="Business country or region" value={country} disabled={locked} onChange={setCountry}>
      <option value="">Select a country</option>
      {status.countries.map(code => <option key={code} value={code}>{countryName(code)}</option>)}
    </NdjcSelectField>
    <EditItemBodySmallText>Choose the country where your business is registered.</EditItemBodySmallText>
    <div style={buttonStyle}>
      <NdjcControlPillButton tone="adminAction" fullWidth active={!locked && Boolean(country)} disabled={locked || !country}
        onClick={() => setDialog('create')}>Create Stripe account</NdjcControlPillButton>
      <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked} onClick={cancelChoice}>Cancel</NdjcControlPillButton>
    </div>
  </section>

  return <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
    <section style={{ height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
      padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${APK_EDIT_ITEM_UI.screenPadding}px + env(safe-area-inset-bottom))` }}>
      <section aria-busy={busy || (!verified && refreshing)} style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth, margin: '0 auto',
        display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.titleToFirstSection }}>
        <EditItemHeaderText title="Payment settings" subtitle="Connect Stripe to receive booking deposits directly." />
        {!status && !message && <EditItemSectionCard>
          <section style={sectionStyle} aria-busy="true">
            <EditItemSectionTitle title="Account status" />
            <div role="status">
              <NdjcControlPillButton tone="adminAction" fullWidth disabled>Loading account settings…</NdjcControlPillButton>
            </div>
          </section>
        </EditItemSectionCard>}
        {status && !status.configured && <EditItemBodySmallText>Stripe is currently unavailable on this platform.</EditItemBodySmallText>}
        {status?.configured && <>
          {ready && current && <EditItemSectionCard>
            <section style={sectionStyle}>
              <EditItemSectionTitle title="Current receiving account" />
              <AccountStatusDetails country={current.country} tone="positive">Ready to receive payments</AccountStatusDetails>
              <EditItemBodySmallText>New booking deposits are sent to this account.</EditItemBodySmallText>
              <div style={actionListStyle}>
                <div style={actionStyle}>
                  <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked} onClick={accounts.manage}>Manage Stripe account</NdjcControlPillButton>
                  <EditItemBodySmallText>View payments, payouts and account details.</EditItemBodySmallText>
                </div>
                <div style={actionStyle}>
                  <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked || Boolean(pending)} onClick={() => chooseCountry('configured')}>Replace Stripe account</NdjcControlPillButton>
                  <EditItemBodySmallText>{pending ? 'An account replacement is already in progress.' : 'Set up a new account to receive future deposits.'}</EditItemBodySmallText>
                </div>
              </div>
              {choosingCountry === 'configured' && !pending && countryForm}
            </section>
          </EditItemSectionCard>}
          {showDraft && <EditItemSectionCard>
            <section style={sectionStyle}>
              {ready && current && <SectionDivider />}
              <EditItemSectionTitle title="Account in progress" />
              <AccountStatusDetails country={pending?.country ?? current?.country} tone={pending?.ready || reviewing ? 'neutral' : 'warning'}>
                {pending?.ready ? 'Ready to confirm' : reviewing ? 'Verification in progress' : 'Setup incomplete'}
              </AccountStatusDetails>
              {ready && pending && <EditItemBodySmallText>Your current account stays active until you confirm the switch.</EditItemBodySmallText>}
              <div style={actionListStyle}>
                {pending?.ready
                  ? <div style={actionStyle}>
                      <NdjcControlPillButton tone="adminAction" fullWidth active={!locked} disabled={locked}
                        onClick={() => setDialog('activate')}>{ready ? 'Confirm switch' : 'Confirm account'}</NdjcControlPillButton>
                      <EditItemBodySmallText>Confirm this account for future booking deposits.</EditItemBodySmallText>
                    </div>
                  : (pending || !current?.needsReconnect) && <div style={actionStyle}>
                      <NdjcControlPillButton tone="adminAction" fullWidth active={!locked && !reviewing} disabled={locked || reviewing}
                        onClick={() => pending ? accounts.resume(pending.id) : accounts.continueCurrent()}>Continue setup</NdjcControlPillButton>
                      <EditItemBodySmallText>{reviewing ? 'Stripe is reviewing your information.' : 'Complete your Stripe account verification.'}</EditItemBodySmallText>
                    </div>}
                <div style={actionStyle}>
                  <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked} onClick={() => chooseCountry('draft')}>Change country</NdjcControlPillButton>
                  <EditItemBodySmallText>Create a new account with a different country.</EditItemBodySmallText>
                </div>
                {ready && pending && <div style={actionStyle}>
                  <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked}
                    onClick={() => setDialog('cancel')}>Cancel account request</NdjcControlPillButton>
                  <EditItemBodySmallText>Keep your configured account and cancel this request.</EditItemBodySmallText>
                </div>}
              </div>
              {choosingCountry === 'draft' && countryForm}
            </section>
          </EditItemSectionCard>}
          {!ready && !showDraft && <EditItemSectionCard>
            <section style={sectionStyle}>
              <EditItemSectionTitle title="Configure your account" />
              {choosingCountry === 'initial' ? countryForm : <NdjcControlPillButton tone="adminAction" fullWidth active={!locked} disabled={locked}
                onClick={() => chooseCountry('initial')}>Configure account</NdjcControlPillButton>}
            </section>
          </EditItemSectionCard>}
          {actions.readOnly && <EditItemBodySmallText>Payment settings are read-only.</EditItemBodySmallText>}
        </>}
        {message && <div role="alert"><EditItemErrorText>{message}</EditItemErrorText></div>}
        {message && <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={busy} onClick={accounts.reload}>Reload settings</NdjcControlPillButton>}
      </section>
    </section>
    {dialog && <NdjcBaseDialog
      title={dialog === 'create' ? 'Confirm business country' : dialog === 'activate' ? (ready ? 'Switch receiving account?' : 'Confirm receiving account?') : 'Cancel account request?'}
      message={dialog === 'create'
        ? `Create a Stripe account for ${countryName(country)}? The country usually cannot be changed after creation.${pending ? ' The previous unfinished request will be replaced.' : ''}`
        : dialog === 'activate'
          ? (ready ? 'New booking deposits will go to the new account. Existing payments, refunds and disputes remain with the original account.' : 'New booking deposits will go to this account after confirmation.')
          : 'The configured account will remain unchanged. The Stripe account, if created, will not be deleted.'}
      confirmText={dialog === 'create' ? 'Create account' : dialog === 'activate' ? (ready ? 'Confirm switch' : 'Confirm account') : 'Cancel request'}
      cancelText="Go back" confirmEnabled={!locked && !(dialog === 'create' && choosingCountry === 'configured' && pending)} onConfirmClick={confirm}
      onDismissRequest={closeDialog} onDismissClick={closeDialog} />}
  </NdjcUnifiedBackground>
}

export function ShowcaseAdminPaymentSettings({ actions }: { actions: PaymentSettingsActions }) {
  const { status, busy, message, connect, refresh, reload } = actions.paypal
  const [consent, setConsent] = React.useState(false)
  const locked = busy || Boolean(actions.readOnly)
  return <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
    <section style={{ height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
      padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${APK_EDIT_ITEM_UI.screenPadding}px + env(safe-area-inset-bottom))` }}>
      <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth, margin: '0 auto',
        display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.titleToFirstSection }}>
        <EditItemHeaderText title="Payment settings" subtitle="Connect PayPal to test booking deposits." />
        <EditItemSectionCard>
          <section style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent }}>
            <EditItemSectionTitle title="PayPal sandbox account" />
            {!status && <EditItemBodySmallText>Loading account settings…</EditItemBodySmallText>}
            {status && <div role="status"><NdjcStatusBadge tone={status.connected ? 'positive' : 'neutral'}>
              {status.connected ? 'Connected for sandbox payments' : status.pending ? 'Setup incomplete' : 'Not connected'}
            </NdjcStatusBadge></div>}
            {status && !status.configured && <EditItemBodySmallText>
              {status.testStore ? 'PayPal sandbox partner credentials are not configured.' : 'Sandbox payments are available only for registered test stores.'}
            </EditItemBodySmallText>}
            {status?.configured && <a href="https://www.paypal.com/us/legalhub/paypal/seller-protection" target="_blank" rel="noreferrer">PayPal Seller Protection terms</a>}
            {status?.configured && !status.connected && <>
              <NdjcControlPillButton tone="adminAction" fullWidth disabled={locked} active={!locked}
                onClick={() => setConsent(true)}>{status.pending ? 'Continue PayPal setup' : 'Connect PayPal'}</NdjcControlPillButton>
              {status.pending && <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={locked} onClick={refresh}>Check connection</NdjcControlPillButton>}
            </>}
            {status?.configured && status.connected && <EditItemBodySmallText>New test deposits go directly to the connected PayPal account.</EditItemBodySmallText>}
            <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={busy} onClick={reload}>Reload status</NdjcControlPillButton>
          </section>
        </EditItemSectionCard>
        {message && <div role="status"><EditItemBodySmallText>{message}</EditItemBodySmallText></div>}
      </section>
    </section>
    {consent && <NdjcBaseDialog title="Connect PayPal sandbox?"
      message="Continue to PayPal to authorize NDJC to process and refund test booking deposits for your account. PayPal will receive the account information needed for setup. Review PayPal's Seller Protection terms before continuing."
      confirmText="Continue to PayPal" cancelText="Go back" confirmEnabled={!locked}
      onConfirmClick={() => { setConsent(false); connect() }} onDismissRequest={() => setConsent(false)}
      onDismissClick={() => setConsent(false)} />}
  </NdjcUnifiedBackground>
}
