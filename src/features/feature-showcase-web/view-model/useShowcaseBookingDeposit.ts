'use client'

import { useEffect, useState, useCallback } from 'react'
import type { ShowcaseCloudRepository } from '../showcaseCloudRepository'
import type { BookingDepositQuote } from '@/contracts/showcase-ui/bookingPayments'
export type { BookingDepositQuote } from '@/contracts/showcase-ui/bookingPayments'

export function parseBookingDepositQuote(value: unknown): BookingDepositQuote {
  if (!value || typeof value !== 'object') throw new Error('Invalid quote')
  const q = value as Record<string, unknown>
  if (q.required === false) return { required: false }
  if (q.required !== true || typeof q.available !== 'boolean' ||
      !['usd','eur','gbp','jpy','cad','aud'].includes(String(q.currency)) ||
      !Number.isInteger(q.cancel_notice_hours) || Number(q.cancel_notice_hours) < 0 || Number(q.cancel_notice_hours) > 168 ||
      !(q.amount_minor === null && !q.available || Number.isSafeInteger(q.amount_minor) && Number(q.amount_minor) > 0)) {
    throw new Error('Invalid quote')
  }
  return q as BookingDepositQuote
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
    void repository.fetchDepositQuote(storeId, clientId, dishId).then(value => {
      if (!active) return
      const q = parseBookingDepositQuote(value)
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
