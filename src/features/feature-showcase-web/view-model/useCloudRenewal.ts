'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CloudRenewalPeriod, CloudRenewalUiState } from '@/contracts/showcase-ui/cloudRenewal'
import { requestCloudRenewal, cloudRenewalPolicyUrls, type CloudRenewalQuote } from '../cloudRenewalApi'
import { isPayPalApprovalUrl, estimateRenewalEnd, renewalTimeState, bestValueRenewalPeriod } from '../cloudRenewalDomain'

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
  if (!value || !Number.isFinite(Date.parse(value))) return '—'
  return new Date(value).toLocaleString()
}
function priceLabel(cents: number, currency: string): string {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100) }
  catch { return (cents / 100).toFixed(2) + ' ' + currency }
}

export function useCloudRenewal(input: {
  storeId: string; enabled: boolean; refresh: () => void | Promise<void>
}) {
  const { storeId, enabled } = input
  const refreshRef = useRef(input.refresh)
  refreshRef.current = input.refresh
  const currentStore = useRef(storeId)
  currentStore.current = storeId
  const [quote, setQuote] = useState<CloudRenewalQuote | null>(null)
  const [selected, setSelected] = useState<CloudRenewalPeriod>('180d')
  const [pending, setPending] = useState<PendingCheckout | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const operation = useRef(false)
  const [attempt, setAttempt] = useState(0)

  const check = useCallback(async (item: PendingCheckout | null) => {
    if (!item || operation.current) return
    operation.current = true
    setBusy(true); setError(null)
    try {
      const result = await requestCloudRenewal<{ status: string }>(storeId, 'status', { orderId: item.orderId })
      if (currentStore.current !== storeId) return
      if (result.status === 'processed') {
        savePending(storeId, null); setPending(null)
        setMessage('Cloud renewal completed.')
        await refreshRef.current()
        const next = await requestCloudRenewal<CloudRenewalQuote>(storeId, 'quote')
        if (currentStore.current === storeId) setQuote(next)
      } else if (['failed', 'manual_review_required', 'refunded', 'refund_pending', 'canceled'].includes(result.status)) {
        setMessage('Payment needs attention. Check PayPal or contact support before paying again.')
      } else if (result.status === 'checkout_created') {
        setMessage('Payment has not been confirmed. Resume checkout or check again.')
      } else {
        setMessage('Payment is processing. Check again shortly.')
      }
    } catch (e) {
      if (currentStore.current === storeId) setError(e instanceof Error ? e.message : 'Unable to check payment.')
    } finally {
      operation.current = false
      if (currentStore.current === storeId) setBusy(false)
    }
  }, [storeId])

  useEffect(() => {
    if (!enabled || !storeId) return
    let active = true
    setQuote(null); setError(null); setMessage(null); setSelected('180d')
    const saved = readPending(storeId)
    setPending(saved); setBusy(true)
    void requestCloudRenewal<CloudRenewalQuote>(storeId, 'quote').then(value => {
      if (active) setQuote(value)
    }).catch(e => {
      if (active) setError(e instanceof Error ? e.message : 'Unable to load renewal options.')
    }).finally(() => {
      if (!active) return
      setBusy(false)
      if (saved) void check(saved)
    })
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        const current = readPending(storeId)
        if (current) void check(current)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [enabled, storeId, check, attempt])

  const checkout = useCallback(async () => {
    if (operation.current || pending || !quote) return
    operation.current = true
    const popup = window.open('about:blank', '_blank')
    if (popup) popup.opener = null
    setBusy(true); setError(null); setMessage(null)
    try {
      const result = await requestCloudRenewal<PendingCheckout>(storeId, 'checkout', { renewId: selected })
      if (!result.orderId || !isPayPalApprovalUrl(result.url)) throw new Error('Invalid payment link.')
      savePending(storeId, result)
      if (currentStore.current !== storeId) { popup?.close(); return }
      setPending(result)
      setMessage('Complete payment in PayPal, then return to this app.')
      if (popup) popup.location.href = result.url
    } catch (e) {
      popup?.close()
      if (currentStore.current === storeId) setError(e instanceof Error ? e.message : 'Unable to start payment.')
    } finally {
      operation.current = false
      if (currentStore.current === storeId) setBusy(false)
    }
  }, [storeId, selected, pending, quote])

  const period = quote?.periods.find(p => p.id === selected)
  const now = Date.now()
  const timeState = renewalTimeState(quote?.store.service_end_at || null, now)
  const bestValue = bestValueRenewalPeriod(quote?.periods || [])
  const status = quote?.store.service_status
  const statusLabels: Record<string, string> = { active: 'Cloud Active', read_only: 'Read only', deleted: 'Deleted' }
  const state: CloudRenewalUiState = {
    storeId, policyUrls: cloudRenewalPolicyUrls(), selected, busy, message, error, hasPending: Boolean(pending),
    canCheckout: Boolean(quote && period && !busy && !pending),
    remainingLabel: timeState.daysLeft === null ? null : timeState.daysLeft === 0 ? 'Expired' :
      timeState.daysLeft + (timeState.daysLeft === 1 ? ' day left' : ' days left'),
    renewalBasisText: timeState.startsFromNow ? 'Renewal starts from the current time.' :
      'Your cloud service will be extended from the current expiry date.',
    selectedPriceLabel: period ? priceLabel(period.amountCents, quote!.currency) : null,
    statusLabel: status ? statusLabels[status] || status : '—',
    currentEndLabel: dateLabel(quote?.store.service_end_at || null),
    deleteAtLabel: dateLabel(quote?.store.delete_at || null),
    estimatedEndLabel: period ? dateLabel(estimateRenewalEnd(quote?.store.service_end_at || null, period.days, now)) : '—',
    options: (quote?.periods || []).map(p => ({
      id: p.id, label: p.days + ' days', priceLabel: priceLabel(p.amountCents, quote!.currency),
      dailyPriceLabel: p.days > 0 ? priceLabel(Math.round(p.amountCents / p.days), quote!.currency) + ' / day' : '',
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
      if (!pending || !window.confirm('Check PayPal before clearing this checkout. A payment may still be processing. Clear the saved link?')) return
      savePending(storeId, null); setPending(null); setMessage(null); setError(null)
    }
  }
}
