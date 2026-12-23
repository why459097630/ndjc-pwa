'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatDepositAmount, parseDepositAmount, type BookingPaymentAction, type BookingPaymentCurrency,
  type BookingPaymentStatus, type DepositSettingsController, type DepositMode, parseDepositRuleValue } from '@/contracts/showcase-ui/bookingPayments'
import { depositStatusScope, readDepositStatus, removeDepositStatus, writeDepositStatus } from '../storage/showcaseDepositStatusCache'

type Draft = { scope: string | null; screen: string; enabled: boolean; currency: BookingPaymentCurrency; hours: string; mode: DepositMode; value: string }

export function useShowcaseDepositConfiguration(action: BookingPaymentAction, screen: string,
  storeId: string, merchantId: string | null): DepositSettingsController {
  const scope = depositStatusScope(storeId, merchantId)
  const active = Boolean(scope) && ['Edit', 'AdminBookingSettings'].includes(screen)
  const cached = useMemo(() => readDepositStatus(scope), [scope])
  const [snapshot, setSnapshot] = useState<{ scope: string; value: BookingPaymentStatus } | null>(null)
  const status = snapshot?.scope === scope ? snapshot.value : cached
  const [draft, setDraft] = useState<Draft | null>(null)
  const currentDraft = draft?.scope === scope && draft.screen === screen ? draft : null
  const enabled = currentDraft?.enabled ?? status?.settings?.enabled ?? false
  const currency = currentDraft?.currency ?? status?.settings?.currency ?? 'usd'
  const hours = currentDraft?.hours ?? String(status?.settings?.cancel_notice_hours ?? 24)
  const mode = currentDraft?.mode ?? status?.settings?.default_mode ?? 'fixed'
  const value = currentDraft?.value ?? (status?.settings?.default_mode === 'percent'
    ? String(status.settings.default_value ?? 20)
    : formatDepositAmount(status?.settings?.default_value ?? (currency === 'jpy' ? 20 : 2000), currency))

  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [revision, setRevision] = useState(0)
  const [verified, setVerified] = useState<{ scope: string; screen: string; revision: number } | null>(null)
  const scopeRef = useRef(scope)
  const previousScope = useRef(scope)
  const requestSequence = useRef(0)
  const lastVerification = useRef<{ scope: string; at: number } | null>(null)
  const snapshotRequest = useRef<{ scope: string; promise: Promise<BookingPaymentStatus> } | null>(null)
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
      setSnapshot(null); setDraft(null)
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

  const loadSnapshot = useCallback((): Promise<BookingPaymentStatus> => {
    if (!scope) return Promise.reject(new Error('Merchant session required.'))
    if (snapshotRequest.current?.scope === scope) return snapshotRequest.current.promise
    const promise = action('deposit_snapshot') as Promise<BookingPaymentStatus>
    snapshotRequest.current = { scope, promise }
    const clear = () => {
      if (snapshotRequest.current?.promise === promise) snapshotRequest.current = null
    }
    void promise.then(clear, clear)
    return promise
  }, [action, scope])

  // Load the merchant's deposit settings alongside the existing booking data.
  // Do not block the app or verify Stripe until the settings are actually opened.
  useEffect(() => {
    if (!scope || readDepositStatus(scope)) return
    let current = true
    void loadSnapshot().then(value => {
      if (current && scopeRef.current === scope && !readDepositStatus(scope)) applyStatus(value)
    }).catch(() => {
      // Opening settings retries the request and shows the sync error if it fails.
    })
    return () => { current = false }
  }, [scope, loadSnapshot, applyStatus])

  const reload = useCallback(() => {
    lastVerification.current = null
    setMessage(''); setDraft(null); setRevision(n => n + 1)
  }, [])

  useEffect(() => {
    setVerified(null)
    if (!active || !scope) return
    let current = true
    const request = ++requestSequence.current
    setMessage('')
    const recentlyVerified = lastVerification.current?.scope === scope &&
      Date.now() - lastVerification.current.at < 60000
    const cachedStatus = readDepositStatus(scope)
    const refreshLive = Boolean(cachedStatus?.configured && cachedStatus.connected && !recentlyVerified)
    const loading = refreshLive ? action('deposit_status') : loadSnapshot()
    void loading.then(async value => {
      if (!current || request !== requestSequence.current || scopeRef.current !== scope) return
      const stored = value as BookingPaymentStatus
      applyStatus(stored)
      if (refreshLive) {
        lastVerification.current = { scope, at: Date.now() }
      } else if (stored.configured && stored.connected && !recentlyVerified) {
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
  }, [action, active, scope, screen, revision, applyStatus, loadSnapshot])

  function updateDraft(patch: Partial<Pick<Draft, 'enabled' | 'currency' | 'hours' | 'mode' | 'value'>>) {
    setDraft(previous => ({
      ...(previous?.scope === scope && previous.screen === screen ? previous :
        { scope, screen, enabled, currency, hours, mode, value }), ...patch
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
    hours !== String(status?.settings?.cancel_notice_hours ?? 24) ||
    mode !== (status?.settings?.default_mode ?? 'fixed') ||
    value !== (status?.settings?.default_mode === 'percent' ? String(status.settings.default_value ?? 20)
      : formatDepositAmount(status?.settings?.default_value ?? (status?.settings?.currency === 'jpy' ? 20 : 2000), status?.settings?.currency ?? 'usd'))
  ))

  function validateGlobals(): boolean {
    if (!globalsDirty) return true
    if (!status || busy || !scope) { setMessage('Deposit settings are unavailable. Please retry.'); return false }
    if (enabled && !canEnable) { setMessage('Verify the Stripe account before enabling deposits.'); return false }
    if (parseDepositRuleValue(value, mode, currency) === null) { setMessage('Enter a valid default deposit amount or percentage.'); return false }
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
      await action('save_deposit_rules', { enabled, currency, cancelNoticeHours: notice, mode, value: parseDepositRuleValue(value, mode, currency), expectedVersion: status.settingsVersion ?? null })
      if (scopeRef.current !== scope) return false
      applyStatus({ ...status, settings: { enabled, currency, cancel_notice_hours: notice, default_mode: mode, default_value: parseDepositRuleValue(value, mode, currency)! } })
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

  return { status, ready, canEnable, busy, message, enabled, currency, hours, mode, value,
    setMode: next => updateDraft({ mode: next, value: next === 'percent' ? '20' : formatDepositAmount(currency === 'jpy' ? 20 : 2000, currency) }),
    setValue: value => updateDraft({ value }),
    setEnabled: value => updateDraft({ enabled: value }), setCurrency: next => updateDraft({ currency: next, value: mode === 'fixed' && Number.isFinite(Number(value)) ? String(Number(value)) : value }),
    setHours: value => updateDraft({ hours: value }), validateGlobals, saveGlobals, reload }

}
