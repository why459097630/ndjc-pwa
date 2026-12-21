'use client'

import React from 'react'
import type { BookingPaymentCurrency, DepositSettingsController } from '@/contracts/showcase-ui/bookingPayments'
import { NDJC_GLOBAL_UI_TOKENS, NdjcToggleRow, NdjcPillButton, NdjcTextField, NdjcSelectField,
  EditItemSectionCard, EditItemSectionTitle, EditItemBodySmallText } from '../showcaseCommonComponents'

const currencies: BookingPaymentCurrency[] = ['usd','eur','gbp','jpy','cad','aud']

export function BookingDepositSettings({ settings, readOnly = false }: { settings: DepositSettingsController; readOnly?: boolean }) {
  const { status, ready, busy, message } = settings
  return <EditItemSectionCard>
    <section style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent }}>
      <EditItemSectionTitle title="Booking deposits" subtitle="Set the store-wide deposit policy." />
      {!status && !message && <p role="status">Loading…</p>}
      {status && <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToField }}>
        <NdjcToggleRow label="Require deposits"
          checked={settings.enabled}
          enabled={!busy && !readOnly && (settings.canEnable || settings.enabled)} onChange={settings.setEnabled} />
        <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
          <EditItemBodySmallText>Enable deposits for services marked as requiring a deposit.</EditItemBodySmallText>
          {!ready && <EditItemBodySmallText>Connect a verified Stripe account in Payment settings to enable deposits.</EditItemBodySmallText>}
        </div>
        <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
          <NdjcSelectField label="Currency" value={settings.currency} disabled={busy || readOnly}
            onChange={value => settings.setCurrency(value as BookingPaymentCurrency)}>
            {currencies.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
          </NdjcSelectField>
          <EditItemBodySmallText>Currency used for booking deposits.</EditItemBodySmallText>
        </div>
        <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
          <NdjcTextField label="Full refund notice (hours)" type="number" min="0" max="168" value={settings.hours}
            disabled={busy || readOnly} onChange={settings.setHours} />
          <EditItemBodySmallText>How many hours before the appointment customers must cancel to receive a full deposit refund.</EditItemBodySmallText>
        </div>
        <EditItemBodySmallText>Choose services in the item editor and set their amounts in Payment settings. Clear existing amounts before changing currency.</EditItemBodySmallText>
      </div>}
      {message && <p role="status">{message}</p>}
      {message && <NdjcPillButton disabled={busy} onClick={settings.reload}>Reload settings</NdjcPillButton>}
    </section>
  </EditItemSectionCard>
}
