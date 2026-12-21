'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { formatDepositAmount, parseDepositAmount, type BookingPaymentAction, type BookingPaymentCurrency,
  type BookingPaymentStatus, type DepositItem, type DepositSettingsController } from '@/contracts/showcase-ui/bookingPayments'

export function useShowcaseDepositConfiguration(action: BookingPaymentAction, screen: string): DepositSettingsController {
  const active = ['Edit', 'AdminBookingSettings', 'AdminPaymentSettings'].includes(screen)
  const showItems = screen === 'AdminPaymentSettings'
  const [status, setStatus] = useState<BookingPaymentStatus | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [currency, setCurrency] = useState<BookingPaymentCurrency>('usd')
  const [hours, setHours] = useState('24')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [items, setItems] = useState<DepositItem[]>([])
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [revision, setRevision] = useState(0)
  const sequence = useRef(0)
  const reload = useCallback(() => { setMessage(''); setAmounts({}); setItems([]); setPage(0); setRevision(n => n + 1) }, [])
  const ready = Boolean(status?.configured && status.connected && !status.needsReconnect &&
    status.chargesEnabled && status.payoutsEnabled && status.detailsSubmitted)

  useEffect(() => {
    if (!active) { setStatus(null); return }
    let current = true
    setStatus(null)
    void action('deposit_status').then(value => {
      if (!current) return
      const next = value as BookingPaymentStatus
      setStatus(next); setEnabled(next.settings?.enabled ?? false)
      setCurrency(next.settings?.currency ?? 'usd'); setHours(String(next.settings?.cancel_notice_hours ?? 24))
    }).catch(() => { if (current) setMessage('Unable to load deposit settings. Please retry.') })
    return () => { current = false }
  }, [action, active, screen, revision])

  useEffect(() => {
    if (!showItems || !status) return
    let current = true
    const timer = setTimeout(() => {
      void action('deposit_items', { search: search.trim(), offset: page * 50 }).then(value => {
        if (!current) return
        const rows = (value as { items: DepositItem[] }).items
        setItems(previous => page ? [...previous.filter(x => !rows.slice(0, 50).some(y => y.id === x.id)), ...rows.slice(0, 50)] : rows.slice(0, 50))
        setHasMore(rows.length > 50)
        setAmounts(previous => ({ ...Object.fromEntries(rows.slice(0, 50).map(x =>
          [x.id, x.amount_minor == null ? '' : formatDepositAmount(x.amount_minor, status.settings?.currency ?? 'usd')])), ...previous }))
      }).catch(() => { if (current) setMessage('Unable to load deposit services. Please retry.') })
    }, 200)
    return () => { current = false; clearTimeout(timer) }
  }, [action, showItems, Boolean(status), search, page, revision])

  async function refreshVersion() {
    const next = await action('deposit_status') as BookingPaymentStatus
    setStatus(next)
    return next
  }
  function saveGlobals() {
    if (!status || busy) return
    const notice = Number(hours)
    if (!/^\d+$/.test(hours) || notice > 168) { setMessage('Enter a refund notice from 0 to 168 hours.'); return }
    setBusy(true); setMessage('')
    void action('save_deposit_globals', { enabled, currency, cancelNoticeHours: notice, expectedVersion: status.settingsVersion ?? null })
      .then(refreshVersion).then(() => setMessage('Deposit settings saved.'))
      .catch(() => setMessage('Unable to save. Check Stripe readiness, existing amounts and concurrent changes, then reload.'))
      .finally(() => setBusy(false))
  }
  function saveAmount(id: string, clear = false) {
    if (!status || busy) return
    const amount = clear ? null : parseDepositAmount(amounts[id] ?? '', status.settings?.currency ?? 'usd')
    if (!clear && amount === null) { setMessage('Enter a valid positive deposit amount.'); return }
    const request = ++sequence.current
    setBusy(true); setMessage('')
    void action('save_deposit_amount', { dishId: id, amountMinor: amount, expectedVersion: status.settingsVersion ?? null })
      .then(refreshVersion).then(() => {
        if (request !== sequence.current) return
        setAmounts(previous => ({ ...previous, [id]: clear ? '' : formatDepositAmount(amount!, status.settings?.currency ?? 'usd') }))
        setItems(previous => previous.map(x => x.id === id ? { ...x, amount_minor: amount } : x))
        setMessage(clear ? 'Deposit amount cleared.' : 'Deposit amount saved.')
      }).catch(() => setMessage('Unable to save the amount. Reload and review your changes.'))
      .finally(() => setBusy(false))
  }
  return { status, ready, busy, message, enabled, currency, hours, setEnabled, setCurrency, setHours,
    saveGlobals, reload, items, search, setSearch: value => { setSearch(value); setPage(0) }, hasMore,
    loadMore: () => setPage(n => n + 1), amounts, setAmount: (id, value) => setAmounts(old => ({ ...old, [id]: value })), saveAmount }
}
