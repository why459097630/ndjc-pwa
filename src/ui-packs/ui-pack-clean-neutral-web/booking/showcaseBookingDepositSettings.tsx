'use client'

import React from 'react'
import type { BookingPaymentCurrency, DepositSettingsController } from '@/contracts/showcase-ui/bookingPayments'
import { APK_EDIT_ITEM_UI, NdjcToggleRow, NdjcPillButton, NdjcTextField, NdjcSelectField,
  EditItemSectionCard, EditItemSectionTitle, EditItemBodySmallText } from '../showcaseCommonComponents'

const currencies: BookingPaymentCurrency[] = ['usd','eur','gbp','jpy','cad','aud']

export function BookingDepositSettings({ settings, readOnly = false }: { settings: DepositSettingsController; readOnly?: boolean }) {
  const { status, ready, busy, message } = settings
  return <EditItemSectionCard>
    <section style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
      <EditItemSectionTitle title="Booking deposits" subtitle="Set the store-wide deposit policy." />
      {!status && !message && <p role="status">Loading…</p>}
      {status && <>
        {!ready && <EditItemBodySmallText>Connect a verified Stripe account in Payment settings to enable deposits.</EditItemBodySmallText>}
        <NdjcToggleRow label="Require deposits" checked={settings.enabled}
          enabled={!busy && !readOnly && (settings.canEnable || settings.enabled)} onChange={settings.setEnabled} />
        <NdjcSelectField label="Currency" value={settings.currency} disabled={busy || readOnly}
          onChange={value => settings.setCurrency(value as BookingPaymentCurrency)}>
          {currencies.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
        </NdjcSelectField>
        <NdjcTextField label="Full refund notice (hours)" type="number" min="0" max="168" value={settings.hours}
          disabled={busy || readOnly} onChange={settings.setHours} />
        <EditItemBodySmallText>Choose services in the item editor and set their amounts in Payment settings. Clear existing amounts before changing currency.</EditItemBodySmallText>
        <NdjcPillButton disabled={busy || readOnly} onClick={settings.saveGlobals}>{busy ? 'Saving…' : 'Save deposit settings'}</NdjcPillButton>
      </>}
      {message && <p role="status">{message}</p>}
      {message && <NdjcPillButton disabled={busy} onClick={settings.reload}>Reload settings</NdjcPillButton>}
    </section>
  </EditItemSectionCard>
}
