'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatDepositAmount, parseDepositAmount, type BookingPaymentAction, type BookingPaymentCurrency,
  type BookingPaymentStatus, type DepositItem, type DepositSettingsController } from '@/contracts/showcase-ui/bookingPayments'
import { depositStatusScope, readDepositStatus, removeDepositStatus, writeDepositStatus } from '../storage/showcaseDepositStatusCache'

type Draft = { scope: string | null; screen: string; enabled: boolean; currency: BookingPaymentCurrency; hours: string }

export function useShowcaseDepositConfiguration(action: BookingPaymentAction, screen: string,
  storeId: string, merchantId: string | null): DepositSettingsController {
  const scope = depositStatusScope(storeId, merchantId)
  const active = Boolean(scope) && ['Edit', 'AdminBookingSettings', 'AdminPaymentSettings'].includes(screen)
  const showItems = screen === 'AdminPaymentSettings'
  const cached = useMemo(() => readDepositStatus(scope), [scope])
  const [snapshot, setSnapshot] = useState<{ scope: string; value: BookingPaymentStatus } | null>(null)
  const status = snapshot?.scope === scope ? snapshot.value : cached
  const [draft, setDraft] = useState<Draft | null>(null)
  const currentDraft = draft?.scope === scope && draft.screen === screen ? draft : null
  const enabled = currentDraft?.enabled ?? status?.settings?.enabled ?? false
  const currency = currentDraft?.currency ?? status?.settings?.currency ?? 'usd'
  const hours = currentDraft?.hours ?? String(status?.settings?.cancel_notice_hours ?? 24)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [items, setItems] = useState<DepositItem[]>([])
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [revision, setRevision] = useState(0)
  const [verified, setVerified] = useState<{ scope: string; screen: string; revision: number } | null>(null)
  const scopeRef = useRef(scope)
  const previousScope = useRef(scope)
  const requestSequence = useRef(0)
  const lastVerification = useRef<{ scope: string; at: number } | null>(null)
  scopeRef.current = scope
  const ready = Boolean(status?.configured && status.connected && !status.needsReconnect &&
    status.chargesEnabled && status.payoutsEnabled && status.detailsSubmitted)
  const canEnable = ready && verified?.scope === scope && verified.screen === screen && verified.revision === revision

  useEffect(() => {
    setDraft(null)
  }, [screen])

  useEffect(() => {
    if (previousScope.current !== scope) {
      removeDepositStatus(previousScope.current)
      previousScope.current = scope
      setSnapshot(null); setDraft(null); setItems([]); setAmounts({}); setPage(0); setSearch('')
      setBusy(false); setMessage(''); setVerified(null)
      lastVerification.current = null
      requestSequence.current++
    }
  }, [scope])

  const applyStatus = useCallback((value: BookingPaymentStatus) => {
    if (!scope || scopeRef.current !== scope) return
    writeDepositStatus(scope, value)
    setSnapshot({ scope, value })
  }, [scope])

  const reload = useCallback(() => {
    lastVerification.current = null
    setMessage(''); setDraft(null); setAmounts({}); setItems([]); setPage(0); setRevision(n => n + 1)
  }, [])

  useEffect(() => {
    setVerified(null)
    if (!active || !scope) return
    let current = true
    const request = ++requestSequence.current
    setMessage('')
    void action('deposit_snapshot').then(async value => {
      if (!current || request !== requestSequence.current || scopeRef.current !== scope) return
      const stored = value as BookingPaymentStatus
      applyStatus(stored)
      if (stored.configured && stored.connected &&
        !(lastVerification.current?.scope === scope && Date.now() - lastVerification.current.at < 60000)) {
        const live = await action('deposit_status') as BookingPaymentStatus
        if (!current || request !== requestSequence.current || scopeRef.current !== scope) return
        applyStatus(live)
        lastVerification.current = { scope, at: Date.now() }
      }
      setVerified({ scope, screen, revision })
    }).catch(() => {
      if (current && request === requestSequence.current) setMessage('Unable to sync deposit settings. Please retry.')
    })
    return () => { current = false }
  }, [action, active, scope, screen, revision, applyStatus])

  useEffect(() => {
    if (!showItems || !status) return
    let current = true
    const timer = setTimeout(() => {
      void action('deposit_items', { search: search.trim(), offset: page * 50 }).then(value => {
        if (!current || scopeRef.current !== scope) return
        const rows = (value as { items: DepositItem[] }).items
        setItems(previous => page ? [...previous.filter(x => !rows.slice(0, 50).some(y => y.id === x.id)), ...rows.slice(0, 50)] : rows.slice(0, 50))
        setHasMore(rows.length > 50)
        setAmounts(previous => ({ ...Object.fromEntries(rows.slice(0, 50).map(x =>
          [x.id, x.amount_minor == null ? '' : formatDepositAmount(x.amount_minor, status.settings?.currency ?? 'usd')])), ...previous }))
      }).catch(() => { if (current) setMessage('Unable to load deposit services. Please retry.') })
    }, 200)
    return () => { current = false; clearTimeout(timer) }
  }, [action, showItems, Boolean(status), search, page, revision, scope])

  function updateDraft(patch: Partial<Pick<Draft, 'enabled' | 'currency' | 'hours'>>) {
    setDraft(previous => ({
      ...(previous?.scope === scope && previous.screen === screen ? previous :
        { scope, screen, enabled, currency, hours }), ...patch
    }))
  }

  async function refreshVersion() {
    const next = await action('deposit_snapshot') as BookingPaymentStatus
    applyStatus(next)
    return next
  }

  const globalsDirty = Boolean(currentDraft && (
    enabled !== (status?.settings?.enabled ?? false) ||
    currency !== (status?.settings?.currency ?? 'usd') ||
    hours !== String(status?.settings?.cancel_notice_hours ?? 24)
  ))

  function validateGlobals(): boolean {
    if (!globalsDirty) return true
    if (!status || busy || !scope) { setMessage('Deposit settings are unavailable. Please retry.'); return false }
    if (enabled && !canEnable) { setMessage('Verify the Stripe account before enabling deposits.'); return false }
    const notice = Number(hours)
    if (!/^\d+$/.test(hours) || notice > 168) { setMessage('Enter a refund notice from 0 to 168 hours.'); return false }
    return true
  }

  async function saveGlobals(options: { quiet?: boolean } = {}): Promise<boolean> {
    if (!validateGlobals()) return false
    if (!globalsDirty) return true
    if (!status || !scope) return false
    const notice = Number(hours)
    requestSequence.current++
    setBusy(true); setMessage('')
    try {
      await action('save_deposit_globals', { enabled, currency, cancelNoticeHours: notice, expectedVersion: status.settingsVersion ?? null })
      if (scopeRef.current !== scope) return false
      applyStatus({ ...status, settings: { enabled, currency, cancel_notice_hours: notice } })
      setDraft(null)
      try {
        await refreshVersion()
        if (!options.quiet) setMessage('Deposit settings saved.')
      } catch {
        setMessage('Deposit settings saved. Unable to refresh the latest version. Please retry.')
      }
      return true
    } catch {
      if (scopeRef.current === scope) setMessage('Unable to save. Check Stripe readiness, existing amounts and concurrent changes, then reload.')
      return false
    } finally {
      if (scopeRef.current === scope) setBusy(false)
    }
  }

  function saveAmount(id: string, clear = false) {
    if (!status || busy || !scope) return
    const amount = clear ? null : parseDepositAmount(amounts[id] ?? '', status.settings?.currency ?? 'usd')
    if (!clear && amount === null) { setMessage('Enter a valid positive deposit amount.'); return }
    requestSequence.current++
    setBusy(true); setMessage('')
    void action('save_deposit_amount', { dishId: id, amountMinor: amount, expectedVersion: status.settingsVersion ?? null })
      .then(async () => {
        if (scopeRef.current !== scope) return
        setAmounts(previous => ({ ...previous, [id]: clear ? '' : formatDepositAmount(amount!, status.settings?.currency ?? 'usd') }))
        setItems(previous => previous.map(x => x.id === id ? { ...x, amount_minor: amount } : x))
        try { await refreshVersion(); setMessage(clear ? 'Deposit amount cleared.' : 'Deposit amount saved.') }
        catch { setMessage('Amount saved. Unable to refresh the latest version. Please retry.') }
      })
      .catch(() => { if (scopeRef.current === scope) setMessage('Unable to save the amount. Reload and review your changes.') })
      .finally(() => { if (scopeRef.current === scope) setBusy(false) })
  }
  return { status, ready, canEnable, busy, message, enabled, currency, hours,
    setEnabled: value => updateDraft({ enabled: value }), setCurrency: value => updateDraft({ currency: value }),
    setHours: value => updateDraft({ hours: value }), validateGlobals, saveGlobals, reload, items, search,
    setSearch: value => { setSearch(value); setPage(0) }, hasMore,
    loadMore: () => setPage(n => n + 1), amounts, setAmount: (id, value) => setAmounts(old => ({ ...old, [id]: value })), saveAmount }
}
