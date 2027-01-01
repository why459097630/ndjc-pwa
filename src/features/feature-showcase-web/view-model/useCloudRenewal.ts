'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildCloudServiceStatusCard, formatCloudServiceDate } from '../cloudServiceStatus'
import type { CloudRenewalPeriod, CloudRenewalUiState } from '@/contracts/showcase-ui/cloudRenewal'
import type { CloudStoreServiceStatus } from '../showcaseCloudRepository'
import { requestCloudRenewal, cloudRenewalPolicyUrls, type CloudRenewalQuote } from '../cloudRenewalApi'
import { isPayPalApprovalUrl, estimateRenewalEnd, bestValueRenewalPeriod, renewalAvailability, renewalCheckoutState, renewalCheckoutMessage } from '../cloudRenewalDomain'
import { cloudRenewalPriceScope, readCloudRenewalPrices, writeCloudRenewalPrices, type CloudRenewalPrices } from '../storage/cloudRenewalPriceCache'

type PendingCheckout = { orderId: string; url?: string; renewId?: string }
type RenewalStatusResponse = { status: string; checkoutState?: string; approvalUrl?: string; renewId?: string | null }
const pendingKey = (storeId: string) => 'ndjc:cloud-renewal:' + storeId
function readPending(storeId: string): PendingCheckout | null {
  try {
    const value = JSON.parse(localStorage.getItem(pendingKey(storeId)) || 'null')
    return value && typeof value.orderId === 'string' && typeof value.url === 'string' && isPayPalApprovalUrl(value.url) ? value : null
  } catch { return null }
}
function savePending(storeId: string, value: PendingCheckout | null) {
  try {
    if (value) localStorage.setItem(pendingKey(storeId), JSON.stringify(value))
    else localStorage.removeItem(pendingKey(storeId))
  } catch {}
}
function dateLabel(value: string | null): string {
  return formatCloudServiceDate(value) || '—'
}
function priceLabel(cents: number, currency: string): string {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100) }
  catch { return (cents / 100).toFixed(2) + ' ' + currency }
}
function selectedPrice(prices: CloudRenewalPrices, id: CloudRenewalPeriod): string | null {
  const period = prices.periods.find(p => p.id === id)
  return period ? prices.currency + ':' + period.amountCents : null
}

export function useCloudRenewal(input: {
  storeId: string; merchantId: string | null; enabled: boolean
  cloudStatus: CloudStoreServiceStatus | null; refresh: () => void | Promise<void>
  refreshCloudStatus: () => Promise<CloudStoreServiceStatus | null>
}) {
  const { storeId, merchantId, enabled, cloudStatus, refreshCloudStatus } = input
  const scope = cloudRenewalPriceScope(storeId, merchantId)
  const cached = useMemo(() => readCloudRenewalPrices(scope), [scope])
  const [snapshot, setSnapshot] = useState<{ scope: string; prices: CloudRenewalPrices } | null>(null)
  const prices = snapshot?.scope === scope ? snapshot.prices : cached
  const [selected, setSelected] = useState<CloudRenewalPeriod>('180d')
  const [pending, setPending] = useState<PendingCheckout | null>(null)
  const [pendingScope, setPendingScope] = useState<string | null>(null)
  const [pendingState, setPendingState] = useState("verification_pending")
  const [serverBlock, setServerBlock] = useState<{ scope: string; orderId: string; checkoutState: string } | null>(null)
  const activeBlock = serverBlock?.scope === scope ? serverBlock : null
  const scopedPending = pendingScope === scope ? pending : null
  const blockRef = useRef<PendingCheckout | null>(activeBlock)
  blockRef.current = activeBlock
  const activePending = scopedPending || activeBlock
  const activeState = scopedPending ? pendingState : activeBlock?.checkoutState || "verification_pending"
  const [busy, setBusy] = useState(false)
  const [refreshingPrices, setRefreshingPrices] = useState(false)
  const [verifiedScope, setVerifiedScope] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const refreshRef = useRef(input.refresh)
  refreshRef.current = input.refresh
  const currentScope = useRef(scope)
  currentScope.current = scope
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  const latestQuoteStore = useRef<CloudRenewalQuote['store'] | null>(null)
  const latestQuoteBlock = useRef<CloudRenewalQuote['renewal'] | undefined>(undefined)
  const quoteSequence = useRef(0)
  const operation = useRef<object | null>(null)
  const deferredVisible = useRef(false)

  const refreshPrices = useCallback(async (): Promise<CloudRenewalPrices | null> => {
    if (!scope || !enabledRef.current) return null
    const sequence = ++quoteSequence.current
    const current = () => currentScope.current === scope && enabledRef.current && quoteSequence.current === sequence
    setRefreshingPrices(true); setError(null)
    try {
      const quote = await requestCloudRenewal<CloudRenewalQuote>(storeId, 'quote')
      if (!current()) return null
      if (quote.store?.store_id !== storeId) throw new Error('Invalid renewal quote.')
      const next = writeCloudRenewalPrices(scope, quote)
      if (!next) throw new Error('Invalid renewal prices.')
      latestQuoteStore.current = quote.store
      latestQuoteBlock.current = quote.renewal
      setServerBlock(quote.renewal?.blockingOrder ? { scope, ...quote.renewal.blockingOrder } : null)
      setSnapshot({ scope, prices: next }); setVerifiedScope(scope)
      return next
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : 'Unable to load renewal options.')
      return null
    } finally {
      if (current()) setRefreshingPrices(false)
    }
  }, [scope, storeId])

  const checkRef = useRef<(item: PendingCheckout | null) => Promise<void>>(async () => {})
  const check = useCallback(async (item: PendingCheckout | null) => {
    if (!item || !scope || operation.current || !enabledRef.current) return
    const op = {}; operation.current = op
    const current = () => operation.current === op && currentScope.current === scope && enabledRef.current
    setBusy(true); setError(null)
    try {
      const result = await requestCloudRenewal<RenewalStatusResponse>(storeId, 'status', { orderId: item.orderId })
      if (!current()) return
      const nextState = renewalCheckoutState(result)
      setPendingState(nextState)
      if (result.renewId === '30d' || result.renewId === '90d' || result.renewId === '180d') setSelected(result.renewId)
      if (nextState === 'checkout_created' && result.approvalUrl && isPayPalApprovalUrl(result.approvalUrl)) {
        const restored = { orderId: item.orderId, url: result.approvalUrl, renewId: result.renewId || undefined }
        savePending(storeId, restored); setPendingScope(scope); setPending(restored)
      }
      setServerBlock(block => block?.scope === scope && block.orderId === item.orderId ? { ...block, checkoutState: nextState } : block)
      setMessage(renewalCheckoutMessage(nextState))
      if (['processed', 'refunded', 'reversed', 'closed_unpaid'].includes(nextState)) {
        savePending(storeId, null); setPending(null); setServerBlock(null)
        await refreshRef.current()
        if (current()) await refreshCloudStatus()
        if (current()) await refreshPrices()
      }
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : 'Unable to check payment.')
    } finally {
      if (current()) {
        operation.current = null; setBusy(false)
        if (deferredVisible.current) {
          deferredVisible.current = false
          const next = readPending(storeId) || blockRef.current
          if (next) void checkRef.current(next)
        }
      }
    }
  }, [scope, storeId, refreshPrices, refreshCloudStatus])
  checkRef.current = check

  useEffect(() => {
    if (enabled) setSelected('180d')
  }, [enabled, scope])

  useEffect(() => {
    if (!enabled || !scope) return
    setError(null); setMessage(null); setBusy(false)
    const savedPrices = readCloudRenewalPrices(scope)
    if (savedPrices) setSnapshot({ scope, prices: savedPrices })
    const saved = readPending(storeId)
    setPendingScope(scope); setPending(saved); setPendingState("verification_pending"); setServerBlock(null)
    void refreshPrices()
    if (saved) void check(saved)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        if (operation.current) { deferredVisible.current = true; return }
        void refreshCloudStatus()
        const current = readPending(storeId) || blockRef.current
        if (current) void check(current)
        else void refreshPrices()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      ++quoteSequence.current
      operation.current = null
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [enabled, scope, storeId, check, refreshPrices, refreshCloudStatus])

  useEffect(() => {
    if (!enabled) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshCloudStatus()
    }, 60000)
    return () => window.clearInterval(timer)
  }, [enabled, refreshCloudStatus])

  const blockOrderId = activeBlock?.orderId
  useEffect(() => {
    if (enabled && blockOrderId && !scopedPending) void check({ orderId: blockOrderId })
  }, [enabled, blockOrderId, scopedPending, check])

  const [pollTick, setPollTick] = useState(0)
  const pollCount = useRef<{ key: string; count: number }>({ key: '', count: 0 })
  const [pollExhausted, setPollExhausted] = useState(false)
  const activeOrderId = activePending?.orderId
  useEffect(() => {
    const key = scope + ':' + (activeOrderId || '')
    if (pollCount.current.key !== key) {
      pollCount.current = { key, count: 0 }
      setPollExhausted(false)
    }
    if (!enabled || !activeOrderId || !['processing', 'verification_pending', 'refund_pending'].includes(activeState)) return
    const delays = [3000, 6000, 12000, 24000, 30000]
    if (pollCount.current.count >= delays.length) { setPollExhausted(true); return }
    const timer = window.setTimeout(() => {
      if (document.visibilityState !== 'visible' || operation.current) {
        setPollTick(n => n + 1)
        return
      }
      pollCount.current.count++
      void check({ orderId: activeOrderId }).finally(() => {
        if (pollCount.current.count >= delays.length) setPollExhausted(true)
        else setPollTick(n => n + 1)
      })
    }, delays[pollCount.current.count])
    return () => window.clearTimeout(timer)
  }, [enabled, scope, activeOrderId, activeState, check, pollTick])

  const checkout = useCallback(async () => {
    if (!scope || operation.current || activePending || !prices || verifiedScope !== scope || !enabledRef.current) return
    const op = {}; operation.current = op
    const current = () => operation.current === op && currentScope.current === scope && enabledRef.current
    const popup = window.open('about:blank', '_blank')
    if (popup) popup.opener = null
    setBusy(true); setError(null); setMessage(null)
    try {
      const next = await refreshPrices()
      if (!current()) { popup?.close(); return }
      if (!next) { popup?.close(); return }
      if (latestQuoteBlock.current?.blockingOrder) {
        popup?.close(); return
      }
      const freshStore = latestQuoteStore.current
      if (!freshStore || freshStore.store_id !== storeId || !['scheduled', 'payment'].includes(renewalAvailability(freshStore.service_status, freshStore.service_end_at, freshStore.delete_at, Date.now()))) {
        popup?.close(); setError('This cloud store can no longer be renewed.'); return
      }
      if (selectedPrice(next, selected) !== selectedPrice(prices, selected)) {
        popup?.close()
        setMessage('Prices changed. Review the updated price before continuing.')
        return
      }
      const result = await requestCloudRenewal<PendingCheckout>(storeId, 'checkout', { renewId: selected,
        expectedAmount: String(next.periods.find(p => p.id === selected)!.amountCents), expectedCurrency: next.currency })
      if (!result.orderId || !result.url || !isPayPalApprovalUrl(result.url)) throw new Error('Invalid payment link.')
      savePending(storeId, { ...result, renewId: selected })
      if (!current()) { popup?.close(); return }
      setPendingScope(scope); setPending({ ...result, renewId: selected }); setPendingState("checkout_created")
      setMessage('Complete payment in PayPal, then return to this app.')
      if (popup) popup.location.href = result.url
    } catch (e) {
      popup?.close()
      if (current()) setError(e instanceof Error ? e.message : 'Unable to start payment.')
    } finally {
      if (current()) {
        operation.current = null; setBusy(false)
        if (deferredVisible.current) {
          deferredVisible.current = false
          const saved = readPending(storeId)
          if (saved) void check(saved)
        }
      }
    }
  }, [scope, storeId, activePending, prices, verifiedScope, selected, refreshPrices, check])

  const cancel = useCallback(async () => {
    if (!scope || !activePending || activeState !== 'checkout_created' || operation.current || !enabledRef.current) return
    const op = {}; operation.current = op
    const current = () => operation.current === op && currentScope.current === scope && enabledRef.current
    setBusy(true); setError(null); setMessage(null)
    try {
      const result = await requestCloudRenewal<RenewalStatusResponse>(storeId, 'cancel', { orderId: activePending.orderId })
      if (!current()) return
      if (renewalCheckoutState(result) !== 'closed_unpaid') throw new Error('Cancellation could not be confirmed. Refresh payment status.')
      savePending(storeId, null); setPending(null); setServerBlock(null)
      setPendingState('verification_pending'); setMessage('Checkout canceled.')
      await refreshCloudStatus().catch(() => null)
      if (current()) await refreshPrices()
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : 'Unable to cancel checkout.')
    } finally {
      if (current()) {
        operation.current = null; setBusy(false)
        if (deferredVisible.current) {
          deferredVisible.current = false
          const next = readPending(storeId) || blockRef.current
          if (next) void check(next)
        }
      }
    }
  }, [scope, storeId, activePending, activeState, refreshCloudStatus, refreshPrices, check])

  const adminStatus = cloudStatus?.storeId === storeId ? cloudStatus : null
  const status = adminStatus
  const period = prices?.periods.find(p => p.id === selected)
  const now = Date.now()
  const availability = renewalAvailability(status?.serviceStatus, status?.serviceEndAt, status?.deleteAt, now)
  const renewable = availability === 'scheduled' || availability === 'payment'
  const bestValue = bestValueRenewalPeriod(prices?.periods || [])
  const cloudStatusCard = status ? buildCloudServiceStatusCard({
    storeId, serviceStatus: status.serviceStatus, serviceEndAt: status.serviceEndAt, deleteAt: status.deleteAt,
    canWrite: adminStatus?.serviceStatus === status.serviceStatus ? adminStatus.isWriteAllowed : undefined
  }, now) : null
  const paymentAction: CloudRenewalUiState['paymentAction'] = activePending
    ? activeState === 'checkout_created' && scopedPending?.url ? 'resume'
      : activeState === 'renewal_failed' ? 'failed'
      : pollExhausted || activeState === 'checkout_created' || error ? 'retry' : 'processing'
    : error ? 'retry' : 'checkout'
  const state: CloudRenewalUiState = {
    storeId, policyUrls: cloudRenewalPolicyUrls(), selected, busy, paymentAction,
    refreshingPrices, hasPrices: Boolean(prices), message: message || (activeBlock ? renewalCheckoutMessage(activeBlock.checkoutState) : null), error, hasPending: Boolean(activePending),
    availability, renewalStartLabel: availability === 'scheduled' ? dateLabel(status?.serviceEndAt || null) : 'Upon payment confirmation',
    canCancel: Boolean(activePending && activeState === 'checkout_created' && !busy),
    canCheckout: Boolean(renewable && period && verifiedScope === scope && scope && !busy && !activePending),
    cloudStatusCard,
    renewalBasisText: availability === 'payment' ? 'The final expiry is confirmed after payment.' : '',
    selectedPriceLabel: period ? priceLabel(period.amountCents, prices!.currency) : null,
    estimatedEndLabel: period && status && renewable ? dateLabel(estimateRenewalEnd(status.serviceEndAt, period.days, now)) : '—',
    options: (prices?.periods || []).map(p => ({
      id: p.id, label: p.days + ' days', priceLabel: priceLabel(p.amountCents, prices!.currency),
      dailyPriceLabel: priceLabel(Math.round(p.amountCents / p.days), prices!.currency) + ' / day',
      isBestValue: p.id === bestValue,
      description: p.id === bestValue ? 'Best value' : p.id === '30d' ? 'Short extension' :
        p.id === '90d' ? 'Fewer renewals' : 'Longer extension'
    }))
  }
  const refresh = useCallback(async () => {
    if (!enabledRef.current || operation.current) return
    pollCount.current = { key: '', count: 0 }
    setPollExhausted(false)
    setPollTick(n => n + 1)
    await refreshCloudStatus()
    const saved = readPending(storeId)
    if (saved) await check(saved)
    else if (activeBlock) await check(activeBlock)
    else await refreshPrices()
  }, [storeId, activeBlock, check, refreshCloudStatus, refreshPrices])

  return {
    state, refresh, cancel: () => void cancel(), retry: () => { void refresh() }, select: setSelected, checkout: () => void checkout(),
    resume: () => { if (scopedPending?.url && pendingState === 'checkout_created' && isPayPalApprovalUrl(scopedPending.url)) window.open(scopedPending.url, '_blank', 'noopener,noreferrer') }
  }
}
