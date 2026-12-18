'use client'

import { useEffect, useState, useCallback } from 'react'
import type { ShowcaseCloudRepository } from '../showcaseCloudRepository'
import type { BookingPaymentCurrency } from '@/contracts/showcase-ui/bookingPayments'

export type BookingDepositQuote = { required: false } | {
  required: true; amount_minor: number; currency: BookingPaymentCurrency; cancel_notice_hours: number; available: boolean
}

export function useShowcaseBookingDeposit(repository: ShowcaseCloudRepository, storeId: string, clientId: string,
  dishId: string | null, open: boolean) {
  const key = JSON.stringify([storeId, clientId, dishId])
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ key: string; revision: number; quote: BookingDepositQuote | null } | null>(null)
  const retry = useCallback(() => setRevision(n => n + 1), [])
  useEffect(() => {
    if (!open || !dishId || !clientId) return
    let active = true
    void repository.bookingPaymentAction(storeId, 'quote', { dishId }, clientId).then(value => {
      if (!active) return
      const q = value as BookingDepositQuote
      if (!q || typeof q.required !== 'boolean' || (q.required &&
          (!Number.isSafeInteger(q.amount_minor) || q.amount_minor <= 0 || !q.currency))) throw new Error('Invalid quote')
      setResult({ key, revision, quote: q })
    }).catch(() => { if (active) setResult({ key, revision, quote: null }) })
    return () => { active = false }
  }, [repository, storeId, clientId, dishId, open, key, revision])
  const current = open && result?.key === key && result.revision === revision ? result : null
  return { quote: current?.quote ?? null, failed: Boolean(current && !current.quote), retry }
}

export function redirectToBookingCheckout(value: unknown) {
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') throw new Error('Checkout unavailable')
  const url = new URL(value.url)
  if (url.protocol !== 'https:' || url.hostname !== 'checkout.stripe.com') throw new Error('Invalid checkout link')
  window.location.assign(url.toString())
}
