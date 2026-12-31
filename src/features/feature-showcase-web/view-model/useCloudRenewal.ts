'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildCloudServiceStatusCard, formatCloudServiceDate } from '../cloudServiceStatus'
import type { CloudRenewalPeriod, CloudRenewalUiState } from '@/contracts/showcase-ui/cloudRenewal'
import type { CloudStoreServiceStatus } from '../showcaseCloudRepository'
import { requestCloudRenewal, cloudRenewalPolicyUrls, type CloudRenewalQuote } from '../cloudRenewalApi'
import { isPayPalApprovalUrl, estimateRenewalEnd, bestValueRenewalPeriod, renewalAvailability, renewalCheckoutState, renewalCheckoutMessage } from '../cloudRenewalDomain'
import { cloudRenewalPriceScope, readCloudRenewalPrices, writeCloudRenewalPrices, type CloudRenewalPrices } from '../storage/cloudRenewalPriceCache'

type PendingCheckout = { orderId: string; url?: string }
type RenewalStatusResponse = { status: string; checkoutState?: string }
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
}) {
  const { storeId, merchantId, enabled, cloudStatus } = input
  const scope = cloudRenewalPriceScope(storeId, merchantId)
  const cached = useMemo(() => readCloudRenewalPrices(scope), [scope])
  const [snapshot, setSnapshot] = useState<{ scope: string; prices: CloudRenewalPrices } | null>(null)
  const prices = snapshot?.scope === scope ? snapshot.prices : cached
  const [selected, setSelected] = useState<CloudRenewalPeriod>('180d')
  const [pending, setPending] = useState<PendingCheckout | null>(null)
  const [pendingState, setPendingState] = useState("verification_pending")
  const [serverBlock, setServerBlock] = useState<{ scope: string; orderId: string; checkoutState: string } | null>(null)
  const activeBlock = serverBlock?.scope === scope ? serverBlock : null
  const activePending = pending || activeBlock
  const activeState = pending ? pendingState : activeBlock?.checkoutState || "verification_pending"
  const [busy, setBusy] = useState(false)
  const [refreshingPrices, setRefreshingPrices] = useState(false)
  const [verifiedScope, setVerifiedScope] = useState<string | null>(null)
  const [quotedStatus, setQuotedStatus] = useState<{ scope: string; store: CloudRenewalQuote['store'] } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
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

  const refreshPrices = useCallback(async (): Promise<CloudRenewalPrices | null> => {
    if (!scope || !enabledRef.current) return null
    const sequence = ++quoteSequence.current
    const current = () => currentScope.current === scope && enabledRef.current && quoteSequence.current === sequence
    setRefreshingPrices(true); setVerifiedScope(null); setError(null)
    try {
      const quote = await requestCloudRenewal<CloudRenewalQuote>(storeId, 'quote')
      if (!current()) return null
      if (quote.store?.store_id !== storeId) throw new Error('Invalid renewal quote.')
      const next = writeCloudRenewalPrices(scope, quote)
      if (!next) throw new Error('Invalid renewal prices.')
      latestQuoteStore.current = quote.store
      latestQuoteBlock.current = quote.renewal
      setServerBlock(quote.renewal?.blockingOrder ? { scope, ...quote.renewal.blockingOrder } : null)
      setQuotedStatus({ scope, store: quote.store })
      setSnapshot({ scope, prices: next }); setVerifiedScope(scope)
      return next
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : 'Unable to load renewal options.')
      return null
    } finally {
      if (current()) setRefreshingPrices(false)
    }
  }, [scope, storeId])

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
      setMessage(renewalCheckoutMessage(nextState))
      if (['processed', 'refunded', 'reversed', 'closed_unpaid'].includes(nextState)) {
        savePending(storeId, null); setPending(null); setServerBlock(null)
        await refreshRef.current()
        if (current()) await refreshPrices()
      }
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : 'Unable to check payment.')
    } finally {
      if (current()) { operation.current = null; setBusy(false) }
    }
  }, [scope, storeId, refreshPrices])

  useEffect(() => {
    if (enabled) setSelected('180d')
  }, [enabled, scope])

  useEffect(() => {
    if (!enabled || !scope) return
    setError(null); setMessage(null); setBusy(false)
    const savedPrices = readCloudRenewalPrices(scope)
    if (savedPrices) setSnapshot({ scope, prices: savedPrices })
    const saved = readPending(storeId)
    setPending(saved); setPendingState("verification_pending"); setServerBlock(null)
    void refreshPrices()
    if (saved) void check(saved)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        const current = readPending(storeId)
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
  }, [enabled, scope, storeId, check, refreshPrices, attempt])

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
      savePending(storeId, result)
      if (!current()) { popup?.close(); return }
      setPending(result); setPendingState("checkout_created")
      setMessage('Complete payment in PayPal, then return to this app.')
      if (popup) popup.location.href = result.url
    } catch (e) {
      popup?.close()
      if (current()) setError(e instanceof Error ? e.message : 'Unable to start payment.')
    } finally {
      if (current()) { operation.current = null; setBusy(false) }
    }
  }, [scope, storeId, activePending, prices, verifiedScope, selected, refreshPrices])

  const adminStatus = cloudStatus?.storeId === storeId ? cloudStatus : null
  const quoted = quotedStatus?.scope === scope && quotedStatus.store.store_id === storeId ? quotedStatus.store : null
  const status = quoted ? { storeId, serviceStatus: quoted.service_status, serviceEndAt: quoted.service_end_at, deleteAt: quoted.delete_at } : adminStatus
  const period = prices?.periods.find(p => p.id === selected)
  const now = Date.now()
  const availability = renewalAvailability(status?.serviceStatus, status?.serviceEndAt, status?.deleteAt, now)
  const renewable = availability === 'scheduled' || availability === 'payment'
  const bestValue = bestValueRenewalPeriod(prices?.periods || [])
  const cloudStatusCard = status ? buildCloudServiceStatusCard({
    storeId, serviceStatus: status.serviceStatus, serviceEndAt: status.serviceEndAt, deleteAt: status.deleteAt,
    canWrite: adminStatus?.serviceStatus === status.serviceStatus ? adminStatus.isWriteAllowed : undefined
  }, now) : null
  const state: CloudRenewalUiState = {
    storeId, policyUrls: cloudRenewalPolicyUrls(), selected, busy: busy || refreshingPrices,
    refreshingPrices, hasPrices: Boolean(prices), message: message || (activeBlock ? renewalCheckoutMessage(activeBlock.checkoutState) : null), error, hasPending: Boolean(activePending),
    canResume: Boolean(pending?.url && activeState === "checkout_created"), canDiscard: Boolean(pending && activeState === "checkout_created"),
    availability, renewalStartLabel: availability === 'scheduled' ? dateLabel(status?.serviceEndAt || null) : 'Upon payment confirmation',
    canCheckout: Boolean(renewable && period && verifiedScope === scope && scope && !busy && !refreshingPrices && !activePending),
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
  return {
    state, retry: () => setAttempt(n => n + 1), select: setSelected, checkout: () => void checkout(),
    check: () => void check(activePending),
    resume: () => { if (pending?.url && pendingState === "checkout_created" && isPayPalApprovalUrl(pending.url)) window.open(pending.url, '_blank', 'noopener,noreferrer') },
    discard: () => {
      if (!pending || !scope || operation.current || !enabledRef.current) return
      const op = {}; operation.current = op
      const current = () => operation.current === op && currentScope.current === scope && enabledRef.current
      setBusy(true); setError(null)
      void (async () => {
        try {
          const result = await requestCloudRenewal<{ status: string }>(storeId, 'status', { orderId: pending.orderId })
          if (!current()) return
          const nextState = renewalCheckoutState(result)
          setPendingState(nextState)
          if (nextState !== 'checkout_created' && nextState !== 'closed_unpaid') {
            setMessage(renewalCheckoutMessage(nextState))
            return
          }
          if (!window.confirm('Check PayPal before clearing this checkout. A payment may still be processing. Clear the saved link?')) return
          savePending(storeId, null); setPending(null); setMessage(null); setError(null)
        } catch (e) {
          if (current()) setError(e instanceof Error ? e.message : 'Unable to verify payment before clearing.')
        } finally {
          if (current()) { operation.current = null; setBusy(false) }
        }
      })()
    }
  }
}
