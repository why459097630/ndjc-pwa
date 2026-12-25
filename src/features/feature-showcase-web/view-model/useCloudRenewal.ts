'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildCloudServiceStatusCard, formatCloudServiceDate } from '../cloudServiceStatus'
import type { CloudRenewalPeriod, CloudRenewalUiState } from '@/contracts/showcase-ui/cloudRenewal'
import type { CloudStoreServiceStatus } from '../showcaseCloudRepository'
import { requestCloudRenewal, cloudRenewalPolicyUrls, type CloudRenewalQuote } from '../cloudRenewalApi'
import { isPayPalApprovalUrl, estimateRenewalEnd, bestValueRenewalPeriod, renewalAvailability } from '../cloudRenewalDomain'
import { cloudRenewalPriceScope, readCloudRenewalPrices, writeCloudRenewalPrices, type CloudRenewalPrices } from '../storage/cloudRenewalPriceCache'

type PendingCheckout = { orderId: string; url: string }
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
      const result = await requestCloudRenewal<{ status: string }>(storeId, 'status', { orderId: item.orderId })
      if (!current()) return
      if (result.status === 'processed') {
        savePending(storeId, null); setPending(null)
        setMessage('Cloud renewal completed.')
        await refreshRef.current()
        if (current()) await refreshPrices()
      } else if (result.status === 'refunded') {
        savePending(storeId, null); setPending(null)
        setMessage('Payment was refunded. Cloud renewal was not completed for this order.')
        await refreshRef.current()
      } else if (result.status === 'verification_pending') {
        setMessage('Payment was received. Verify the cloud renewal again before paying.')
      } else if (result.status === 'refund_pending') {
        setMessage('Refund is being verified. Check again later or contact support.')
      } else if (['failed', 'manual_review_required'].includes(result.status)) {
        setMessage('Payment was received but renewal needs review. Check again or contact support before paying again.')
      } else if (result.status === 'canceled') {
        setMessage('Checkout was canceled. Verify the PayPal payment before clearing this link.')
      } else if (result.status === 'checkout_created') {
        setMessage('Payment has not been confirmed. Resume checkout or check again.')
      } else {
        setMessage('Payment is processing. Check again shortly.')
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
    setPending(saved)
    void refreshPrices()
    if (saved) void check(saved)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        const current = readPending(storeId)
        if (current) void check(current)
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
    if (!scope || operation.current || pending || !prices || verifiedScope !== scope || !enabledRef.current) return
    const op = {}; operation.current = op
    const current = () => operation.current === op && currentScope.current === scope && enabledRef.current
    const popup = window.open('about:blank', '_blank')
    if (popup) popup.opener = null
    setBusy(true); setError(null); setMessage(null)
    try {
      const next = await refreshPrices()
      if (!current()) { popup?.close(); return }
      if (!next) { popup?.close(); return }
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
      if (!result.orderId || !isPayPalApprovalUrl(result.url)) throw new Error('Invalid payment link.')
      savePending(storeId, result)
      if (!current()) { popup?.close(); return }
      setPending(result)
      setMessage('Complete payment in PayPal, then return to this app.')
      if (popup) popup.location.href = result.url
    } catch (e) {
      popup?.close()
      if (current()) setError(e instanceof Error ? e.message : 'Unable to start payment.')
    } finally {
      if (current()) { operation.current = null; setBusy(false) }
    }
  }, [scope, storeId, pending, prices, verifiedScope, selected, refreshPrices])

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
    refreshingPrices, hasPrices: Boolean(prices), message, error, hasPending: Boolean(pending),
    availability, renewalStartLabel: availability === 'scheduled' ? dateLabel(status?.serviceEndAt || null) : 'Upon payment confirmation',
    canCheckout: Boolean(renewable && period && verifiedScope === scope && scope && !busy && !refreshingPrices && !pending),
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
    check: () => void check(pending),
    resume: () => { if (pending && isPayPalApprovalUrl(pending.url)) window.open(pending.url, '_blank', 'noopener,noreferrer') },
    discard: () => {
      if (!pending || !scope || operation.current || !enabledRef.current) return
      const op = {}; operation.current = op
      const current = () => operation.current === op && currentScope.current === scope && enabledRef.current
      setBusy(true); setError(null)
      void (async () => {
        try {
          const result = await requestCloudRenewal<{ status: string }>(storeId, 'status', { orderId: pending.orderId })
          if (!current()) return
          if (!['checkout_created', 'canceled'].includes(result.status)) {
            setMessage('Payment was received or is being checked. Keep this order and contact support if needed.')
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
