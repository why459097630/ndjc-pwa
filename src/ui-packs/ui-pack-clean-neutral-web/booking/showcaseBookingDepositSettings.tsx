'use client'

import React from 'react'
import { formatDepositAmount, parseDepositAmount, type BookingPaymentAction, type BookingPaymentCurrency,
  type BookingPaymentStatus } from '@/contracts/showcase-ui/bookingPayments'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcToggleRow, NdjcPillButton,
  EditItemSectionCard, EditItemSectionTitle } from '../showcaseCommonComponents'

const currencies: BookingPaymentCurrency[] = ['usd','eur','gbp','jpy','cad','aud']
export function BookingDepositSettings({ action, readOnly = false }: { action: BookingPaymentAction; readOnly?: boolean }) {
  const [status, setStatus] = React.useState<BookingPaymentStatus | null>(null)
  const [enabled, setEnabled] = React.useState(false)
  const [currency, setCurrency] = React.useState<BookingPaymentCurrency>('usd')
  const [hours, setHours] = React.useState('24')
  const [amounts, setAmounts] = React.useState<Record<string,string>>({})
  const [busy, setBusy] = React.useState(false)
  const [revision, setRevision] = React.useState(0)
  const [message, setMessage] = React.useState('')
  React.useEffect(() => {
    let active = true
    void action('status').then(value => {
      if (!active) return
      const s = value as BookingPaymentStatus
      setStatus(s); setEnabled(s.settings?.enabled ?? false); setCurrency(s.settings?.currency ?? 'usd')
      setHours(String(s.settings?.cancel_notice_hours ?? 24))
      setAmounts(Object.fromEntries((s.services || []).map(x => [x.dish_id, formatDepositAmount(x.amount_minor, s.settings?.currency || 'usd')])))
    }, () => { if (active) setMessage('Unable to load deposit settings.') })
    return () => { active = false }
  }, [action, revision])
  const ready = status?.configured && !status.needsReconnect && status.chargesEnabled && status.payoutsEnabled && status.detailsSubmitted
  async function save() {
    if (readOnly) return
    const notice = Number(hours)
    const services = Object.entries(amounts).filter(([, v]) => v.trim()).map(([dish_id, v]) =>
      ({ dish_id, amount_minor: parseDepositAmount(v, currency) }))
    if (!/^\d+$/.test(hours) || notice > 168 || services.some(s => s.amount_minor === null) || (enabled && !services.length)) {
      setMessage('Enter valid amounts and a cancellation notice from 0 to 168 hours.'); return
    }
    setBusy(true); setMessage('')
    try {
      await action('save_settings', { enabled, currency, cancelNoticeHours: notice, services, expectedVersion: status?.settingsVersion ?? null })
      const refreshed = await action('status') as BookingPaymentStatus
      setStatus(refreshed)
      setMessage('Deposit settings saved.')
    } catch { setMessage('Unable to save deposit settings. Refresh and review changes before retrying.') }
    finally { setBusy(false) }
  }
  return <EditItemSectionCard>
    <section style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
      <EditItemSectionTitle title="Booking deposits" subtitle="Set a fixed deposit for each service." />
      {!status && !message && <p role="status">Loading…</p>}
      {status && !ready && <p>Connect a verified Stripe account in Payment settings to enable deposits.</p>}
      {status?.tooManyDishes && <p role="alert">This store has more than 500 services. Deposit settings cannot be saved here.</p>}
      {status && <><NdjcToggleRow label="Require deposits" checked={enabled} enabled={!busy && !readOnly && Boolean(ready || enabled)}
        onCheckedChange={setEnabled} />
        <label>Currency
          <select value={currency} disabled={busy || readOnly} onChange={e => setCurrency(e.target.value as BookingPaymentCurrency)}
            style={{ display: 'block', padding: 8, width: '100%' }}>
            {currencies.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
          </select>
        </label>
        <label>Full refund notice (hours)
          <input type="number" min="0" max="168" value={hours} disabled={busy || readOnly} onChange={e => setHours(e.target.value)}
            style={{ display: 'block', padding: 8, width: '100%' }} />
        </label>
        <EditItemSectionTitle title="Service deposits" subtitle="Leave empty for services that do not require a deposit." />
        {(status.dishes || []).map(d => <label key={d.id} style={{ display: 'grid', gridTemplateColumns: '1fr 110px', alignItems: 'center', gap: 8 }}>
          <span>{d.name}</span><input aria-label={d.name + ' deposit'} inputMode="decimal" placeholder="0" disabled={busy || readOnly}
            value={amounts[d.id] || ''} onChange={e => setAmounts(current => ({ ...current, [d.id]: e.target.value }))}
            style={{ minWidth: 0, padding: 8, borderRadius: APK_EDIT_ITEM_UI.fieldRadius }} />
        </label>)}
        <NdjcPillButton disabled={busy || readOnly || !status.configured || status.tooManyDishes} onClick={() => void save()}>{busy ? 'Saving…' : 'Save deposit settings'}</NdjcPillButton>
      </>}
      {message && <NdjcPillButton disabled={busy} onClick={() => { setMessage(''); setRevision(n => n + 1) }}>Reload settings</NdjcPillButton>}
      {message && <p role="status" style={{ color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong }}>{message}</p>}
    </section>
  </EditItemSectionCard>
}
