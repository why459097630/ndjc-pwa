'use client'

import React from 'react'
import type { BookingSettingsIssue } from '@/contracts/showcase-ui/booking'
import { BookingSettingsField } from './showcaseBookingSettingsField'
import type { BookingPaymentCurrency, DepositSettingsController, DepositMode } from '@/contracts/showcase-ui/bookingPayments'
import { NDJC_GLOBAL_UI_TOKENS, NdjcToggleRow, NdjcPillButton, NdjcTextField, NdjcSelectField,
  EditItemSectionCard, EditItemSectionTitle, EditItemBodySmallText } from '../showcaseCommonComponents'

const currencies: BookingPaymentCurrency[] = ['usd','eur','gbp','jpy','cad','aud']

export function BookingDepositSettings({ settings, readOnly = false, bookingEnabled, issue = null }: { settings: DepositSettingsController; readOnly?: boolean; bookingEnabled: boolean; issue?: BookingSettingsIssue | null }) {
  const { status, ready, busy, message } = settings
  const fieldsDisabled = busy || readOnly || !settings.canEnable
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
          enabled={!busy && !readOnly && (settings.enabled || (settings.canEnable && bookingEnabled))} onChange={settings.setEnabled} />
        <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
          {!ready ? <EditItemBodySmallText>{!status.connected
            ? 'Connect a verified PayPal account in Payment settings to enable deposits.'
            : !status.configured ? 'PayPal sandbox is currently unavailable. Check Payment settings before enabling deposits.'
              : 'Complete PayPal account verification in Payment settings to enable deposits.'}</EditItemBodySmallText>
            : <EditItemBodySmallText>{bookingEnabled ? 'Apply deposits to services marked in the item editor.' : 'Enable appointment booking first.'}</EditItemBodySmallText>}
        </div>
        {status.settings?.enabled && !settings.enabled && <EditItemBodySmallText>
          Invalid edits and currency changes are discarded when turning off deposits.
        </EditItemBodySmallText>}
        {(settings.enabled || !ready || Boolean(settings.validationIssue)) && <>
        <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
          <NdjcSelectField label="Currency" value={settings.currency} disabled={fieldsDisabled}
            onChange={value => settings.setCurrency(value as BookingPaymentCurrency)}>
            {currencies.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
          </NdjcSelectField>
        </div>
        <NdjcSelectField label="Default deposit method" value={settings.mode} disabled={fieldsDisabled}
          onChange={value => settings.setMode(value as DepositMode)}>
          <option value="fixed">Fixed amount</option>
          <option value="percent">Percentage of service price</option>
        </NdjcSelectField>
        <BookingSettingsField field="depositValue" issue={issue}>
        <NdjcTextField required isError={issue?.field === 'depositValue'} label={settings.mode === 'percent' ? 'Default percentage' : 'Default deposit amount'}
          value={settings.value} inputMode={settings.mode === 'percent' ? 'numeric' : 'decimal'}
          disabled={fieldsDisabled} onChange={settings.setValue} />
        </BookingSettingsField>
        <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
          <BookingSettingsField field="depositHours" issue={issue}>
          <NdjcTextField required isError={issue?.field === 'depositHours'} label="Full refund notice (hours)" type="number" min="0" max="168" value={settings.hours}
            disabled={fieldsDisabled} onChange={settings.setHours} />
          </BookingSettingsField>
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
