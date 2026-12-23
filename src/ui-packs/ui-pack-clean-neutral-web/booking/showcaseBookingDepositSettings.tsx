'use client'

import React from 'react'
import type { BookingPaymentCurrency, DepositSettingsController, DepositMode } from '@/contracts/showcase-ui/bookingPayments'
import { NDJC_GLOBAL_UI_TOKENS, NdjcToggleRow, NdjcPillButton, NdjcTextField, NdjcSelectField,
  EditItemSectionCard, EditItemSectionTitle, EditItemBodySmallText } from '../showcaseCommonComponents'

const currencies: BookingPaymentCurrency[] = ['usd','eur','gbp','jpy','cad','aud']

export function BookingDepositSettings({ settings, readOnly = false, bookingEnabled }: { settings: DepositSettingsController; readOnly?: boolean; bookingEnabled: boolean }) {
  const { status, ready, busy, message } = settings
  return <EditItemSectionCard>
    <section style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent }}>
      <EditItemSectionTitle title="Booking deposits" />
      {!status && <div aria-busy={!message} style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
        <NdjcToggleRow label="Require deposits" checked={false} enabled={false} />
        {!message && <span role="status"><EditItemBodySmallText>Loading deposit settings…</EditItemBodySmallText></span>}
      </div>}
      {status && <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToField }}>
        <NdjcToggleRow label="Require deposits"
          checked={settings.enabled}
          enabled={!busy && !readOnly && ((settings.canEnable && bookingEnabled) || settings.enabled)} onChange={settings.setEnabled} />
        <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
          {!ready ? <EditItemBodySmallText>Connect a verified Stripe account in Payment settings to enable deposits.</EditItemBodySmallText>
            : <EditItemBodySmallText>{bookingEnabled ? 'Apply deposits to services marked in the item editor.' : 'Enable appointment booking first.'}</EditItemBodySmallText>}
        </div>
        {(settings.enabled || !/^\d+$/.test(settings.hours) || Number(settings.hours) > 168) && <>
        <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
          <NdjcSelectField label="Currency" value={settings.currency} disabled={busy || readOnly}
            onChange={value => settings.setCurrency(value as BookingPaymentCurrency)}>
            {currencies.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
          </NdjcSelectField>
        </div>
        <NdjcSelectField label="Default deposit method" value={settings.mode} disabled={busy || readOnly}
          onChange={value => settings.setMode(value as DepositMode)}>
          <option value="fixed">Fixed amount</option>
          <option value="percent">Percentage of service price</option>
        </NdjcSelectField>
        <NdjcTextField label={settings.mode === 'percent' ? 'Default percentage' : 'Default deposit amount'}
          value={settings.value} inputMode={settings.mode === 'percent' ? 'numeric' : 'decimal'}
          disabled={busy || readOnly} onChange={settings.setValue} />
        <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
          <NdjcTextField label="Full refund notice (hours)" type="number" min="0" max="168" value={settings.hours}
            disabled={busy || readOnly} onChange={settings.setHours} />
          <EditItemBodySmallText>How many hours before the appointment customers must cancel to receive a full deposit refund.</EditItemBodySmallText>
        </div>
        <EditItemBodySmallText>Services can use this default or a custom rule. Clear custom fixed amounts before changing currency.</EditItemBodySmallText>
        </>}
      </div>}
      {message && <p role="status">{message}</p>}
      {message && <NdjcPillButton disabled={busy} onClick={settings.reload}>Reload settings</NdjcPillButton>}
    </section>
  </EditItemSectionCard>
}
